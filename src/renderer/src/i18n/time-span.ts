import { formatWorldDate } from '../../../shared/calendar';
import type { TimeBoundary, TimeSpan } from '../../../shared/time-span';
import { formatDateWithEra, t } from './i18n';

export function formatTimeBoundary(boundary: TimeBoundary, eraSuffix: string): string {
  if (boundary.kind === 'unknown') return t('timeSpan.unknown');
  if (boundary.kind === 'open') return t('timeSpan.today');

  const date = formatWorldDate(boundary.date);
  if (boundary.precision === 'between') {
    const date2 = formatDateWithEra(formatWorldDate(boundary.date2), eraSuffix);
    return t('timeSpan.between', { date, date2 });
  }
  const withEra = formatDateWithEra(date, eraSuffix);
  return boundary.precision === 'exact' ? withEra : t(`timeSpan.${boundary.precision}`, { date: withEra });
}

export function formatTimeSpanStart(span: TimeSpan, eraSuffix: string): string {
  return formatTimeBoundary(span.start, span.end?.kind === 'date' ? '' : eraSuffix);
}

export function formatTimeSpan(span: TimeSpan, eraSuffix: string): string {
  const start = formatTimeSpanStart(span, eraSuffix);
  return span.end ? t('timeSpan.range', { start, end: formatTimeBoundary(span.end, eraSuffix) }) : start;
}
