import { describe, expect, it } from 'vitest';
import { releaseNotes, releaseVersion } from '../scripts/release-info';

describe('releaseVersion', () => {
  it('keeps major and minor from package.json and takes the run number as patch', () => {
    expect(releaseVersion('0.5.0', '17')).toBe('0.5.17');
    expect(releaseVersion('1.0.0', '203')).toBe('1.0.203');
  });

  it('rejects a missing or broken run number', () => {
    expect(() => releaseVersion('0.5.0', '')).toThrow();
    expect(() => releaseVersion('0.5.0', 'abc')).toThrow();
    expect(() => releaseVersion('0.5', '3')).toThrow();
  });
});

/** Builds what `git log --format=%s%x1f%b%x1e` (GIT_LOG_FORMAT) prints, newest commit first. */
function gitLog(commits: Array<{ subject: string; body?: string }>): string {
  return commits.map((c) => `${c.subject}\x1f${c.body ?? ''}\x1e\n`).join('');
}

describe('releaseNotes', () => {
  it('lists the titles of merged pull requests, oldest first', () => {
    const log = gitLog([
      { subject: 'Merge pull request #12 from 0le-292/m5', body: 'M5 Zwischenstand\n' },
      { subject: 'Merge pull request #9 from 0le-292/m5-1-updates', body: 'M5.1: Updates im Programm\n\nLonger text.' },
      { subject: 'Merge pull request #8 from 0le-292/m5-0-release', body: 'M5.0: Release-Weg und Builderr' },
    ]);
    expect(releaseNotes(log)).toBe(
      '- M5.0: Release-Weg und Builderr\n- M5.1: Updates im Programm\n- M5 Zwischenstand\n',
    );
  });

  it('takes squash merges by their title and leaves out other commits', () => {
    const log = gitLog([
      { subject: 'Fix typo in README (#14)' },
      { subject: "Merge branch 'main' into m5" },
      { subject: 'M5.1: Address review' },
      { subject: 'Merge pull request #13 from 0le-292/x' },
    ]);
    expect(releaseNotes(log)).toBe('- Pull request #13\n- Fix typo in README (#14)\n');
  });

  it('says so when no pull request came in', () => {
    expect(releaseNotes(gitLog([{ subject: 'CI: tweak' }]))).toBe('- No changes from pull requests.\n');
  });

  it('uses one line for the very first release instead of the whole imported history', () => {
    expect(releaseNotes(null)).toBe('- First release as Builderr.\n');
  });
});
