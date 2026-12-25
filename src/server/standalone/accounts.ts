// Accounts and their sign-ins in the server database.

import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { LIMITS, type ErrorCode } from '../../shared/api';
import type { Account, AccountRef, ManagedAccount, ManagedAccountPatch, SignInResult } from '../../shared/server-api';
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
  can_create_worlds: number;
  must_change_password: number;
  deactivated_at: string | null;
}

type RefRow = Pick<AccountRow, 'id' | 'writer_name'>;

const toRef = (row: RefRow): AccountRef => ({ id: row.id, writerName: row.writer_name });

const COLUMNS = `account.id, account.writer_name, account.email, account.is_server_admin,
  account.can_create_worlds, account.must_change_password, account.deactivated_at`;

const toAccount = (row: AccountRow): Account => ({
  id: row.id,
  writerName: row.writer_name,
  email: row.email,
  isServerAdmin: row.is_server_admin === 1,
  canCreateWorlds: row.is_server_admin === 1 || row.can_create_worlds === 1,
  mustChangePassword: row.must_change_password === 1,
});

const toManaged = (row: AccountRow): ManagedAccount => ({
  ...toAccount(row),
  canCreateWorlds: row.can_create_worlds === 1,
  deactivatedAt: row.deactivated_at,
});

const checkPassword = (password: string): ErrorCode | null =>
  password.length < LIMITS.passwordMinLength ? 'password_too_short'
    : password.length > LIMITS.passwordMaxLength ? 'password_too_long' : null;

const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

/** Most accounts a search answers with. */
const SEARCH_MAX = 20;

/** Emails sign in regardless of capitals. */
const normalizeEmail = (email: string) => email.trim().toLowerCase();

export class Accounts {
  /** Checked when no Account has the email, so that answer is not faster. */
  private readonly unusedHash = hashPassword(randomUUID());

  constructor(private readonly db: DatabaseSync) {}

  /** Whether new Accounts are possible. A server without any always takes the first one. */
  registrationOpen(): boolean {
    const { open } = this.db.prepare(`SELECT registration_open OR NOT EXISTS (SELECT 1 FROM account) AS open
      FROM server_setting`).get() as { open: number };
    return open === 1;
  }

  setRegistrationOpen(open: boolean): void {
    this.db.prepare('UPDATE server_setting SET registration_open = ?').run(open ? 1 : 0);
  }

