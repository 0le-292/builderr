// The right-click menu (Issue #21). Electron shows no menu of its own, not even Copy/Paste,
// so the app draws one in its own style.
//
// How it works:
// - Any part of the interface can offer items for a right-click on it with requestContextMenu()
//   in its onContextMenu handler. The innermost one wins (an Entry row inside the sidebar, a
//   Web Link inside the text). New menus later need nothing more than that call.
// - Text and input fields get Cut/Copy/Paste/Select all without asking for it.
// - Spelling suggestions only exist in Electron's desktop part. It sends them for every
//   right-click (bridge.onContextInfo); the menu opens when they have arrived.
// - The menu never takes the focus: the text keeps its cursor and selection, so Cut and
//   Paste act exactly there. Arrow keys, Enter and Escape are caught while it is open.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { ContextInfo, EditCommand } from '../../../preload/api';
import { shortcutText, t } from '../i18n/i18n';
import { Icon } from './components';
import type { IconName } from './icons';

export interface MenuAction {
  label: string;
  icon?: IconName;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** Shown on the right, e.g. the key that does the same. */
  hint?: string;
  disabled?: boolean;
  onSelect: () => void;
}
export type MenuEntry = MenuAction | 'separator';

type Build = (info: ContextInfo) => MenuEntry[];

const requests = new WeakMap<Event, Build>();

/**
 * Offers the items for this right-click. Call it from onContextMenu. The first call for a
 * click wins, and React calls the innermost handler first.
 */
export function requestContextMenu(e: { nativeEvent: Event } | Event, build: Build): void {
  const native = 'nativeEvent' in e ? e.nativeEvent : e;
  if (!requests.has(native)) requests.set(native, build);
}

/** True when a right-click on this element is about text: an input field or the editor, or selected text. */
export function isTextTarget(target: EventTarget | null): boolean {
  return isEditable(target) || (window.getSelection()?.toString() ?? '') !== '';
}

function isEditable(target: EventTarget | null): boolean {
  const el = target instanceof Element ? target : null;
  if (!el) return false;
  if (el.closest('textarea, [contenteditable="true"], [contenteditable=""]')) return true;
  const input = el.closest('input');
  return !!input && !['checkbox', 'radio', 'button', 'submit', 'range', 'color', 'file'].includes(input.type);
}

/** Cut, Copy, Paste and Select all, after the spelling suggestions if the word under the mouse is misspelled. */
export function textMenu(info: ContextInfo): MenuEntry[] {
  const items: MenuEntry[] = [];
  if (info.misspelledWord) {
    if (info.suggestions.length === 0) items.push({ label: t('contextMenu.noSuggestions'), disabled: true, onSelect: () => undefined });
    for (const word of info.suggestions.slice(0, 5)) items.push({ label: word, onSelect: () => replaceMisspelling(word) });
    items.push('separator');
  }
  items.push(
    { label: t('contextMenu.cut'), hint: shortcutText('contextMenu.cutKey'), disabled: !info.canCut, onSelect: () => edit('cut') },
    { label: t('contextMenu.copy'), hint: shortcutText('contextMenu.copyKey'), disabled: !info.canCopy, onSelect: () => edit('copy') },
    { label: t('contextMenu.paste'), hint: shortcutText('contextMenu.pasteKey'), disabled: !info.canPaste, onSelect: () => edit('paste') },
    'separator',
    { label: t('contextMenu.selectAll'), hint: shortcutText('contextMenu.selectAllKey'), disabled: !info.canSelectAll, onSelect: () => edit('selectAll') },
  );
  return items;
}

function edit(command: EditCommand): void {
  if (window.wb) return void window.wb.edit(command);
  // In a plain browser (later Server Mode) Paste needs the browser's permission.
  if (command === 'paste') {
    void navigator.clipboard
      .readText()
      .then((text) => document.execCommand('insertText', false, text))
      .catch(() => undefined);
    return;
  }
  document.execCommand(command);
}

function replaceMisspelling(word: string): void {
  if (window.wb) void window.wb.replaceMisspelling(word);
  else document.execCommand('insertText', false, word);
}

/** Without the desktop app: what the page itself can tell. */
function guessInfo(target: EventTarget | null): ContextInfo {
  const editable = isEditable(target);
  const selected = (window.getSelection()?.toString() ?? '') !== '' || hasInputSelection(target);
  return {
    misspelledWord: '',
    suggestions: [],
    canCut: editable && selected,
    canCopy: selected,
    canPaste: editable,
    canSelectAll: true,
  };
}

function hasInputSelection(target: EventTarget | null): boolean {
  const el = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement ? target : null;
  return !!el && el.selectionStart !== el.selectionEnd;
}

/** How long to wait for the desktop part's details before opening without them. */
const INFO_WAIT_MS = 250;

interface Open {
  x: number;
  y: number;
  items: MenuEntry[];
}

/** Put once at the top of the app. Listens to every right-click and draws the menu. */
export function dismissContextMenu() {
  window.dispatchEvent(new Event('dismiss-context-menu'));
}

