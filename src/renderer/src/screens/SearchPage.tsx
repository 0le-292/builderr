// The search page (M1.5): names, Aliases and texts of all Entries, through the
// World's full-text index on the server. Hits are grouped by Entry Type; the type with
// the best hit comes first.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { EntryTypeInfo, SearchHit, SearchResult } from '../../../shared/api';
import { SEARCH_LIMIT } from '../../../shared/api';
import { api } from '../api/client';
import { t, typeLabel } from '../i18n/i18n';
import { isDiscarded, ListCanonBadge, useCanonLists } from '../ui/CanonStatus';
import { Icon, Marked, TypeIcon } from '../ui/components';

/** Wait this long after the last key before asking the server. */
const TYPING_PAUSE_MS = 150;

interface Props {
  worldId: string;
  query: string;
  revision: number;
  types: ReadonlyMap<string, EntryTypeInfo>;
  /** Changes of the search words. */
  onQuery: (query: string) => void;
  onOpen: (id: string) => void;
}

export function SearchPage({ worldId, query, revision, types, onQuery, onOpen }: Props) {
  const [result, setResult] = useState<{ data: SearchResult; hideDiscarded: boolean } | null>(null);
  // Only edits in this field need a pause. The Quick Switcher sends a complete query.
  const typedQuery = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const q = query.trim();
  const canonLists = useCanonLists();
  const hideDiscarded = canonLists?.discardedEntriesInLists === 'hidden';

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  useEffect(() => {
    if (!q) {
      typedQuery.current = null;
      return setResult(null);
    }
    let current = true;
    const timer = window.setTimeout(() => {
      typedQuery.current = null;
      api
        .search(worldId, q, hideDiscarded)
        .then((data) => current && setResult({ data, hideDiscarded }))
        .catch(() => current && setResult(null));
    }, typedQuery.current === q ? TYPING_PAUSE_MS : 0);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [worldId, q, revision, hideDiscarded]);

  // Only show what belongs to the words currently in the field.
  const shown = result?.data.query === q && result.hideDiscarded === hideDiscarded ? result.data : null;
  const groups = useMemo(() => {
    if (!shown) return [];
    const byType = new Map<string, SearchHit[]>();
    for (const hit of shown.hits) {
      const group = byType.get(hit.entry.typeId);
      if (group) group.push(hit);
      else byType.set(hit.entry.typeId, [hit]);
    }
    // Hits come best first, so a Map keeps the types in the order of their best hit:
    // "Kethra" shows the place called so before a character whose text mentions it.
    return [...byType].flatMap(([typeId, hits]) => {
      const type = types.get(typeId);
      return type ? [{ type, hits }] : [];
    });
  }, [shown, types]);
  const words = useMemo(() => q.split(/\s+/).filter(Boolean), [q]);
  // "Also called {alias}": the Alias is marked inside the sentence, wherever the language puts it.
  const [aliasBefore, aliasAfter = ''] = t('search.alsoCalled', { alias: '\u0000' }).split('\u0000');

  return (
    <div className="shell-page search-page">
      <h1 className="search-title text-title">{t('search.pageTitle')}</h1>
      <div className="wb-input search-input text-ui">
        <span className="wb-input-icon">
          <Icon name="search" />
        </span>
        <input
          ref={inputRef}
          value={query}
          placeholder={t('search.pagePlaceholder')}
          aria-label={t('search.pageTitle')}
          onChange={(e) => {
            typedQuery.current = e.target.value.trim();
            onQuery(e.target.value);
          }}
        />
      </div>

      {!q && <p className="search-note text-ui">{t('search.pageIntro')}</p>}
      {shown && shown.hits.length === 0 && <p className="search-note text-ui">{t('search.noResults', { query: q })}</p>}
      {shown && !shown.textSearched && <p className="search-note text-caption">{t('search.shortWords')}</p>}

      {groups.map(({ type, hits }) => (
        <section className="search-group" key={type.id} aria-label={typeLabel(type, 'many')}>
          <h2 className="search-group-head text-label">
            <TypeIcon type={type.baseType} />
            <span className="search-group-name">{typeLabel(type, 'many')}</span>
            <span className="search-group-count text-caption">{hits.length}</span>
          </h2>
          <ul className="search-hits">
            {hits.map((hit) => (
              <li key={hit.entry.id}>
                <button type="button" className="search-hit" data-entry-id={hit.entry.id}
                  data-discarded={isDiscarded(canonLists, hit.entry.canonStatus) || undefined} onClick={() => onOpen(hit.entry.id)}>
                  <span>
                    <span className="search-hit-name text-ui-strong"><Marked text={hit.entry.name} words={words} /></span>
                    <ListCanonBadge status={hit.entry.canonStatus} lists={canonLists} />
                  </span>
                  {hit.alias && (
                    <span className="search-hit-alias text-caption">
                      {aliasBefore}
                      <Marked text={hit.alias} words={words} />
                      {aliasAfter}
                    </span>
                  )}
                  {hit.field && (
                    <span className="search-hit-field text-ui">
                      <Marked text={hit.field} words={words} />
                    </span>
                  )}
                  {hit.excerpt && (
                    <span className="search-hit-excerpt text-ui">
                      <Marked text={hit.excerpt} words={words} />
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {shown?.more && <p className="search-note text-caption">{t('search.more', { count: SEARCH_LIMIT })}</p>}
    </div>
  );
}
