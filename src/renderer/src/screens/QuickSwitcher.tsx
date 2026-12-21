// Quick Switcher (Ctrl+K): type a name or Alias, Enter opens the Entry. The last row
// hands the words to the search page, which also looks through all texts (M1.5).
// Names are matched here in the window: the Entry list is already loaded, so this is instant.

import { useEffect, useMemo, useState } from 'react';
import type { EntrySummary, EntryTypeInfo } from '../../../shared/api';
import { findEntries } from '../../../shared/find-entries';
import { t, typeLabel } from '../i18n/i18n';
import { isDiscarded, ListCanonBadge, useCanonLists } from '../ui/CanonStatus';
import { Icon, Keys, Marked, TypeIcon, useScrollingClass } from '../ui/components';

const SHOWN = 8;

interface Props {
  entries: EntrySummary[];
  types: Map<string, EntryTypeInfo>;
  onOpen: (id: string) => void;
  label?: string;
  enterHint?: string;
  matchLimit?: number;
  onSearchTexts?: (query: string) => void;
  onClose: () => void;
}

type Row = { kind: 'entry'; entry: EntrySummary; alias: string | null } | { kind: 'texts' };

export function QuickSwitcher({
  entries, types, label = t('search.switcherLabel'), onOpen, onSearchTexts, onClose, enterHint, matchLimit = SHOWN,
}: Props) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const q = query.trim();
  const canonLists = useCanonLists();

  const rows = useMemo<Row[]>(() => {
    const visible = canonLists?.discardedEntriesInLists === 'hidden'
      ? entries.filter((entry) => entry.canonStatus !== 'discarded') : entries;
    const matches = q
      ? findEntries(visible, q, matchLimit)
      : [...visible]
          .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
          .slice(0, SHOWN)
          .map((entry) => ({ entry, alias: null }));
    const found: Row[] = matches.map((m) => ({ kind: 'entry', entry: m.entry, alias: m.alias }));
    return q && onSearchTexts ? [...found, { kind: 'texts' }] : found;
  }, [entries, matchLimit, onSearchTexts, q, canonLists]);

  const listRef = useScrollingClass<HTMLUListElement>(rows.some(row => row.kind === 'entry'));

  // Back to where the author was (e.g. the text) when the switcher closes. Read while
  // rendering: by the time effects run, the search field has already taken the focus.
  const [before] = useState(() => document.activeElement);
  useEffect(() => {
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, [before]);

  useEffect(() => setActive(0), [q, rows.length]);
  useEffect(() => {
    listRef.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const pick = (row: Row | undefined) => {
    if (!row) return;
    if (row.kind === 'entry') onOpen(row.entry.id);
    else onSearchTexts?.(q);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (rows.length === 0) return;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + step + rows.length) % rows.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(rows[active]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const words = q ? [q] : [];
  const entryRows = rows.flatMap((r, i) => (r.kind === 'entry' ? [{ r, i }] : []));
  const textsIndex = rows.findIndex((r) => r.kind === 'texts');

  return (
    <div className="app-overlay">
      <div className="wb-scrim switcher-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div className="wb-suggest switcher text-ui" role="dialog" aria-modal="true" aria-label={label}>
          <div className="wb-input switcher-input text-ui">
            <span className="wb-input-icon">
              <Icon name="search" />
            </span>
            <input
              autoFocus
              value={query}
              placeholder={t('search.switcherPlaceholder')}
              aria-label={label}
              aria-controls="switcher-list"
              aria-activedescendant={rows[active] ? `switcher-row-${active}` : undefined}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKeyDown}
            />
          </div>

          {!q && entryRows.length > 0 && <div className="switcher-head text-label">{t('search.recent')}</div>}
          {q && entryRows.length === 0 && <div className="menu-note text-ui">{t('search.noNames')}</div>}
          {entryRows.length > 0 && (
            <ul className="wb-suggest-items switcher-list wb-scroll" id="switcher-list" role="listbox" ref={listRef}>
              {entryRows.map(({ r, i }) => {
                if (r.kind !== 'entry') return null;
                const type = types.get(r.entry.typeId);
                return (
                  <li
                    key={r.entry.id}
                    id={`switcher-row-${i}`}
                    role="option"
                    aria-selected={i === active}
                    className={`wb-suggest-item${i === active ? ' is-active' : ''}`}
                    data-entry-id={r.entry.id}
                    data-discarded={isDiscarded(!!canonLists, r.entry.canonStatus) || undefined}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      // Only the left button opens; the right one shows the menu (Issue #21).
                      if (e.button === 0) pick(r);
                    }}
                  >
                    {type && <TypeIcon type={type.baseType} />}
                    <span className="wb-suggest-name">
                      <Marked text={r.entry.name} words={r.alias ? [] : words} />
                    </span>
                    <ListCanonBadge status={r.entry.canonStatus} lists={canonLists} />
                    {r.alias && (
                      <span className="wb-suggest-alias text-caption">
                        <Marked text={r.alias} words={words} />
                      </span>
                    )}
                    <span className="wb-suggest-type text-caption">{type ? typeLabel(type) : ''}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {textsIndex >= 0 && (
            <div
              id={`switcher-row-${textsIndex}`}
              role="option"
              aria-selected={textsIndex === active}
              className={`wb-suggest-create${entryRows.length === 0 ? ' is-only' : ''}${textsIndex === active ? ' is-active' : ''}`}
              onMouseEnter={() => setActive(textsIndex)}
              onMouseDown={(e) => {
                e.preventDefault();
                if (e.button === 0) onSearchTexts?.(q);
              }}
            >
              <span className="wb-side-icon">
                <Icon name="search" />
              </span>
              <span className="wb-suggest-name">{t('search.inTexts', { query: q })}</span>
            </div>
          )}

          <div className="wb-suggest-hints text-caption">
            <Keys keys={[t('editor.keyUp'), t('editor.keyDown')]} label={t('editor.hintSelect')} />
            <Keys keys={[t('editor.keyEnter')]} label={enterHint ?? t(onSearchTexts ? 'search.hintOpen' : 'familyTree.centerHint')} />
            <Keys keys={[t('editor.keyEsc')]} label={t('editor.hintClose')} />
          </div>
        </div>
      </div>
    </div>
  );
}
