// The popups of the editor, in the look of the Design System's SuggestionList:
// the entry list after "@" or "[[" and the block menu after "/".
// Keys come from the editor (it keeps the focus), so each list exposes onKeyDown.

import { forwardRef, useEffect, useImperativeHandle, useState, type ReactNode } from 'react';
import type { SuggestionProps } from '@tiptap/suggestion';
import type { EntrySummary, EntryTypeInfo } from '../../../shared/api';
import { findEntries, fold, matchRange } from '../../../shared/find-entries';
import { t, typeLabel } from '../i18n/i18n';
import { isDiscarded, ListCanonBadge, type CanonListPreferences } from '../ui/CanonStatus';
import { Icon, Keys, TypeIcon } from '../ui/components';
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

function Hints({ choose = false }: { choose?: boolean }) {
  return (
    <div className="wb-suggest-hints text-caption">
      <Keys keys={[t('editor.keyUp'), t('editor.keyDown')]} label={t('editor.hintSelect')} />
      <Keys keys={[t('editor.keyEnter')]} label={t(choose ? 'connections.choose' : 'editor.hintInsert')} />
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

/** Shared name/Alias search and create row for Mention and Relation pickers. */
export function suggestEntries(list: EntrySummary[], query: string, canonLists?: CanonListPreferences | null): EntryChoice[] {
  const name = query.trim();
  const match = (entries: EntrySummary[], limit: number) => name
    ? findEntries(entries, name, limit)
    : [...entries].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, limit).map((entry) => ({ entry, alias: null }));
  const found = match(canonLists ? list.filter((entry) => !isDiscarded(canonLists, entry.canonStatus)) : list, 8);
  if (canonLists?.discardedEntriesInLists === 'dimmed' && found.length < 8) {
    found.push(...match(list.filter((entry) => isDiscarded(canonLists, entry.canonStatus)), 8 - found.length));
  }
  const choices: EntryChoice[] = found.map((match) => ({ kind: 'entry', ...match }));
  if (name && !list.some((e) => fold(e.name) === fold(name))) choices.push({ kind: 'create', name });
  return choices;
}

export const EntrySuggestList = forwardRef<KeyHandler, SuggestionProps<EntryChoice, EntryChoice>>(function EntrySuggestList(
  { items, query, command },
  ref,
) {
  const { types, canonLists } = useEditorWorld();
  const brackets = query.endsWith(CLOSE_BRACKETS);
  return (
    <EntrySuggestionList
      ref={ref}
      items={items}
      query={brackets ? query.slice(0, -CLOSE_BRACKETS.length) : query}
      command={command}
      types={types}
      canonLists={canonLists}
      accept={brackets}
    />
  );
});

interface EntrySuggestionProps {
  items: EntryChoice[];
  query: string;
  command: (choice: EntryChoice) => void;
  types: Map<string, EntryTypeInfo>;
  /** In the editor, typing the closing brackets chooses the active row. */
  accept?: boolean;
  canonLists?: CanonListPreferences | null;
  inDialog?: boolean;
}

export const EntrySuggestionList = forwardRef<KeyHandler, EntrySuggestionProps>(function EntrySuggestionList(
  { items, query, command, types, accept, inDialog, canonLists },
  ref,
) {
  const { active, setActive, onKeyDown } = useListKeys(items.length, (i) => items[i] && command(items[i]), query);
  useImperativeHandle(ref, () => ({ onKeyDown }), [onKeyDown]);

  useEffect(() => {
    if (accept && items[active]) command(items[active]);
  }, [accept, items, active, command]);

  const entries = items.flatMap((c, i) => (c.kind === 'entry' ? [{ c, i }] : []));
  const create = items.findIndex((c) => c.kind === 'create');

  return (
    <div className="wb-suggest text-ui" role="listbox" aria-label={t(inDialog ? 'connections.entryResults' : 'editor.linkTitle')}>
      {entries.length === 0 && create < 0 && <div className="menu-note text-ui">{t('editor.noMatches')}</div>}
      {entries.length > 0 && (
        <ul className="wb-suggest-items">
          {entries.map(({ c, i }) => {
            const type = types.get(c.entry.typeId);
            return (
              <Option key={c.entry.id} active={i === active} onHover={() => setActive(i)} onPick={() => command(c)} className="wb-suggest-item"
                discarded={isDiscarded(canonLists, c.entry.canonStatus)}>
                {type && <TypeIcon type={type.baseType} />}
                <span className="wb-suggest-name">
                  <Highlight text={c.entry.name} query={c.alias ? '' : query} />
                </span>
                <ListCanonBadge status={c.entry.canonStatus} lists={canonLists ?? null} />
                {c.alias && (
                  <span className="wb-suggest-alias text-caption">
                    <Highlight text={c.alias} query={query} />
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
      <Hints choose={inDialog} />
    </div>
  );
});

interface OptionProps {
  active: boolean;
  onHover: () => void;
  onPick: () => void;
  className: string;
  as?: 'li' | 'div';
  discarded?: boolean;
  children: ReactNode;
}

function Option({ active, onHover, onPick, className, as = 'li', children, discarded }: OptionProps) {
  const Tag = as;
  return (
    <Tag
      role="option"
      aria-selected={active}
      data-discarded={discarded || undefined}
      className={`${className}${active ? ' is-active' : ''}`}
      onMouseEnter={onHover}
      // mousedown, not click: the editor must not lose its selection first.
      onMouseDown={(e) => {
        e.preventDefault();
        if (e.button === 0) onPick();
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