export function ContextMenuHost() {
  const [open, setOpen] = useState<Open | null>(null);
  const [active, setActive] = useState(-1);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    let waiting: { x: number; y: number; build: Build; target: EventTarget | null; timer: number } | null = null;
    const show = (info: ContextInfo) => {
      if (!waiting) return;
      window.clearTimeout(waiting.timer);
      const items = waiting.build(info);
      const at = waiting;
      waiting = null;
      if (items.length === 0) return;
      setOpen({ x: at.x, y: at.y, items });
      setActive(-1);
    };

    const onContextMenu = (e: MouseEvent) => {
      const build = requests.get(e) ?? (isTextTarget(e.target) ? textMenu : null);
      if (waiting) window.clearTimeout(waiting.timer);
      waiting = null;
      setOpen(null);
      if (!build) return;
      waiting = {
        x: e.clientX,
        y: e.clientY,
        build,
        target: e.target,
        timer: window.setTimeout(() => show(guessInfo(e.target)), window.wb ? INFO_WAIT_MS : 0),
      };
      // In Electron the event must go through: only then does the desktop part send the
      // spelling details. It shows no menu of its own. In a browser, hide the browser's menu.
      if (!window.wb) e.preventDefault();
    };

    const dismiss = () => {
      if (waiting) window.clearTimeout(waiting.timer);
      waiting = null;
      setOpen(null);
    };
    window.addEventListener('dismiss-context-menu', dismiss);
    window.addEventListener('contextmenu', onContextMenu);
    const stop = window.wb?.onContextInfo((info) => show(info));
    return () => {
      window.removeEventListener('dismiss-context-menu', dismiss);
      window.removeEventListener('contextmenu', onContextMenu);
      stop?.();
      if (waiting) window.clearTimeout(waiting.timer);
    };
  }, []);

  // Inside the window, flipped to the other side of the mouse where there is no room.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!open || !el) return setPos(null);
    const { offsetWidth: w, offsetHeight: h } = el;
    const left = open.x + w > window.innerWidth ? Math.max(0, open.x - w) : open.x;
    const top = open.y + h > window.innerHeight ? Math.max(0, open.y - h) : open.y;
    setPos({ left, top });
  }, [open]);

  // Other small cards at the same place (the Web Link card) step back while the menu is open.
  useEffect(() => {
    document.body.classList.toggle('has-context-menu', !!open);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(null);
    const enabled = open.items.flatMap((item, i) => (item !== 'separator' && !item.disabled ? [i] : []));
    const onKey = (e: KeyboardEvent) => {
      const handled = ['ArrowDown', 'ArrowUp', 'Enter', ' ', 'Escape', 'Home', 'End'].includes(e.key);
      if (!handled) {
        // Typing or Tab: the menu goes away and the key does what it always does.
        if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) close();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') return close();
      if (e.key === 'Enter' || e.key === ' ') {
        const item = open.items[active];
        if (item && item !== 'separator' && !item.disabled) {
          close();
          item.onSelect();
        }
        return;
      }
      if (enabled.length === 0) return;
      setActive((cur) => {
        const at = enabled.indexOf(cur);
        if (e.key === 'Home') return enabled[0]!;
        if (e.key === 'End') return enabled[enabled.length - 1]!;
        if (e.key === 'ArrowDown') return enabled[at < 0 ? 0 : (at + 1) % enabled.length]!;
        return enabled[at <= 0 ? enabled.length - 1 : at - 1]!;
      });
    };
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    // Capture: before the editor or a dialog sees the key.
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('blur', close);
    window.addEventListener('resize', close);
    window.addEventListener('wheel', close, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('blur', close);
      window.removeEventListener('resize', close);
      window.removeEventListener('wheel', close);
    };
  }, [open, active]);

  if (!open) return null;
  const activeId = active >= 0 ? `context-menu-item-${active}` : undefined;

  return (
    <div
      ref={ref}
      className="menu context-menu wb-scroll"
      role="menu"
      aria-label={t('contextMenu.label')}
      aria-activedescendant={activeId}
      style={pos ?? { left: open.x, top: open.y, visibility: 'hidden' }}
      // Clicks on the menu must not take the focus (and the selection) from the text.
      // Nor close a dialog underneath that closes on clicks outside it (Quick Switcher).
      onMouseDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {open.items.map((item, i) =>
        item === 'separator' ? (
          // Two separators in a row or one at an edge come from optional groups: leave them out.
          i === 0 || i === open.items.length - 1 || open.items[i - 1] === 'separator' ? null : (
            <div key={i} className="menu-sep" role="separator" />
          )
        ) : (
          <div
            key={i}
            id={`context-menu-item-${i}`}
            role="menuitem"
            aria-disabled={item.disabled || undefined}
            aria-keyshortcuts={item.hint}
            className={`menu-item text-ui${i === active ? ' is-active' : ''}`}
            onMouseEnter={() => !item.disabled && setActive(i)}
            onMouseLeave={() => setActive(-1)}
            onClick={() => {
              if (item.disabled) return;
              setOpen(null);
              item.onSelect();
            }}
          >
            {item.icon && <Icon name={item.icon} />}
            {item.leading}
            <span className="menu-item-label">{item.label}</span>
            {item.trailing}
            {item.hint && (
              <span className="menu-item-hint text-caption" aria-hidden="true">
                {item.hint}
              </span>
            )}
          </div>
        ),
      )}
    </div>
  );
}
