import { useCallback, useId, useRef, useState, type MouseEventHandler } from 'react';
import type { EntryDetail, WorldTime } from '../../../shared/api';
import type { WorldDate } from '../../../shared/calendar';
import { ageOf, isUncertainBoundary, type EntryTimeRules, type TimeBoundary, type TimeSpan } from '../../../shared/time-span';
import { api, codeOf } from '../api/client';
import { whenSaved } from '../editor/EntryEditor';
import { errorText, t } from '../i18n/i18n';
import { formatTimeBoundary } from '../i18n/time-span';
import { Button, Dialog } from '../ui/components';
import { readTimeSpanDraft, timeSpanDraft, TimeSpanFields } from '../ui/TimeSpanFields';

interface Props {
  worldId: string;
  readOnly?: boolean;
  worldTime: WorldTime;
  entry: EntryDetail;
  rules: EntryTimeRules;
  onSaved: (entry: EntryDetail) => void;
}

function formatAge(span: TimeSpan, present: WorldDate): string | undefined {
  const age = ageOf(span, present);
  if (!age) return;
  const years = age.approximate ? t('timeSpan.approximateYears', { years: age.years }) : String(age.years);
  return t(age.deceased ? 'timeSpan.diedAged' : 'timeSpan.age', { years });
}

export function EntryTimePanel({ worldId, readOnly, worldTime, entry, rules, onSaved }: Props) {
  const [editing, setEditing] = useState(false);
  const headingId = useId();
  const section = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setEditing(false);
    requestAnimationFrame(() => {
      const target = trigger.current?.isConnected ? trigger.current : section.current?.querySelector('button');
      target?.focus();
    });
  }, []);
  const edit: MouseEventHandler<HTMLButtonElement> = (event) => {
    trigger.current = event.currentTarget;
    setEditing(true);
  };
  const span = entry.timeSpan;
  const startLabel = span?.end ? rules.startLabel : rules.pointLabel ?? rules.startLabel;
  const age = span && rules.showAge ? formatAge(span, worldTime.present) : undefined;

  return (
    <section ref={section} className="wb-fields text-ui" aria-labelledby={headingId}>
      <h2 id={headingId} className="wb-section-title text-section">{t(`timeSpan.${rules.title}`)}</h2>
      <dl className="wb-field-rows">
        <TimeRow
          label={t(`timeSpan.${startLabel}`)}
          boundary={span?.start}
          eraSuffix={worldTime.eraSuffix}
          age={age}
          onEdit={readOnly ? undefined : edit}
        />
        {span?.end && (
          <TimeRow
            label={t(`timeSpan.${rules.endLabel}`)}
            boundary={span.end}
            eraSuffix={worldTime.eraSuffix}
            openLabel={t(`timeSpan.${rules.openEndLabel}`)}
            onEdit={readOnly ? undefined : edit}
          />
        )}
      </dl>
      {editing && (
        <EntryTimeDialog
          worldId={worldId}
          entry={entry}
          eraSuffix={worldTime.eraSuffix}
          rules={rules}
          onSaved={onSaved}
          onClose={close}
        />
      )}
    </section>
  );
}

interface TimeRowProps {
  label: string;
  boundary: TimeBoundary | undefined;
  eraSuffix: string;
  age?: string;
  openLabel?: string;
  onEdit?: MouseEventHandler<HTMLButtonElement>;
}

function TimeRow({ label, boundary, eraSuffix, age, openLabel, onEdit }: TimeRowProps) {
  const uncertain = isUncertainBoundary(boundary);
  const date = boundary?.kind === 'open' && openLabel ? openLabel : boundary && formatTimeBoundary(boundary, eraSuffix);
  const value = <>
    {boundary
      ? <span className={uncertain ? 'wb-date wb-date-uncertain' : 'wb-date'}>{date}</span>
      : <span className="wb-field-empty">{t('timeSpan.undated')}</span>}
    {age && t('timeSpan.ageDetail', { age })}
  </>;
  return (
    <div className="wb-field-row">
      <dt className="wb-field-name text-ui">{label}</dt>
      <dd className="wb-field-value">
        {onEdit ? <button type="button" className="field-value-button"
          title={t('fieldValue.edit', { name: label })} aria-haspopup="dialog" onClick={onEdit}>{value}</button> : value}
      </dd>
    </div>
  );
}

interface DialogProps extends Omit<Props, 'worldTime'> {
  eraSuffix: string;
  onClose: () => void;
}

function EntryTimeDialog({ worldId, entry, rules, eraSuffix, onSaved, onClose }: DialogProps) {
  const allowNoEnd = rules.allowsNoEnd;
  const [draft, setDraft] = useState(() => timeSpanDraft(entry.timeSpan, allowNoEnd));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dismiss = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);

  const save = async (span: TimeSpan | null) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await whenSaved(worldId, entry.id);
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
      title={t('timeSpan.edit', { title: t(`timeSpan.${rules.title}`) })}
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
          startLabel={t(`timeSpan.${rules.startLabel}`)}
          endLabel={t(`timeSpan.${rules.endLabel}`)}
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
