// Automatic arrangement of the Network (M2.4): a small force simulation. Lines pull their
// Entries together, all Entries push each other apart, and their boxes never overlap. An Entry
// the author drags stays where it was dropped. The arrangement can be taken out (`snapshot`)
// and put back (`restore`), so it survives a restart (Issue #53); a put-back arrangement stands
// still until something changes. Measures are in screen pixels at zoom 1; the two
// distances come from design variables (NetworkPage passes them in), the defaults are for tests.

import type { NetworkPosition } from '../../../shared/api';

export interface LayoutPoint {
  x: number;
  y: number;
}

/** The ids of the two Entries a line joins. */
export type LayoutLine = readonly [string, string];

/** One Entry as the simulation moves it. */
interface Body extends LayoutPoint {
  vx: number;
  vy: number;
  radius: number;
  fixed: boolean;
}

export interface LayoutSpacing {
  /** Length a line settles at. */
  lineLength: number;
  /** Free space kept between two Entry boxes. */
  gap: number;
}

const DEFAULT_SPACING: LayoutSpacing = { lineLength: 170, gap: 8 };
const SPRING = 0.06;
const REPULSION = 12000;
/** Pull towards the middle, so loose parts do not drift away. */
const GRAVITY = 0.004;
const FRICTION = 0.55;
const COOLING = 0.975;
/** Below this the arrangement counts as at rest. */
const ALPHA_MIN = 0.02;
/** New Entries are spread around their anchor by this angle (the golden angle), so they rarely land on each other. */
const SPREAD = Math.PI * (3 - Math.sqrt(5));

export class NetworkLayout {
  private bodies = new Map<string, Body>();
  private visible: string[] = [];
  private lines: LayoutLine[] = [];
  private alpha = 1;
  /** Set by `restore`: the next `update` only learns what is shown and moves nothing it already knows. */
  private restored = false;
  spacing: LayoutSpacing = DEFAULT_SPACING;

  /**
   * The Entries and lines shown now; `radius` is half the width of an Entry's box. An Entry
   * seen for the first time is placed next to the one `anchorOf` names for it (the one that
   * was unfolded). Hidden Entries keep their place and come back there.
   */
  update(entries: ReadonlyArray<{ id: string; radius: number }>, lines: readonly LayoutLine[], anchorOf: (id: string) => string | undefined): void {
    let added = 0;
    let resized = false;
    const placed = new Map<string, number>();
    for (const { id, radius } of entries) {
      const known = this.bodies.get(id);
      if (known) {
        resized ||= known.radius !== radius;
        known.radius = radius;
        continue;
      }
      const anchorId = anchorOf(id);
      const anchor = anchorId !== undefined && anchorId !== id ? this.bodies.get(anchorId) : undefined;
      const n = placed.get(anchorId ?? '') ?? 0;
      placed.set(anchorId ?? '', n + 1);
      const angle = n * SPREAD;
      // The very first Entry is the start Entry: it goes into the middle.
      const distance = !anchor && this.bodies.size === 0 ? 0 : this.spacing.lineLength;
      const centre = anchor ?? { x: 0, y: 0 };
      this.bodies.set(id, { x: centre.x + Math.cos(angle) * distance, y: centre.y + Math.sin(angle) * distance, vx: 0, vy: 0, radius, fixed: false });
      added++;
    }
    const visible = entries.map((e) => e.id);
    const shown = new Set(visible);
    const shownLines = lines.filter(([a, b]) => shown.has(a) && shown.has(b));
    const first = this.restored;
    this.restored = false;
    const changed = added > 0 || (!first && (!sameList(visible, this.visible) || !sameList(shownLines.map(String), this.lines.map(String))));
    this.visible = visible;
    this.lines = shownLines;
    if (first && !changed) return;
    // A put-back arrangement only makes room for newcomers instead of being shaken up.
    if (changed) this.alpha = Math.max(this.alpha, added > 0 && !first ? 0.8 : 0.3);
    // Only the boxes grew or shrank (measured after drawing): move apart what now overlaps,
    // without stirring an arrangement that is at rest.
    else if (resized) this.separate(this.visible.map((id) => this.bodies.get(id)!));
  }

  /** Every known Entry's place, also of those hidden right now, to keep it for later. */
  snapshot(): Record<string, NetworkPosition> {
    const result: Record<string, NetworkPosition> = {};
    for (const [id, b] of this.bodies) result[id] = { x: b.x, y: b.y, fixed: b.fixed };
    return result;
  }

