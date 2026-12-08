// Accounts and their sign-ins in the server database.

import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { LIMITS } from '../../shared/api';
import type { Account, AccountRef, SignInResult } from '../../shared/server-api';
import { checkAuthorName } from '../../shared/validation';
import { now } from '../change-log';
import { transaction } from '../db/transaction';
import { WorldError } from '../world-store';
import { hashPassword, verifyPassword } from './password';

interface AccountRow {
  id: string;
  writer_name: string;
  email: string;
  is_server_admin: number;
}

type RefRow = Pick<AccountRow, 'id' | 'writer_name'>;

const toRef = (row: RefRow): AccountRef => ({ id: row.id, writerName: row.writer_name });

const COLUMNS = 'account.id, account.writer_name, account.email, account.is_server_admin';

const toAccount = (row: AccountRow): Account => ({
  id: row.id,
  writerName: row.writer_name,
  email: row.email,
  isServerAdmin: row.is_server_admin === 1,
});

const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

/** Most accounts a search answers with. */
const SEARCH_MAX = 20;

/** Emails sign in regardless of capitals. */
const normalizeEmail = (email: string) => email.trim().toLowerCase();

export class Accounts {
  /** Checked when no Account has the email, so that answer is not faster. */
  private readonly unusedHash = hashPassword(randomUUID());

  constructor(private readonly db: DatabaseSync) {}

  /** The first Account of a fresh server is the Server Admin. */
  async register(input: { writerName: string; email: string; password: string }): Promise<SignInResult> {
    const writerName = input.writerName.trim();
    const email = normalizeEmail(input.email);
    const problem = checkAuthorName(writerName)
      ?? (email.length > LIMITS.emailMaxLength || !/^[^\s@]+@[^\s@]+$/.test(email) ? 'email_invalid' : null)
      ?? (input.password.length < LIMITS.passwordMinLength ? 'password_too_short' : null)
      ?? (input.password.length > LIMITS.passwordMaxLength ? 'password_too_long' : null);
    if (problem) throw new WorldError(problem);
    const hash = await hashPassword(input.password);
    // No await from here on: two registrations cannot both become the first one.
    return transaction(this.db, () => {
      if (this.db.prepare('SELECT 1 FROM account WHERE email = ?').get(email)) throw new WorldError('email_taken');
      const first = !this.db.prepare('SELECT 1 FROM account').get();
      const id = randomUUID();
      this.db.prepare('INSERT INTO account (id, writer_name, email, password_hash, is_server_admin, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, writerName, email, hash, first ? 1 : 0, now());
      return this.startSession({ id, writerName, email, isServerAdmin: first });
    });
  }

  /** Unknown email and wrong password take the same time and give the same answer. */
  async signIn(input: { email: string; password: string }): Promise<SignInResult> {
    const row = this.db.prepare(`SELECT ${COLUMNS}, password_hash FROM account WHERE email = ?`).get(normalizeEmail(input.email)) as
      | (AccountRow & { password_hash: string })
      | undefined;
    const password = input.password.slice(0, LIMITS.passwordMaxLength + 1);
    const matches = await verifyPassword(password, row?.password_hash ?? await this.unusedHash);
    if (!row || !matches) throw new WorldError('login_failed');
    // The password may have been reset while this one was being checked.
    if (!this.db.prepare('SELECT 1 FROM account WHERE id = ? AND password_hash = ?').get(row.id, row.password_hash)) {
      throw new WorldError('login_failed');
    }
    return this.startSession(toAccount(row));
  }

  /**
   * For a forgotten password: sets a new one, ends all sign-ins of the Account and returns it.
   * Null if nobody has that email.
   */
  async resetPassword(email: string): Promise<string | null> {
    const row = this.db.prepare('SELECT id FROM account WHERE email = ?').get(normalizeEmail(email)) as { id: string } | undefined;
    if (!row) return null;
    const password = randomBytes(12).toString('base64url');
    const hash = await hashPassword(password);
    transaction(this.db, () => {
      this.db.prepare('UPDATE account SET password_hash = ? WHERE id = ?').run(hash, row.id);
      this.db.prepare('DELETE FROM session WHERE account_id = ?').run(row.id);
    });
    return password;
  }

  signOut(token: string): void {
    this.db.prepare('DELETE FROM session WHERE token_hash = ?').run(tokenHash(token));
  }

  /** The Account a key belongs to, or null after signing out. */
  bySession(token: string): Account | null {
    const row = this.db
      .prepare(`SELECT ${COLUMNS} FROM session JOIN account ON account.id = session.account_id WHERE session.token_hash = ?`)
      .get(tokenHash(token)) as AccountRow | undefined;
    return row ? toAccount(row) : null;
  }

  /** Throws account_not_found. */
  ref(id: string): AccountRef {
    const row = this.db.prepare('SELECT id, writer_name FROM account WHERE id = ?').get(id) as RefRow | undefined;
    if (!row) throw new WorldError('account_not_found');
    return toRef(row);
  }

  all(): AccountRef[] {
    const rows = this.db.prepare('SELECT id, writer_name FROM account ORDER BY writer_name').all() as unknown as RefRow[];
    return rows.map(toRef);
  }

  /** By part of the Writer Name, or by the whole email: nobody can browse other people's addresses. */
  search(query: string): AccountRef[] {
    const wanted = query.trim().toLowerCase();
    if (!wanted) return [];
    const byEmail = this.db.prepare('SELECT id FROM account WHERE email = ?').get(wanted) as { id: string } | undefined;
    return this.all().filter((a) => a.id === byEmail?.id || a.writerName.toLowerCase().includes(wanted)).slice(0, SEARCH_MAX);
  }

  rename(account: Account, writerName: string): Account {
    const name = writerName.trim();
    const problem = checkAuthorName(name);
    if (problem) throw new WorldError(problem);
    this.db.prepare('UPDATE account SET writer_name = ? WHERE id = ?').run(name, account.id);
    return { ...account, writerName: name };
  }

  private startSession(account: Account): SignInResult {
    const token = randomBytes(32).toString('base64url');
    this.db.prepare('INSERT INTO session (token_hash, account_id, created_at) VALUES (?, ?, ?)').run(tokenHash(token), account.id, now());
    return { token, account };
  }
}
