// Reusable Time Span editor fields. The surrounding dialog owns saving and errors.
import { formatWorldDate, parseWorldDate } from '../../../shared/calendar';
import { DATE_PRECISIONS, readTimeSpan, type DatePrecision, type TimeSpan, type TimeSpanEnd, type TimeSpanResult } from '../../../shared/time-span';
import { t } from '../i18n/i18n';
import { Input } from './components';

type BoundaryKind = TimeSpanEnd['kind'] | 'none';

interface BoundaryDraft {
  kind: BoundaryKind;
  date: string;
  precision: DatePrecision;
  date2: string;
}

export interface TimeSpanDraft {
  start: BoundaryDraft;
  end: BoundaryDraft;
}

function draftBoundary(boundary: TimeSpanEnd | undefined, defaultKind: BoundaryKind): BoundaryDraft {
  return boundary?.kind === 'date'
    ? {
        kind: 'date',
        date: formatWorldDate(boundary.date),
        precision: boundary.precision,
        date2: boundary.precision === 'between' ? formatWorldDate(boundary.date2) : '',
      }
    : { kind: boundary?.kind ?? defaultKind, date: '', precision: 'exact', date2: '' };
}

export function timeSpanDraft(span: TimeSpan | null, allowNoEnd: boolean): TimeSpanDraft {
  return { start: draftBoundary(span?.start, 'date'), end: draftBoundary(span?.end, allowNoEnd ? 'none' : 'open') };
}

function readDraftBoundary(draft: BoundaryDraft, eraSuffix: string): { value: TimeSpanEnd | undefined } | { error: 'date_invalid' | 'date_out_of_range' } {
  const { kind, precision } = draft;
  if (kind === 'none') return { value: undefined };
  if (kind !== 'date') return { value: { kind } };

  const first = parseWorldDate(draft.date, eraSuffix);
  if ('error' in first) return first;
  if (precision !== 'between') return { value: { kind, date: first.value, precision } };
  const second = parseWorldDate(draft.date2, eraSuffix);
  if ('error' in second) return second;
  return { value: { kind, date: first.value, precision, date2: second.value } };
}

export function readTimeSpanDraft(draft: TimeSpanDraft, eraSuffix: string, allowNoEnd: boolean): TimeSpanResult {
  const start = readDraftBoundary(draft.start, eraSuffix);
  if ('error' in start) return start;
  const end = readDraftBoundary(draft.end, eraSuffix);
  if ('error' in end) return end;
  return readTimeSpan({ start: start.value, end: end.value }, allowNoEnd);
}

interface BoundaryFieldsProps {
  label: string;
  draft: BoundaryDraft;
  kinds: readonly BoundaryKind[];
  disabled: boolean;
  onChange: (draft: BoundaryDraft) => void;
}

function BoundaryFields({ label, draft, kinds, disabled, onChange }: BoundaryFieldsProps) {
  return (
    <fieldset className="time-boundary-fields" disabled={disabled}>
      <legend className="text-ui-strong">{label}</legend>
      <div className="form-row">
        <label className="wb-field form-grow">
          <span className="wb-field-label text-label">{t('timeSpan.kindLabel')}</span>
          <select
            className="wb-input text-ui connection-select"
            value={draft.kind}
            onChange={(e) => onChange({ ...draft, kind: e.target.value as BoundaryKind })}
          >
            {kinds.map((kind) => <option key={kind} value={kind}>{t(`timeSpan.kind.${kind}`)}</option>)}
          </select>
        </label>
        {draft.kind === 'date' && (
          <label className="wb-field form-grow">
            <span className="wb-field-label text-label">{t('timeSpan.precisionLabel')}</span>
            <select
              className="wb-input text-ui connection-select"
              value={draft.precision}
              onChange={(e) => onChange({ ...draft, precision: e.target.value as DatePrecision })}
            >
              {DATE_PRECISIONS.map((precision) => (
                <option key={precision} value={precision}>{t(`timeSpan.precision.${precision}`)}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {draft.kind === 'date' && (
        <div className="form-row">
          <Input
            className="form-grow"
            label={t('timeSpan.dateLabel')}
            value={draft.date}
            placeholder={t('timeSpan.datePlaceholder')}
            onChange={(e) => onChange({ ...draft, date: e.target.value })}
          />
          {draft.precision === 'between' && (
            <Input
              className="form-grow"
              label={t('timeSpan.secondDateLabel')}
              value={draft.date2}
              placeholder={t('timeSpan.datePlaceholder')}
              onChange={(e) => onChange({ ...draft, date2: e.target.value })}
            />
          )}
        </div>
      )}
    </fieldset>
  );
}

interface TimeSpanFieldsProps {
  draft: TimeSpanDraft;
  startLabel: string;
  endLabel: string;
  allowNoEnd?: boolean;
  disabled: boolean;
  onChange: (draft: TimeSpanDraft) => void;
}

export function TimeSpanFields({ draft, startLabel, endLabel, allowNoEnd, disabled, onChange }: TimeSpanFieldsProps) {
  return (
    <>
      <BoundaryFields
        label={startLabel}
        draft={draft.start}
        kinds={['date', 'unknown']}
        disabled={disabled}
        onChange={(start) => onChange({ ...draft, start })}
      />
      <BoundaryFields
        label={endLabel}
        draft={draft.end}
        kinds={allowNoEnd ? ['none', 'date', 'open', 'unknown'] : ['date', 'open', 'unknown']}
        disabled={disabled}
        onChange={(end) => onChange({ ...draft, end })}
      />
    </>
  );
}
