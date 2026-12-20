import type { MenuItemConstructorOptions } from 'electron';

/**
 * The program has no menu bar of its own (it draws its own title bar).
 * On a Mac, though, the standard keys for copying, pasting, undoing and quitting
 * (⌘C, ⌘V, ⌘Z, ⌘Q …) only work through the menu at the top of the screen (#222).
 * So the Mac gets the system's standard menus. Their labels come from macOS itself.
 * Windows and Linux keep having no menu.
 */
export function appMenuTemplate(platform: NodeJS.Platform): MenuItemConstructorOptions[] | null {
  if (platform !== 'darwin') return null;
  return [{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }];
}
