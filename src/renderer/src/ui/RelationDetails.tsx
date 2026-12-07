import type { ReactNode } from 'react';
import type { BaseType, ConnectionEntry } from '../../../shared/api';
import { isUncertainBoundary, type TimeSpan } from '../../../shared/time-span';
import { formatTimeSpan } from '../i18n/time-span';
import { TypeIcon } from './components';

export function RelationEntryLink({ entry, baseType, onOpenEntry, children }: {
  entry: ConnectionEntry;
  baseType?: BaseType;
  onOpenEntry: (id: string) => void;
  children?: ReactNode;
}) {
  return (
    <button type="button" className="connection-entry wb-entry-link" data-entry-id={entry.id} onClick={() => onOpenEntry(entry.id)}>
      {children ?? (
        <>
          {baseType && <TypeIcon type={baseType} />}
          <span className="wb-entry-link-name">{entry.name}</span>
        </>
      )}
    </button>
  );
}

export function RelationTimeSpan({ span, era }: { span: TimeSpan | null; era: string }) {
  if (!span) return null;
  const uncertain = [span.start, span.end].some(isUncertainBoundary);
  return (
    <span className={`wb-rel-span text-caption${uncertain ? ' wb-date-uncertain' : ''}`}>
      {formatTimeSpan(span, era)}
    </span>
  );
}
