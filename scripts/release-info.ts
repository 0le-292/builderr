import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Version number and release note for a build on GitHub (M5.0, Spec docs/specs/m5-abschluss.md).
// Runs in the workflow with plain Node (types are stripped), so: no imports from src/, no TS-only syntax.
//
//   node scripts/release-info.ts version <run number>    prints e.g. 0.5.17
//   node scripts/release-info.ts notes <file>            writes the release note for main into <file>

/** Major and minor from package.json, the build's run number as the third part: 0.5.0 + 17 → 0.5.17. */
export function releaseVersion(packageVersion: string, runNumber: string): string {
  const parts = /^(\d+)\.(\d+)\.\d+$/.exec(packageVersion);
  if (!parts) throw new Error(`package.json version must look like 0.5.0, got "${packageVersion}"`);
  if (!/^\d+$/.test(runNumber)) throw new Error(`run number must be a whole number, got "${runNumber}"`);
  return `${parts[1]}.${parts[2]}.${Number(runNumber)}`;
}

/** What `git log` must print for {@link releaseNotes}: subject, unit separator, body, record separator. */
export const GIT_LOG_FORMAT = '%s%x1f%b%x1e';

const MERGE_SUBJECT = /^Merge pull request #(\d+) from /;
const SQUASH_SUBJECT = /\(#\d+\)$/;

/** The pull request title a commit stands for, or null for a commit that is not a pull request. */
function pullRequestTitle(subject: string, body: string): string | null {
  // A GitHub merge commit carries the pull request's title as the first line of its body.
  const merge = MERGE_SUBJECT.exec(subject);
  if (merge) return body.split('\n').find((line) => line.trim() !== '')?.trim() ?? `Pull request #${merge[1]}`;
  // A squash merge keeps the title as subject, with "(#12)" at the end.
  return SQUASH_SUBJECT.test(subject) ? subject : null;
}

/**
 * Release note for main: the titles of all pull requests merged since the last release, oldest first,
 * also those that went into a milestone branch first (their merge commits come along with it).
 * `gitLog` is `git log --format=GIT_LOG_FORMAT <last release tag>..HEAD`, or null if there is no release yet.
 */
export function releaseNotes(gitLog: string | null): string {
  if (gitLog === null) return '- First release as Builderr.\n';
  const titles: string[] = [];
  for (const record of gitLog.split('\x1e')) {
    const [subject = '', body = ''] = record.split('\x1f');
    const title = pullRequestTitle(subject.trim(), body);
    if (title !== null && !titles.includes(title)) titles.push(title);
  }
  if (titles.length === 0) return '- No changes from pull requests.\n';
  return titles.reverse().map((t) => `- ${t}\n`).join('');
}

/** The newest release tag reachable from HEAD (v0.5.17), or null before the first release. */
function lastReleaseTag(): string | null {
  try {
    return execFileSync('git', ['describe', '--tags', '--abbrev=0', '--match', 'v*'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

function main(args: string[]): void {
  const [command, arg] = args;
  if (command === 'version' && arg !== undefined) {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
    console.log(releaseVersion(pkg.version, arg));
  } else if (command === 'notes' && arg !== undefined) {
    const tag = lastReleaseTag();
    const log = tag === null ? null : execFileSync('git', ['log', `--format=${GIT_LOG_FORMAT}`, `${tag}..HEAD`], { encoding: 'utf8' });
    writeFileSync(arg, releaseNotes(log));
    console.log(`Release note since ${tag ?? 'the beginning'} written to ${arg}`);
  } else {
    throw new Error('Usage: node scripts/release-info.ts version <run number> | notes <file>');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