  /** The first Account of a fresh server is a Server Admin. */
  async register(input: { writerName: string; email: string; password: string }): Promise<SignInResult> {
    // Before anything else, so a closed server does not tell which emails it knows.
    if (!this.registrationOpen()) throw new WorldError('registration_closed');
    const writerName = input.writerName.trim();
    const email = normalizeEmail(input.email);
    const problem = checkAuthorName(writerName)
      ?? (email.length > LIMITS.emailMaxLength || !/^[^\s@]+@[^\s@]+$/.test(email) ? 'email_invalid' : null)
      ?? checkPassword(input.password);
    if (problem) throw new WorldError(problem);
    const hash = await hashPassword(input.password);
    // No await from here on: two registrations cannot both become the first one.
    return transaction(this.db, () => {
      if (!this.registrationOpen()) throw new WorldError('registration_closed');
      if (this.db.prepare('SELECT 1 FROM account WHERE email = ?').get(email)) throw new WorldError('email_taken');
      const first = !this.db.prepare('SELECT 1 FROM account').get();
      const id = randomUUID();
      this.db.prepare('INSERT INTO account (id, writer_name, email, password_hash, is_server_admin, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, writerName, email, hash, first ? 1 : 0, now());
      return this.startSession(id);
    });
  }

  /** Unknown email and wrong password take the same time and give the same answer. */
  async signIn(input: { email: string; password: string }): Promise<SignInResult> {
    const row = this.db.prepare(`SELECT ${COLUMNS}, password_hash FROM account WHERE email = ?`).get(normalizeEmail(input.email)) as
      | (AccountRow & { password_hash: string })
      | undefined;
    const password = input.password.slice(0, LIMITS.passwordMaxLength + 1);
    const matches = await verifyPassword(password, row?.password_hash ?? await this.unusedHash);
    // The password may have been reset while this one was being checked.
    if (!row || !matches || !this.stillHas(row.id, row.password_hash)) throw new WorldError('login_failed');
    // Only with the right password: anyone else must not learn which Accounts exist.
    if (this.managed(row.id).deactivatedAt) throw new WorldError('account_deactivated');
    return this.startSession(row.id);
  }

  /** The Account's own new password. Ends all its sign-ins except this one. */
  async changePassword(token: string, input: { currentPassword: string; newPassword: string }): Promise<Account> {
    const problem = checkPassword(input.newPassword);
    if (problem) throw new WorldError(problem);
    const signedIn = () => {
      const account = this.bySession(token);
      if (!account) throw new WorldError('unauthorized');
      return account;
    };
    const { id } = signedIn();
    const { password_hash: current } = this.db.prepare('SELECT password_hash FROM account WHERE id = ?').get(id) as { password_hash: string };
    const matches = await verifyPassword(input.currentPassword.slice(0, LIMITS.passwordMaxLength + 1), current);
    if (!matches) throw new WorldError('password_wrong');
    // Otherwise the password from a reset, which someone else has seen, could stay.
    if (input.newPassword.normalize('NFC') === input.currentPassword.normalize('NFC')) throw new WorldError('password_unchanged');
    const hash = await hashPassword(input.newPassword);
    return transaction(this.db, () => {
      // Meanwhile a Server Admin may have reset the password or deactivated the Account.
      signedIn();
      if (!this.stillHas(id, current)) throw new WorldError('password_wrong');
      this.db.prepare('UPDATE account SET password_hash = ?, must_change_password = 0 WHERE id = ?').run(hash, id);
      this.db.prepare('DELETE FROM session WHERE account_id = ? AND token_hash <> ?').run(id, tokenHash(token));
      return signedIn();
    });
  }

  /** The id of the Account with this email, or null. */
  idByEmail(email: string): string | null {
    const row = this.db.prepare('SELECT id FROM account WHERE email = ?').get(normalizeEmail(email)) as { id: string } | undefined;
    return row?.id ?? null;
  }

  /**
   * For a forgotten password: sets a random one, ends all sign-ins of the Account and returns it.
   * It only serves to sign in and set an own one. Throws account_not_found.
   */
  async resetPassword(id: string): Promise<string> {
    this.ref(id);
    const password = randomBytes(12).toString('base64url');
    const hash = await hashPassword(password);
    transaction(this.db, () => {
      this.db.prepare('UPDATE account SET password_hash = ?, must_change_password = 1 WHERE id = ?').run(hash, id);
      this.endSessions(id);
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
  managed(id: string): ManagedAccount {
    return toManaged(this.row(id));
  }

  allManaged(): ManagedAccount[] {
    const rows = this.db.prepare(`SELECT ${COLUMNS} FROM account ORDER BY writer_name`).all() as unknown as AccountRow[];
    return rows.map(toManaged);
  }

  /** Rights, deactivating and activating. One active Server Admin always remains. */
  update(id: string, patch: ManagedAccountPatch): ManagedAccount {
    return transaction(this.db, () => {
      this.ref(id);
      const { isServerAdmin, canCreateWorlds, deactivated } = patch;
      if (isServerAdmin !== undefined) {
        this.db.prepare('UPDATE account SET is_server_admin = ? WHERE id = ?').run(isServerAdmin ? 1 : 0, id);
      }
      if (canCreateWorlds !== undefined) {
        this.db.prepare('UPDATE account SET can_create_worlds = ? WHERE id = ?').run(canCreateWorlds ? 1 : 0, id);
      }
      if (deactivated === true) {
        this.db.prepare('UPDATE account SET deactivated_at = coalesce(deactivated_at, ?) WHERE id = ?').run(now(), id);
        this.endSessions(id);
      } else if (deactivated === false) {
        this.db.prepare('UPDATE account SET deactivated_at = NULL WHERE id = ?').run(id);
      }
      if (!this.db.prepare('SELECT 1 FROM account WHERE is_server_admin = 1 AND deactivated_at IS NULL').get()) {
        throw new WorldError('last_server_admin');
      }
      return this.managed(id);
    });
  }

  /** Throws account_not_found. */
  ref(id: string): AccountRef {
    const row = this.db.prepare('SELECT id, writer_name FROM account WHERE id = ?').get(id) as RefRow | undefined;
    if (!row) throw new WorldError('account_not_found');
    return toRef(row);
  }

  /** Including Deactivated Accounts: their Writer Names stay in the Author Lists. */
  all(): AccountRef[] {
    const rows = this.db.prepare('SELECT id, writer_name FROM account ORDER BY writer_name').all() as unknown as RefRow[];
    return rows.map(toRef);
  }

  /** Active Accounts by part of the Writer Name, or by the whole email: nobody can browse other people's addresses. */
  search(query: string): AccountRef[] {
    const wanted = query.trim().toLowerCase();
    if (!wanted) return [];
    return this.allManaged()
      .filter((a) => !a.deactivatedAt && (a.email === wanted || a.writerName.toLowerCase().includes(wanted)))
      .slice(0, SEARCH_MAX)
      .map(({ id, writerName }) => ({ id, writerName }));
  }

  rename(account: Account, writerName: string): Account {
    const name = writerName.trim();
    const problem = checkAuthorName(name);
    if (problem) throw new WorldError(problem);
    this.db.prepare('UPDATE account SET writer_name = ? WHERE id = ?').run(name, account.id);
    return { ...account, writerName: name };
  }

  private row(id: string): AccountRow {
    const row = this.db.prepare(`SELECT ${COLUMNS} FROM account WHERE id = ?`).get(id) as AccountRow | undefined;
    if (!row) throw new WorldError('account_not_found');
    return row;
  }

  private stillHas(id: string, passwordHash: string): boolean {
    return !!this.db.prepare('SELECT 1 FROM account WHERE id = ? AND password_hash = ?').get(id, passwordHash);
  }

  private endSessions(id: string): void {
    this.db.prepare('DELETE FROM session WHERE account_id = ?').run(id);
  }

  private startSession(id: string): SignInResult {
    const token = randomBytes(32).toString('base64url');
    this.db.prepare('INSERT INTO session (token_hash, account_id, created_at) VALUES (?, ?, ?)').run(tokenHash(token), id, now());
    return { token, account: toAccount(this.row(id)) };
  }
}
