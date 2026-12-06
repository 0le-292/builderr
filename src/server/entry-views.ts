// View preferences are local to an installation. The same file format is used
// by the Network and the Family Tree, in separate folders.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const VIEW_ID = /^[A-Za-z0-9_-]{1,64}$/;

export class EntryViewStore<View> {
  constructor(
    private readonly dir: string,
    private readonly parse: (raw: unknown) => View | null,
    private readonly limit?: number,
  ) {}

  get(worldId: string, entryId: string): View | null {
    return this.load(worldId).find((item) => item.entryId === entryId)?.view ?? null;
  }

  set(worldId: string, entryId: string, view: View): void {
    const file = this.file(worldId);
    if (!file || !VIEW_ID.test(entryId)) return;
    const views = [{ entryId, view }, ...this.load(worldId).filter((item) => item.entryId !== entryId)].slice(0, this.limit);
    mkdirSync(this.dir, { recursive: true });
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, JSON.stringify({ version: 1, views }));
    renameSync(tmp, file);
  }

  private load(worldId: string): Array<{ entryId: string; view: View }> {
    const file = this.file(worldId);
    if (!file || !existsSync(file)) return [];
    try {
      const raw = JSON.parse(readFileSync(file, 'utf8')) as { views?: Array<{ entryId?: unknown; view?: unknown }> };
      if (!Array.isArray(raw.views)) return [];
      const views: Array<{ entryId: string; view: View }> = [];
      for (const item of raw.views) {
        const view = this.parse(item?.view);
        if (typeof item?.entryId === 'string' && VIEW_ID.test(item.entryId) && view) views.push({ entryId: item.entryId, view });
      }
      return views.slice(0, this.limit);
    } catch {
      return [];
    }
  }

  private file(worldId: string): string | null {
    return VIEW_ID.test(worldId) ? join(this.dir, `${worldId}.json`) : null;
  }
}
