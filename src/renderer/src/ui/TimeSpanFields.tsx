// Reusable Time Span editor fields. The surrounding dialog owns saving and errors.
import { useId } from 'react';
import { formatWorldDate, parseWorldDate, type DateError } from '../../../shared/calendar';
import { DATE_PRECISIONS, readTimeSpan, type DatePrecision, type TimeBoundary, type TimeSpan, type TimeSpanResult } from '../../../shared/time-span';
import { t } from '../i18n/i18n';
import { Input } from './components';

type BoundaryOption = DatePrecision | Exclude<TimeBoundary['kind'], 'date'> | 'none';
const START_OPTIONS = [...DATE_PRECISIONS, 'unknown'] as const;
const END_OPTIONS = [...START_OPTIONS, 'open'] as const;

interface BoundaryDraft {
  option: BoundaryOption;
  date: string;
  date2: string;
}

export interface TimeSpanDraft {
  start: BoundaryDraft;
  end: BoundaryDraft;
}

function draftBoundary(boundary: TimeBoundary | undefined, defaultOption: BoundaryOption): BoundaryDraft {
  return boundary?.kind === 'date'
    ? {
        option: boundary.precision,
        date: formatWorldDate(boundary.date),
        date2: boundary.precision === 'between' ? formatWorldDate(boundary.date2) : '',
      }
    : { option: boundary?.kind ?? defaultOption, date: '', date2: '' };
}

export function timeSpanDraft(span: TimeSpan | null, allowNoEnd: boolean): TimeSpanDraft {
  return { start: draftBoundary(span?.start, 'exact'), end: draftBoundary(span?.end, allowNoEnd ? 'none' : 'open') };
}

function readDraftBoundary(draft: BoundaryDraft, eraSuffix: string): { value: TimeBoundary | undefined } | { error: DateError } {
  const { option } = draft;
  if (option === 'none') return { value: undefined };
  if (option === 'unknown' || option === 'open') return { value: { kind: option } };

  const first = parseWorldDate(draft.date, eraSuffix);
  if ('error' in first) return first;
  if (option !== 'between') return { value: { kind: 'date', date: first.value, precision: option } };
  const second = parseWorldDate(draft.date2, eraSuffix);
  if ('error' in second) return second;
  return { value: { kind: 'date', date: first.value, precision: option, date2: second.value } };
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
  options: readonly BoundaryOption[];
  disabled: boolean;
  onChange: (draft: BoundaryDraft) => void;
}

function BoundaryFields({ label, draft, options, disabled, onChange }: BoundaryFieldsProps) {
  const labelId = useId();
  return (
    <fieldset className="time-boundary-fields" disabled={disabled}>
      <legend id={labelId} className="text-ui-strong">{label}</legend>
      <select
        aria-labelledby={labelId}
        className="wb-input text-ui connection-select"
        value={draft.option}
        onChange={(e) => onChange({ ...draft, option: e.target.value as BoundaryOption })}
      >
        {options.map((option) => <option key={option} value={option}>{t(`timeSpan.options.${option}`)}</option>)}
      </select>
      {DATE_PRECISIONS.some((precision) => precision === draft.option) && (
        <div className="form-row">
          <Input
            className="form-grow"
            label={t('timeSpan.dateLabel')}
            value={draft.date}
            placeholder={t('timeSpan.datePlaceholder')}
            onChange={(e) => onChange({ ...draft, date: e.target.value })}
          />
          {draft.option === 'between' && (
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
        options={START_OPTIONS}
        disabled={disabled}
        onChange={(start) => onChange({ ...draft, start })}
      />
      <BoundaryFields
        label={endLabel}
        draft={draft.end}
        options={allowNoEnd ? ['none', ...END_OPTIONS] : END_OPTIONS}
        disabled={disabled}
        onChange={(end) => onChange({ ...draft, end })}
      />
    </>
  );
}
