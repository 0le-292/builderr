import { describe, expect, it } from 'vitest';
import { appMenuTemplate } from '../src/main/app-menu';
import { shortcutText, t } from '../src/renderer/src/i18n/i18n';

describe('Mac menu (#222)', () => {
  it('gives the Mac the standard menus, so ⌘C, ⌘V, ⌘Z and ⌘Q work', () => {
    const roles = appMenuTemplate('darwin')?.map((item) => item.role);
    expect(roles).toEqual(['appMenu', 'editMenu', 'windowMenu']);
  });

  it('keeps Windows and Linux without a menu', () => {
    expect(appMenuTemplate('win32')).toBeNull();
    expect(appMenuTemplate('linux')).toBeNull();
  });
});

describe('Shortcut texts', () => {
  it('show ⌘ on a Mac and Ctrl elsewhere', () => {
    expect(shortcutText('contextMenu.pasteKey', true)).toBe('⌘V');
    expect(shortcutText('contextMenu.pasteKey', false)).toBe('Ctrl+V');
    expect(shortcutText('search.keyCtrl', true)).toBe('⌘');
    expect(shortcutText('editor.link.openHint', true)).toContain('⌘');
  });

  it('fall back to the normal text when there is no Mac variant', () => {
    expect(shortcutText('search.keyK', true)).toBe(t('search.keyK'));
  });
});
