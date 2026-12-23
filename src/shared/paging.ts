/** One page of a long list, newest first. */
export interface Page<T> {
  rows: T[];
  /** Pass back as `after` to continue below the last row. */
  nextCursor: string | null;
}
