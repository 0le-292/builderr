import { useCallback, useRef, useState } from 'react';
import type { EntryDetail, WorldInfo } from '../../../shared/api';
import { ageOf, type TimedBaseType, type TimeSpan } from '../../../shared/time-span';
import { api, codeOf } from '../api/client';
import { whenSaved } from '../editor/EntryEditor';
import { errorText, t } from '../i18n/i18n';
import { formatTimeBoundary, formatTimeSpan } from '../i18n/time-span';
import { Button, Dialog, Icon } from '../ui/components';
import { readTimeSpanDraft, timeSpanDraft, TimeSpanFields } from '../ui/TimeSpanFields';

type WorldTime = Pick<WorldInfo, 'eraSuffix' | 'presentYear'>;

interface Props {
  worldId: string;
  worldTime: WorldTime;
  entry: EntryDetail;
  baseType: TimedBaseType;
  onSaved: (entry: EntryDetail) => void;
}

function timeLabels(baseType: TimedBaseType) {
  switch (baseType) {
    case 'character':
      return { title: t('timeSpan.lifespan'), start: t('timeSpan.born'), end: t('timeSpan.died') };
    case 'organization':
    case 'state':
      return { title: t('timeSpan.existence'), start: t('timeSpan.founded'), end: t('timeSpan.dissolved') };
    case 'event':
      return { title: t('timeSpan.eventDate'), start: t('timeSpan.start'), end: t('timeSpan.end') };
  }
}

function timeRows(span: TimeSpan, baseType: TimedBaseType, { eraSuffix, presentYear }: WorldTime) {
  if (baseType === 'event') return [[t('timeSpan.when'), formatTimeSpan(span, eraSuffix)]];
  const labels = timeLabels(baseType);
  const age = baseType === 'character' ? ageOf(span, presentYear) : null;
  let start = formatTimeBoundary(span.start, eraSuffix);
  const end = span.end && span.end.kind !== 'open' ? formatTimeBoundary(span.end, eraSuffix) : t('timeSpan.openEnd');
  if (age) {
    const years = age.approximate ? t('timeSpan.approximateYears', { years: age.years }) : String(age.years);
    const label = t(age.deceased ? 'timeSpan.diedAged' : 'timeSpan.age', { years });
    start = t('timeSpan.withAge', { date: start, age: label });
  }
  return [[labels.start, start], [labels.end, end]];
}

export function EntryTimePanel({ worldId, worldTime, entry, baseType, onSaved }: Props) {
  const [editing, setEditing] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setEditing(false);
    trigger.current?.focus();
  }, []);
  const labels = timeLabels(baseType);

  return (
    <div className="entry-time-panel">
      <button
        type="button"
        ref={trigger}
        className="entry-time text-ui"
        title={t('timeSpan.edit', { title: labels.title })}
        aria-haspopup="dialog"
        onClick={() => setEditing(true)}
      >
        <span className="entry-time-content">
          <span className="text-ui-strong">{labels.title}</span>
          {entry.timeSpan
            ? timeRows(entry.timeSpan, baseType, worldTime).map(([label, value]) => (
                <span className="entry-time-row" key={label}>
                  <span>{label}</span>
                  <span className="wb-date">{value}</span>
                </span>
              ))
            : <span className="entry-time-undated">{t('timeSpan.undated')}</span>}
        </span>
        <Icon name="feather" />
      </button>
      {editing && (
        <EntryTimeDialog
          worldId={worldId}
          entry={entry}
          eraSuffix={worldTime.eraSuffix}
          baseType={baseType}
          onSaved={onSaved}
          onClose={close}
        />
      )}
    </div>
  );
}

interface DialogProps extends Omit<Props, 'worldTime'> {
  eraSuffix: string;
  onClose: () => void;
}

function EntryTimeDialog({ worldId, entry, baseType, eraSuffix, onSaved, onClose }: DialogProps) {
  const allowNoEnd = baseType === 'event';
  const [draft, setDraft] = useState(() => timeSpanDraft(entry.timeSpan, allowNoEnd));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dismiss = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);
  const labels = timeLabels(baseType);

  const save = async (span: TimeSpan | null) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await whenSaved(entry.id);
      onSaved(await (span ? api.setTimeSpan(worldId, entry.id, span) : api.removeTimeSpan(worldId, entry.id)));
      onClose();
    } catch (err) {
      setError(errorText(codeOf(err)));
      setBusy(false);
    }
  };

  const submit = () => {
    const result = readTimeSpanDraft(draft, eraSuffix, allowNoEnd);
    if ('error' in result) setError(errorText(result.error));
    else void save(result.value);
  };

  return (
    <Dialog
      title={t('timeSpan.edit', { title: labels.title })}
      onClose={dismiss}
      onSubmit={submit}
      actions={
        <>
          {entry.timeSpan && (
            <Button variant="danger" disabled={busy} onClick={() => void save(null)}>{t('timeSpan.remove')}</Button>
          )}
          <span className="form-grow" />
          <Button variant="ghost" disabled={busy} onClick={dismiss}>{t('entry.cancel')}</Button>
          <Button variant="primary" type="submit" disabled={busy}>{t('fieldMenu.save')}</Button>
        </>
      }
    >
      <div className="form-stack">
        <TimeSpanFields
          draft={draft}
          startLabel={labels.start}
          endLabel={labels.end}
          allowNoEnd={allowNoEnd}
          disabled={busy}
          onChange={(next) => {
            setDraft(next);
            setError(null);
          }}
        />
        {error && <div className="wb-field-error-text" role="alert">{error}</div>}
      </div>
    </Dialog>
  );
}
