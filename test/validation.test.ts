import { describe, expect, it } from 'vitest';
import { worldFolderName } from '../src/shared/validation';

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
