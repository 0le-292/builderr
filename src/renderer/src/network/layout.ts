// Automatic arrangement of the Network (M2.4): a small force simulation. Lines pull their
// Entries together, all Entries push each other apart, and nodes never overlap. Nothing is
// stored: the arrangement starts new every time the Network opens. A node the author drags
// stays where it was dropped. Measures are in screen pixels at zoom 1.

export interface LayoutPoint {
  x: number;
  y: number;
}

interface SimNode extends LayoutPoint {
  vx: number;
  vy: number;
  radius: number;
  fixed: boolean;
}

/** Length a line settles at. */
const LINK_LENGTH = 170;
const SPRING = 0.06;
const REPULSION = 12000;
/** Pull towards the middle, so loose parts do not drift away. */
const GRAVITY = 0.004;
/** Free space kept between two nodes. */
const GAP = 8;
const FRICTION = 0.55;
const COOLING = 0.975;
/** Below this the arrangement counts as at rest. */
const ALPHA_MIN = 0.02;
/** New nodes are spread around their Entry by this angle (the golden angle), so they rarely land on each other. */
const SPREAD = Math.PI * (3 - Math.sqrt(5));

export class NetworkLayout {
  private nodes = new Map<string, SimNode>();
  private visible: string[] = [];
  private links: Array<[string, string]> = [];
  private alpha = 1;

  /**
   * The nodes and lines shown now. A node seen for the first time is placed next to the
   * Entry `anchorOf` names for it (the one that was unfolded). Hidden nodes keep their
   * place and come back there.
   */
  update(nodes: ReadonlyArray<{ id: string; radius: number }>, links: ReadonlyArray<[string, string]>, anchorOf: (id: string) => string | undefined): void {
    let added = 0;
    const placed = new Map<string, number>();
    for (const { id, radius } of nodes) {
      const known = this.nodes.get(id);
      if (known) {
        known.radius = radius;
        continue;
      }
      const anchorId = anchorOf(id);
      const anchor = anchorId !== undefined && anchorId !== id ? this.nodes.get(anchorId) : undefined;
      const n = placed.get(anchorId ?? '') ?? 0;
      placed.set(anchorId ?? '', n + 1);
      const angle = n * SPREAD;
      // The very first node is the start Entry: it goes into the middle.
      const distance = !anchor && this.nodes.size === 0 ? 0 : LINK_LENGTH;
      const centre = anchor ?? { x: 0, y: 0 };
      this.nodes.set(id, { x: centre.x + Math.cos(angle) * distance, y: centre.y + Math.sin(angle) * distance, vx: 0, vy: 0, radius, fixed: false });
      added++;
    }
    this.visible = nodes.map((n) => n.id);
    const shown = new Set(this.visible);
    this.links = links.filter(([a, b]) => shown.has(a) && shown.has(b));
    this.alpha = Math.max(this.alpha, added > 0 ? 0.8 : 0.3);
  }

  position(id: string): LayoutPoint | undefined {
    const n = this.nodes.get(id);
    return n && { x: n.x, y: n.y };
  }

  get settled(): boolean {
    return this.alpha < ALPHA_MIN;
  }

  /** Moves a node with the mouse. It stays there after the drop. */
  drag(id: string, x: number, y: number): void {
    const n = this.nodes.get(id);
    if (!n) return;
    Object.assign(n, { x, y, vx: 0, vy: 0, fixed: true });
    this.alpha = Math.max(this.alpha, 0.3);
  }

  drop(id: string): void {
    const n = this.nodes.get(id);
    if (n) Object.assign(n, { vx: 0, vy: 0 });
  }

  /** One step of the simulation. Returns false once the arrangement is at rest. */
  tick(): boolean {
    if (this.settled) return false;
    const nodes = this.visible.map((id) => this.nodes.get(id)!);
    const a = this.alpha;

    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const p = nodes[i]!;
        const q = nodes[j]!;
        const [dx, dy, d] = apart(p, q, i, j);
        const f = (REPULSION * a) / (d * d);
        push(p, -dx / d * f, -dy / d * f);
        push(q, dx / d * f, dy / d * f);
      }
    }
    for (const [s, t] of this.links) {
      const p = this.nodes.get(s)!;
      const q = this.nodes.get(t)!;
      const [dx, dy, d] = apart(p, q, 0, 1);
      const f = (d - LINK_LENGTH) * SPRING * a;
      push(p, dx / d * f, dy / d * f);
      push(q, -dx / d * f, -dy / d * f);
    }
    for (const n of nodes) {
      push(n, -n.x * GRAVITY * a, -n.y * GRAVITY * a);
      if (n.fixed) continue;
      n.vx *= FRICTION;
      n.vy *= FRICTION;
      n.x += n.vx;
      n.y += n.vy;
    }
    this.separate(nodes);
    this.alpha *= COOLING;
    return !this.settled;
  }

  /** Runs the simulation until it rests or `maxTicks` steps are done. True when at rest. */
  settle(maxTicks: number): boolean {
    for (let i = 0; i < maxTicks && this.tick(); i++);
    return this.settled;
  }

  /** Pushes overlapping nodes apart directly, a few rounds, so no two ever cover each other. */
  private separate(nodes: SimNode[]): void {
    for (let round = 0; round < 4; round++) {
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const p = nodes[i]!;
          const q = nodes[j]!;
          const [dx, dy, d] = apart(p, q, i, j);
          const overlap = p.radius + q.radius + GAP - d;
          if (overlap <= 0) continue;
          const share = p.fixed ? (q.fixed ? 0 : 1) : q.fixed ? 0 : 0.5;
          if (!p.fixed) { p.x -= dx / d * overlap * (1 - share); p.y -= dy / d * overlap * (1 - share); }
          if (!q.fixed) { q.x += dx / d * overlap * share; q.y += dy / d * overlap * share; }
        }
      }
    }
  }
}

function push(n: SimNode, fx: number, fy: number): void {
  if (n.fixed) return;
  n.vx += fx;
  n.vy += fy;
}

/** Direction and distance from p to q. Nodes on the same spot are told apart by their order. */
function apart(p: LayoutPoint, q: LayoutPoint, i: number, j: number): [number, number, number] {
  let dx = q.x - p.x;
  let dy = q.y - p.y;
  if (dx === 0 && dy === 0) {
    const angle = (i + j + 1) * SPREAD;
    dx = Math.cos(angle) * 0.01;
    dy = Math.sin(angle) * 0.01;
  }
  return [dx, dy, Math.max(Math.hypot(dx, dy), 1)];
}
