import type { Page } from '../shared/paging';

/** Where a page starts: below the row with this time and id. */
export interface PageCursor {
  time: string;
  id: string;
}

export function pageCursor(raw: string): PageCursor | null {
  const [time, id, extra] = raw.split('/');
  return time && id && extra === undefined && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(time)
    ? { time, id }
    : null;
}

/** `rows` holds one more than fits on a page when there is a next one. */
export function page<T>(rows: T[], cursor: (row: T) => string, size: number): Page<T> {
  return {
    nextCursor: rows.length > size ? cursor(rows[size - 1]!) : null,
    rows: rows.slice(0, size),
  };
}
