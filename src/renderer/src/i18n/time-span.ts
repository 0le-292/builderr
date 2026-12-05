import { formatWorldDate } from '../../../shared/calendar';
import type { TimeSpan, TimeSpanEnd } from '../../../shared/time-span';
import { t } from './i18n';

export function formatTimeBoundary(boundary: TimeSpanEnd, eraSuffix: string): string {
  if (boundary.kind === 'unknown') return t('timeSpan.unknown');
  if (boundary.kind === 'open') return t('timeSpan.today');

  const date = formatWorldDate(boundary.date, boundary.precision === 'between' ? '' : eraSuffix);
  if (boundary.precision === 'exact') return date;
  if (boundary.precision === 'between') {
    return t('timeSpan.between', { date, date2: formatWorldDate(boundary.date2, eraSuffix) });
  }
  return t(`timeSpan.${boundary.precision}`, { date });
}

export function formatTimeSpan(span: TimeSpan, eraSuffix: string): string {
  const start = formatTimeBoundary(span.start, span.end?.kind === 'date' ? '' : eraSuffix);
  return span.end ? t('timeSpan.range', { start, end: formatTimeBoundary(span.end, eraSuffix) }) : start;
}
