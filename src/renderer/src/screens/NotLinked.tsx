import { useEffect, useState } from 'react';
import type { NotLinkedText } from '../../../shared/link-suggestions';
import { api, codeOf } from '../api/client';
import { otherHolder, useConnection } from '../api/connection';
import { whenSaved } from '../editor/text-saves';
import { errorText, t } from '../i18n/i18n';
import { Button, Icon } from '../ui/components';
import { RelationEntryLink } from '../ui/RelationDetails';
import type { ConnectionContext } from './ConnectionsPanel';

export interface LinkSuggestionActions {
  busy: boolean;
  onLink: (row: NotLinkedText) => void;
  onIgnore: (row: Pick<NotLinkedText, 'entry' | 'names' | 'text'>) => void;
  onReset: () => void;
}

export function NotLinked({ context, actions, revision }: {
  context: ConnectionContext;
  actions: LinkSuggestionActions;
  revision: number;
}) {
  const { worldId, entryId, baseTypes, onOpenEntry, readOnly, blocked } = context;
  const connection = useConnection();
  // Renaming the open Entry or changing its Aliases can add or remove matches at once.
  const target = context.entries.find((entry) => entry.id === entryId);
  const targetNames = JSON.stringify([target?.name, target?.aliases]);
  const [rows, setRows] = useState<NotLinkedText[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    setError(null);
    void whenSaved(worldId).then(() => alive ? api.notLinked(worldId, entryId) : undefined).then(
      (result) => { if (alive && result) setRows(result); },
      (err) => { if (alive) setError(errorText(codeOf(err))); },
    );
    return () => { alive = false; };
  }, [worldId, entryId, targetNames, revision, retry]);

  if (error) return (
    <div className="connections-error" role="alert">
      <span className="wb-field-error-text">{error}</span>
      <Button size="sm" variant="ghost" onClick={() => setRetry(retry + 1)}>{t('connections.retry')}</Button>
    </div>
  );
  if (!rows.length) return null;
  return (
    <details className="not-linked wb-rel-group">
      <summary className="wb-rel-label">
        <Icon name="chevron-right" />
        {t('linkSuggestions.notLinked', { count: rows.length })}
      </summary>
      {rows.map((row) => {
        const { entry, before, text, after } = row;
        const holder = otherHolder(entry.id, connection);
        const locked = holder ? t('linkSuggestions.locked', { name: holder.writerName }) : undefined;
        return (
          <div className="not-linked-source" key={entry.id}>
            <RelationEntryLink entry={entry} baseType={baseTypes.get(entry.id)} onOpenEntry={onOpenEntry} />
            <div className="not-linked-excerpt">{before}<mark>{text}</mark>{after}</div>
            {(!readOnly || blocked) && (
              <div className="not-linked-actions">
                <Button size="sm" icon="link" disabled={blocked || actions.busy || !!holder} title={locked}
                  onClick={() => actions.onLink(row)}>{t('linkSuggestions.link')}</Button>
                <Button size="sm" variant="ghost" disabled={blocked || actions.busy}
                  onClick={() => actions.onIgnore(row)}>{t('linkSuggestions.ignoreShort')}</Button>
                {locked && <span className="text-label"><Icon name="lock" />{locked}</span>}
              </div>
            )}
          </div>
        );
      })}
    </details>
  );
}
