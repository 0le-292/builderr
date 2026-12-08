import { backupServer, type BackupOptions } from './server-backup';

function parseField(field: string, min: number, max: number): Set<number> {
  const values = new Set<number>();
  for (const part of field.split(',')) {
    const match = /^(\*|\d+)(?:-(\d+))?(?:\/(\d+))?$/.exec(part);
    if (!match) throw new Error(`Invalid backup schedule field: ${field}`);
    const [, first, last, stride] = match;
    const start = first === '*' ? min : Number(first);
    const end = last === undefined ? (first === '*' || stride !== undefined ? max : start) : Number(last);
    const step = stride === undefined ? 1 : Number(stride);
    if (start < min || end > max || start > end || !Number.isSafeInteger(step) || step < 1
      || (first === '*' && last !== undefined)) {
      throw new Error(`Invalid backup schedule field: ${field}`);
    }
    for (let value = start; value <= end; value += step) values.add(value);
  }
  return values;
}

export function parseBackupSchedule(expression: string): (date: Date) => boolean {
  const fields = expression.trim().split(/\s+/);
  if (fields.length !== 5) throw new Error('BACKUP_SCHEDULE requires five numeric cron fields');
  const [minute, hour, day, month, weekday] = fields as [string, string, string, string, string];
  const minutes = parseField(minute, 0, 59);
  const hours = parseField(hour, 0, 23);
  const days = parseField(day, 1, 31);
  const months = parseField(month, 1, 12);
  const weekdays = parseField(weekday, 0, 7);
  if (weekdays.has(7)) weekdays.add(0);

  return (date) => {
    const dayMatches = days.has(date.getDate());
    const weekdayMatches = weekdays.has(date.getDay());
    // Cron runs when either day field matches if both are restricted.
    const dateMatches = day.startsWith('*') || weekday.startsWith('*')
      ? dayMatches && weekdayMatches
      : dayMatches || weekdayMatches;
    return minutes.has(date.getMinutes()) && hours.has(date.getHours())
      && months.has(date.getMonth() + 1) && dateMatches;
  };
}

export function scheduleBackups(options: BackupOptions, matches: (date: Date) => boolean): () => Promise<void> {
  let lastMinute: number | undefined;
  let active: Promise<void> | undefined;
  const timer = setInterval(() => {
    const now = new Date();
    const minute = Math.floor(now.getTime() / 60_000);
    if (active || minute === lastMinute || !matches(now)) return;
    lastMinute = minute;
    active = backupServer(options, now)
      .then(() => undefined, () => undefined)
      .finally(() => { active = undefined; });
  }, 1000);
  return async () => {
    clearInterval(timer);
    await active;
  };
}
