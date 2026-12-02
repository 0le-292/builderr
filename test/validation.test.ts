import { describe, expect, it } from 'vitest';
import { parseYear, worldFolderName } from '../src/shared/validation';

describe('worldFolderName', () => {
  it.each([
    ['Andara Reach', 'Andara Reach'],
    ['  The  Long   Night ', 'The Long Night'],
    ['Star: Wars?', 'Star Wars'],
    ['a/b\\c', 'a b c'],
    ['Ending dots...', 'Ending dots'],
    ['CON', 'CON_'],
    ['lpt1', 'lpt1_'],
    ['Ærøskøbing', 'Ærøskøbing'],
    ['???', ''],
  ])('%s -> %s', (name, folder) => {
    expect(worldFolderName(name)).toBe(folder);
  });

  it('keeps long names short enough for Windows', () => {
    expect(worldFolderName('x'.repeat(200)).length).toBeLessThanOrEqual(80);
  });
});

describe('parseYear', () => {
  it.each([
    ['50214', 50214],
    ['50.214', 50214],
    ['50 214', 50214],
    ['-1200', -1200],
    ['−1200', -1200],
    ['0', 0],
  ])('%s -> %d', (text, year) => {
    expect(parseYear(text)).toBe(year);
  });

  it.each(['', 'abc', '12a', '1.5e3', '--3', '1.5', '50.21'])('rejects %s', (text) => {
    expect(parseYear(text)).toBeNull();
  });
});
