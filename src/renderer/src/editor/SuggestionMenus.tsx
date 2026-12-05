// The popups of the editor, in the look of the Design System's SuggestionList:
// the entry list after "@" or "[[" and the block menu after "/".
// Keys come from the editor (it keeps the focus), so each list exposes onKeyDown.

import { forwardRef, useEffect, useImperativeHandle, useState, type ReactNode } from 'react';
import type { SuggestionProps } from '@tiptap/suggestion';
import type { EntrySummary } from '../../../shared/api';
import { matchRange } from '../../../shared/find-entries';
import { t, typeLabel } from '../i18n/i18n';
import { Icon, TypeIcon } from '../ui/components';
import type { IconName } from '../ui/icons';
import { useEditorWorld } from './world';

export interface KeyHandler {
  onKeyDown: (event: KeyboardEvent) => boolean;
}

/** Up/down move, Enter or Tab picks. Escape is handled by the editor and closes the popup. */
function useListKeys(count: number, pick: (index: number) => void, resetOn: unknown) {
  const [active, setActive] = useState(0);
  useEffect(() => setActive(0), [resetOn, count]);
  const onKeyDown = (event: KeyboardEvent) => {
    if (count === 0) return false;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + step + count) % count);
      return true;
    }
    if (event.key === 'Enter' || event.key === 'Tab') {
      pick(active);
      return true;
    }
    return false;
  };
  return { active, setActive, onKeyDown };
}

function Keys({ keys, label }: { keys: string[]; label: string }) {
  return (
    <span className="wb-hint">
      {keys.map((k) => (
        <kbd key={k} className="wb-keycap text-caption">
          {k}
        </kbd>
      ))}
      <span>{label}</span>
    </span>
  );
}

function Hints() {
  return (
    <div className="wb-suggest-hints text-caption">
      <Keys keys={[t('editor.keyUp'), t('editor.keyDown')]} label={t('editor.hintSelect')} />
      <Keys keys={[t('editor.keyEnter')]} label={t('editor.hintInsert')} />
      <Keys keys={[t('editor.keyEsc')]} label={t('editor.hintClose')} />
    </div>
  );
}

function Highlight({ text, query }: { text: string; query: string }) {
  const range = matchRange(text, query);
  if (!range) return <>{text}</>;
  return (
    <>
      {text.slice(0, range[0])}
      <mark>{text.slice(range[0], range[1])}</mark>
      {text.slice(range[1])}
    </>
  );
}

// --- Entries after "@" and "[[" -----------------------------------------------------------

export type EntryChoice = { kind: 'entry'; entry: EntrySummary; alias: string | null } | { kind: 'create'; name: string };

/** Picks the active choice by itself when "[[" is closed with "]]". */
export const CLOSE_BRACKETS = ']]';

export const EntrySuggestList = forwardRef<KeyHandler, SuggestionProps<EntryChoice, EntryChoice>>(function EntrySuggestList(
  { items, query, command },
  ref,
) {
  const world = useEditorWorld();
  const { active, setActive, onKeyDown } = useListKeys(items.length, (i) => items[i] && command(items[i]), query);
  useImperativeHandle(ref, () => ({ onKeyDown }), [onKeyDown]);

  // "[[Kethra]]": the closing brackets work like Enter.
  useEffect(() => {
    if (query.endsWith(CLOSE_BRACKETS) && items[active]) command(items[active]);
  }, [query, items, active, command]);

  const shown = query.endsWith(CLOSE_BRACKETS) ? query.slice(0, -CLOSE_BRACKETS.length) : query;
  const entries = items.flatMap((c, i) => (c.kind === 'entry' ? [{ c, i }] : []));
  const create = items.findIndex((c) => c.kind === 'create');

  return (
    <div className="wb-suggest text-ui" role="listbox" aria-label={t('editor.linkTitle')}>
      {entries.length === 0 && create < 0 && <div className="menu-note text-ui">{t('editor.noMatches')}</div>}
      {entries.length > 0 && (
        <ul className="wb-suggest-items">
          {entries.map(({ c, i }) => {
            const type = world.types.get(c.entry.typeId);
            return (
              <Option key={c.entry.id} active={i === active} onHover={() => setActive(i)} onPick={() => command(c)} className="wb-suggest-item">
                {type && <TypeIcon type={type.baseType} />}
                <span className="wb-suggest-name">
                  <Highlight text={c.entry.name} query={c.alias ? '' : shown} />
                </span>
                {c.alias && (
                  <span className="wb-suggest-alias text-caption">
                    <Highlight text={c.alias} query={shown} />
                  </span>
                )}
                <span className="wb-suggest-type text-caption">{type ? typeLabel(type) : ''}</span>
              </Option>
            );
          })}
        </ul>
      )}
      {create >= 0 && (
        <Option
          active={create === active}
          onHover={() => setActive(create)}
          onPick={() => command(items[create]!)}
          className={`wb-suggest-create${entries.length === 0 ? ' is-only' : ''}`}
          as="div"
        >
          <span className="wb-side-icon">
            <Icon name="plus" />
          </span>
          <span className="wb-suggest-name">{t('editor.create', { name: (items[create] as { name: string }).name })}</span>
        </Option>
      )}
      <Hints />
    </div>
  );
});

interface OptionProps {
  active: boolean;
  onHover: () => void;
  onPick: () => void;
  className: string;
  as?: 'li' | 'div';
  children: ReactNode;
}

function Option({ active, onHover, onPick, className, as = 'li', children }: OptionProps) {
  const Tag = as;
  return (
    <Tag
      role="option"
      aria-selected={active}
      className={`${className}${active ? ' is-active' : ''}`}
      onMouseEnter={onHover}
      // mousedown, not click: the editor must not lose its selection first.
      onMouseDown={(e) => {
        e.preventDefault();
        onPick();
      }}
    >
      {children}
    </Tag>
  );
}

// --- Blocks after "/" -------------------------------------------------------------------------

export interface BlockChoice {
  id: string;
  label: string;
  icon: IconName;
  /** The Markdown-like shortcut that does the same while typing, shown as a hint. */
  shortcut?: string;
}

export const BlockMenu = forwardRef<KeyHandler, SuggestionProps<BlockChoice, BlockChoice>>(function BlockMenu({ items, query, command }, ref) {
  const { active, setActive, onKeyDown } = useListKeys(items.length, (i) => items[i] && command(items[i]), query);
  useImperativeHandle(ref, () => ({ onKeyDown }), [onKeyDown]);
  return (
    <div className="wb-suggest block-menu text-ui" role="listbox" aria-label={t('editor.blocksTitle')}>
      {items.length === 0 ? (
        <div className="menu-note text-ui">{t('editor.noBlocks')}</div>
      ) : (
        <ul className="wb-suggest-items">
          {items.map((b, i) => (
            <Option key={b.id} active={i === active} onHover={() => setActive(i)} onPick={() => command(b)} className="wb-suggest-item">
              <span className="wb-side-icon">
                <Icon name={b.icon} />
              </span>
              <span className="wb-suggest-name">
                <Highlight text={b.label} query={query} />
              </span>
              {b.shortcut && <span className="wb-suggest-type text-caption">{b.shortcut}</span>}
            </Option>
          ))}
        </ul>
      )}
      <Hints />
    </div>
  );
});
