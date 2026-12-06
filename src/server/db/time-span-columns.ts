import type { DateGranularity } from '../../shared/calendar';
import type { DatePrecision, TimeBoundary, TimeSpan, TimeSpanStart } from '../../shared/time-span';

const BOUNDARY_COLUMNS = ['kind', 'value', 'granularity', 'precision', 'value2', 'granularity2'] as const;
export const TIME_SPAN_COLUMNS = ['start', 'end'].flatMap((side) => BOUNDARY_COLUMNS.map((column) => `${side}_${column}`));

interface BoundaryColumns {
  kind: TimeBoundary['kind'] | null;
  value: number | null;
  granularity: DateGranularity | null;
  precision: DatePrecision | null;
  value2: number | null;
  granularity2: DateGranularity | null;
}

type PrefixedColumns<Side extends string> = {
  [Column in keyof BoundaryColumns as `${Side}_${Column}`]: BoundaryColumns[Column];
};
export type TimeSpanRow = PrefixedColumns<'start'> & PrefixedColumns<'end'>;

/** All date columns are populated together by timeSpanValues, after API validation. */
function boundaryFromRow(row: TimeSpanRow, side: 'start' | 'end'): TimeBoundary | undefined {
  const kind = row[`${side}_kind`];
  if (kind === null) return undefined;
  if (kind !== 'date') return { kind };

  const date = { value: row[`${side}_value`]!, granularity: row[`${side}_granularity`]! };
  const precision = row[`${side}_precision`]!;
  if (precision !== 'between') return { kind, date, precision };
  return {
    kind, date, precision,
    date2: { value: row[`${side}_value2`]!, granularity: row[`${side}_granularity2`]! },
  };
}

export function timeSpanFromRow(row: TimeSpanRow): TimeSpan {
  // A stored Entry Time Span always has a start, and 'open' is only allowed at the end.
  const start = boundaryFromRow(row, 'start') as TimeSpanStart;
  const end = boundaryFromRow(row, 'end');
  return end ? { start, end } : { start };
}

export function optionalTimeSpanFromRow(row: TimeSpanRow): TimeSpan | null {
  return row.start_kind === null ? null : timeSpanFromRow(row);
}

function boundaryValues(boundary: TimeBoundary | undefined): Array<string | number | null> {
  if (boundary?.kind !== 'date') return [boundary?.kind ?? null, null, null, null, null, null];
  const { kind, date, precision } = boundary;
  const second = precision === 'between' ? boundary.date2 : null;
  return [kind, date.value, date.granularity, precision, second?.value ?? null, second?.granularity ?? null];
}

export function timeSpanValues(span: TimeSpan | null): Array<string | number | null> {
  return [...boundaryValues(span?.start), ...boundaryValues(span?.end)];
}