  /** Puts a kept arrangement back. It counts as at rest; only new Entries or lines set it moving. */
  restore(positions: Readonly<Record<string, NetworkPosition>>): void {
    this.bodies.clear();
    for (const [id, p] of Object.entries(positions)) this.bodies.set(id, { x: p.x, y: p.y, vx: 0, vy: 0, radius: 0, fixed: p.fixed });
    this.alpha = this.bodies.size > 0 ? 0 : 1;
    this.restored = this.bodies.size > 0;
  }

  /** Forgets every place, also of dragged Entries: the next `update` arranges from scratch. */
  reset(): void {
    this.bodies.clear();
    this.visible = [];
    this.lines = [];
    this.alpha = 1;
    this.restored = false;
  }

  position(id: string): LayoutPoint | undefined {
    const b = this.bodies.get(id);
    return b && { x: b.x, y: b.y };
  }

  get settled(): boolean {
    return this.alpha < ALPHA_MIN;
  }

  /** Moves an Entry with the mouse. It stays there after the drop. */
  drag(id: string, x: number, y: number): void {
    const b = this.bodies.get(id);
    if (!b) return;
    Object.assign(b, { x, y, vx: 0, vy: 0, fixed: true });
    this.alpha = Math.max(this.alpha, 0.3);
  }

  drop(id: string): void {
    const b = this.bodies.get(id);
    if (b) Object.assign(b, { vx: 0, vy: 0 });
  }

  /** One step of the simulation. Returns false once the arrangement is at rest. */
  tick(): boolean {
    if (this.settled) return false;
    const bodies = this.visible.map((id) => this.bodies.get(id)!);
    const a = this.alpha;

    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const p = bodies[i]!;
        const q = bodies[j]!;
        const [dx, dy, d] = between(p, q, i, j);
        const f = (REPULSION * a) / (d * d);
        push(p, -dx / d * f, -dy / d * f);
        push(q, dx / d * f, dy / d * f);
      }
    }
    for (const [s, t] of this.lines) {
      const p = this.bodies.get(s)!;
      const q = this.bodies.get(t)!;
      const [dx, dy, d] = between(p, q, 0, 1);
      const f = (d - this.spacing.lineLength) * SPRING * a;
      push(p, dx / d * f, dy / d * f);
      push(q, -dx / d * f, -dy / d * f);
    }
    for (const b of bodies) {
      push(b, -b.x * GRAVITY * a, -b.y * GRAVITY * a);
      if (b.fixed) continue;
      b.vx *= FRICTION;
      b.vy *= FRICTION;
      b.x += b.vx;
      b.y += b.vy;
    }
    this.separate(bodies);
    this.alpha *= COOLING;
    return !this.settled;
  }

  /** Runs the simulation until it rests or `maxTicks` steps are done. True when at rest. */
  settle(maxTicks: number): boolean {
    for (let i = 0; i < maxTicks && this.tick(); i++);
    return this.settled;
  }

  /** Pushes overlapping Entry boxes apart directly, a few rounds, so no two ever cover each other. */
  private separate(bodies: Body[]): void {
    for (let round = 0; round < 4; round++) {
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const p = bodies[i]!;
          const q = bodies[j]!;
          const [dx, dy, d] = between(p, q, i, j);
          const overlap = p.radius + q.radius + this.spacing.gap - d;
          if (overlap <= 0) continue;
          const share = p.fixed ? (q.fixed ? 0 : 1) : q.fixed ? 0 : 0.5;
          if (!p.fixed) { p.x -= dx / d * overlap * (1 - share); p.y -= dy / d * overlap * (1 - share); }
          if (!q.fixed) { q.x += dx / d * overlap * share; q.y += dy / d * overlap * share; }
        }
      }
    }
  }
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

function push(b: Body, fx: number, fy: number): void {
  if (b.fixed) return;
  b.vx += fx;
  b.vy += fy;
}

/** Direction and distance from p to q. Two Entries on the same spot are told apart by their order. */
function between(p: LayoutPoint, q: LayoutPoint, i: number, j: number): [number, number, number] {
  let dx = q.x - p.x;
  let dy = q.y - p.y;
  if (dx === 0 && dy === 0) {
    const angle = (i + j + 1) * SPREAD;
    dx = Math.cos(angle) * 0.01;
    dy = Math.sin(angle) * 0.01;
  }
  return [dx, dy, Math.max(Math.hypot(dx, dy), 1)];
}
