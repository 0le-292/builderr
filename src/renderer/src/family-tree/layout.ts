import { referenceValue } from '../../../shared/time-span';
import type { LabelSize } from '../ui/diagram-zoom';
import type { Certainty, FamilyTree, FamilyTreePair, FamilyTreeParent, FamilyTreeSibling } from '../../../shared/api';

type Point = { x: number; y: number };

export interface TreeDrawing {
  width: number;
  height: number;
  cards: Map<string, Point>;
  strokes: TreeStroke[];
}

export interface TreeStroke {
  id: string;
  members: string[];
  certainty: Certainty;
  points: Point[];
  label: Point;
  labelSide?: 'left' | 'right';
  relation?: FamilyTreePair | FamilyTreeParent | FamilyTreeSibling;
}

export function treeMeasures(style: { getPropertyValue(name: string): string }) {
  const space = (n: number) => Number.parseFloat(style.getPropertyValue(`--space-${n}`));
  return {
    cardWidth: space(16) * 2 + space(8) + space(1),
    cardHeight: space(16),
    rowGap: space(12) + space(8),
    cardGap: space(6) + space(1),
    pairGap: space(16) + space(10),
    clearance: space(6),
    insetX: space(1),
    insetY: space(12) + space(2),
    ringRadius: parseFloat(style.getPropertyValue('--size-icon')) / 2 + space(1),
    labelOffset: space(2),
    track: space(3),
  };
}
type Measures = ReturnType<typeof treeMeasures>;

const middle = (a: number, b: number) => (a + b) / 2;
const mean = (values: number[]) => values.reduce((sum, n) => sum + n, 0) / values.length;
const point = (x: number, y: number): Point => ({ x, y });
const pairKey = (a: string, b: string) => a < b ? `${a}/${b}` : `${b}/${a}`;

export function layoutTree(tree: FamilyTree, m: Measures, labelSizes: ReadonlyMap<string, LabelSize> = new Map()): TreeDrawing {
  const labelWidth = (id: string) => labelSizes.get(id)?.width ?? 0;
  const cards = new Map<string, Point>();
  const byRow = new Map<number, string[]>();
  const births = new Map<string, number>();
  const incoming = new Map<string, FamilyTreeParent[]>();
  const pairGaps = new Map<string, number>();
  for (const { id, sourceId, targetId } of tree.pairs) {
    const key = pairKey(sourceId, targetId);
    // The first Relation between adjacent partners owns the gap. Later ones route above the cards.
    const width = labelWidth(id);
    if (!pairGaps.has(key)) pairGaps.set(key, width > m.pairGap ? width + 2 * m.insetX : m.pairGap);
  }
  const siblings = tree.lines.filter((line) => line.kind === 'sibling-of');
  const sameRow = [...tree.pairs, ...siblings];
  for (const { id, generation, lifespan } of tree.entries) {
    if (lifespan?.start.kind === 'date') births.set(id, referenceValue(lifespan.start));
    if (!byRow.has(generation)) byRow.set(generation, []);
    byRow.get(generation)!.push(id);
  }
  for (const line of tree.lines) {
    if (line.kind !== 'parent-of') continue;
    if (!incoming.has(line.targetId)) incoming.set(line.targetId, []);
    incoming.get(line.targetId)!.push(line);
  }

  const rows = [...byRow].sort(([a], [b]) => a - b);
  const atRow = new Map<string, number>();
  const rowCards: string[][] = [];
  let rowBounds: { start: number; width: number } | undefined;
  for (const [generation, ids] of rows) {
    const input = new Set(ids);
    const blocks = new Map(ids.map((id) => [id, [id]]));
    const owner = new Map(ids.map((id) => [id, id]));
    // Join free ends to place as many partners (then siblings) next to each other as possible.
    for (const { sourceId: a, targetId: b } of sameRow) {
      if (!input.has(a) || !input.has(b)) continue;
      const ownerA = owner.get(a)!;
      const ownerB = owner.get(b)!;
      if (ownerA === ownerB) continue;
      const left = blocks.get(ownerA)!;
      const right = blocks.get(ownerB)!;
      if ((left[0] !== a && left.at(-1) !== a) || (right[0] !== b && right.at(-1) !== b)) continue;
      if (left.at(-1) !== a) left.reverse();
      if (right[0] !== b) right.reverse();
      left.push(...right);
      blocks.delete(ownerB);
      for (const id of right) owner.set(id, ownerA);
    }

    const names = new Map(ids.map((id, i) => [id, i]));
    const targets = (id: string) => {
      const lines = (incoming.get(id) ?? []).filter(({ sourceId }) => cards.has(sourceId));
      const confirmed = lines.filter(({ certainty }) => certainty === 'confirmed');
      const parents = new Set((confirmed.length ? confirmed : lines).map(({ sourceId }) => sourceId));
      return [...parents].map((parent) => cards.get(parent)!.x);
    };
    const ordered = [...blocks.values()].map((block) => {
      const first = block[0]!;
      const last = block.at(-1)!;
      const isPair = block.length === 2 && pairGaps.has(pairKey(first, last));
      const orientation = (id: string) => {
        const parentX = targets(id);
        return parentX.length ? mean(parentX) : Infinity;
      };
      const ancestryOrder = orientation(first) - orientation(last);
      const birthOrder = isPair ? (births.get(first) ?? Infinity) - (births.get(last) ?? Infinity) : 0;
      if ((ancestryOrder || birthOrder || names.get(first)! - names.get(last)!) > 0) block.reverse();
      const offset = block.map((id, i) => i === 0 ? 0 : m.cardWidth + (pairGaps.get(pairKey(id, block[i - 1]!)) ?? m.cardGap));
      for (let i = 1; i < offset.length; i++) offset[i] = offset[i]! + offset[i - 1]!;
      const preferred = block.flatMap((id, i) => targets(id).map((x) => x - offset[i]!));
      return { block, offset, ideal: preferred.length ? mean(preferred) : Infinity, name: Math.min(...block.map((id) => names.get(id)!)) };
    }).sort((a, b) => a.ideal - b.ideal
      || (Number.isFinite(a.ideal) ? a.block.length - b.block.length : 0)
      || a.name - b.name);

    const rowIndex = rowCards.length;
    const y = m.insetY + (generation - rows[0]![0]) * (m.cardHeight + m.rowGap);
    // When branches crowd each other, split the adjustment between both sides of the collision.
    const groups: Array<{ start: number; items: typeof ordered; width: number }> = [];
    for (const block of ordered) {
      const width = block.offset.at(-1)! + m.cardWidth + m.cardGap;
      let group = { start: Number.isFinite(block.ideal) ? block.ideal : (groups.at(-1)?.start ?? 0) + (groups.at(-1)?.width ?? 0), items: [block], width };
      while (groups.length && group.start < groups.at(-1)!.start + groups.at(-1)!.width) {
        const previous = groups.pop()!;
        const shift = group.start - previous.start - previous.width;
        group = { start: previous.start + shift * group.items.length / (previous.items.length + group.items.length), items: [...previous.items, ...group.items], width: previous.width + group.width };
      }
      groups.push(group);
    }
    // A row needs more drawing width only when its cards and required gaps need it.
    // Large offsets between branches alone should not push the outer cards out of view.
    let remainingWidth = groups.reduce((sum, group) => sum + group.width, 0);
    if (!rowBounds) rowBounds = { start: groups[0]!.start, width: remainingWidth };
    if (remainingWidth > rowBounds.width) {
      rowBounds.start -= (remainingWidth - rowBounds.width) / 2;
      rowBounds.width = remainingWidth;
    }
    const right = rowBounds.start + rowBounds.width;
    let left = rowBounds.start;
    for (const group of groups) {
      let x = Math.max(left, Math.min(group.start, right - remainingWidth));
      left = x + group.width;
      remainingWidth -= group.width;
      for (const { block, offset } of group.items) {
        block.forEach((id, i) => {
          cards.set(id, point(x + offset[i]!, y));
          atRow.set(id, rowIndex);
        });
        x += offset.at(-1)! + m.cardWidth + m.cardGap;
      }
    }
    rowCards.push(ordered.flatMap(({ block }) => block));
  }

  // Leave additional room for multiple marriages between the same people or for pairs
  // separated by another card. Each dated Relation keeps its own line and label.
  const above = new Map<number, number>();
  const below = new Map<number, number>();
  const usedGaps = new Set<string>();
  const nextTrack = (tracks: Map<number, number>, row: number) => {
    const index = tracks.get(row) ?? 0;
    tracks.set(row, index + 1);
    return m.clearance + index * (tracks === above ? m.clearance + m.track : m.clearance);
  };
  const pairRoutes = sameRow.map((relation) => {
    const { sourceId, targetId, kind } = relation;
    const row = atRow.get(sourceId)!;
    const sameGeneration = row === atRow.get(targetId);
    const peers = rowCards[row]!;
    const neighbors = sameGeneration && Math.abs(peers.indexOf(sourceId) - peers.indexOf(targetId)) === 1;
    const key = pairKey(sourceId, targetId);
    const direct = neighbors && kind !== 'sibling-of' && !usedGaps.has(key);
    if (direct) usedGaps.add(key);
    const track = sameGeneration && !direct ? nextTrack(kind === 'sibling-of' ? below : above, row) : 0;
    return { relation, sameGeneration, direct, key, track };
  });
  const reach = (tracks: Map<number, number>, row: number) => {
    const count = tracks.get(row) ?? 0;
    return count ? m.clearance + (count - 1) * (tracks === above ? m.clearance + m.track : m.clearance) : 0;
  };
  let extraY = Math.max(0, reach(above, 0) + m.clearance - m.insetY);
  rowCards.forEach((ids, row) => {
    if (row > 0) {
      const room = reach(below, row - 1) + reach(above, row) + m.clearance;
      extraY += Math.max(0, room - m.rowGap);
    }
    for (const id of ids) cards.get(id)!.y += extraY;
  });

  const positions = [...cards.values()];
  const leftEdge = Math.min(...positions.map(({ x }) => x)) - m.cardWidth / 2;
  const rightEdge = Math.max(...positions.map(({ x }) => x)) + m.cardWidth / 2;
  const strokes: TreeStroke[] = [];
  const anchors = new Map<string, Point>();
  let minX = leftEdge;
  let maxX = rightEdge;
  let outsideEdge = rightEdge;
  let minY = 0;
  let maxY = Math.max(...positions.map(({ y }) => y)) + m.cardHeight + m.insetY;
  const outside = (halfLabel = 0) => {
    const x = Math.max(outsideEdge + m.track, rightEdge + m.clearance) + halfLabel;
    outsideEdge = x + halfLabel;
    return x;
  };

  for (const { relation, sameGeneration, direct, key, track } of pairRoutes) {
    const { sourceId, targetId, id, certainty } = relation;
    const source = cards.get(sourceId)!;
    const target = cards.get(targetId)!;
    const midpoint = middle(source.x, target.x);
    const halfLabel = labelWidth(id) / 2;
    const labelSide = sameGeneration ? undefined : 'right';
    let points: Point[];
    let label: Point;
    if (direct) {
      const y = source.y + m.cardHeight / 2;
      const inset = Math.sign(target.x - source.x) * m.cardWidth / 2;
      points = [point(source.x + inset, y), point(target.x - inset, y)];
      label = point(midpoint, y);
      anchors.set(key, label);
    } else if (sameGeneration) {
      const sibling = relation.kind === 'sibling-of';
      const edge = source.y + (sibling ? m.cardHeight : 0);
      const y = edge + (sibling ? track : -track);
      points = [point(source.x, edge), point(source.x, y), point(target.x, y), point(target.x, edge)];
      label = point(midpoint, y);
      minY = Math.min(minY, y - m.clearance);
      maxY = Math.max(maxY, y + m.clearance);
    } else {
      const x = outside(halfLabel);
      const fromY = source.y - m.clearance;
      const toY = target.y - m.clearance;
      points = [point(source.x, source.y), point(source.x, fromY), point(x, fromY), point(x, toY), point(target.x, toY), point(target.x, target.y)];
      label = point(x, middle(fromY, toY));
    }
    const labelRight = labelSide
      ? label.x + (relation.kind === 'married-to' ? m.ringRadius : 0) + m.insetX + halfLabel * 2
      : label.x + halfLabel;
    minX = Math.min(minX, label.x - (labelSide ? 0 : halfLabel));
    maxX = Math.max(maxX, labelRight);
    outsideEdge = Math.max(outsideEdge, labelRight);
    strokes.push({ id, members: [sourceId, targetId], certainty, points, label, labelSide, relation });
  }

  // The actual parents can share a junction with their other children. Keep a rumored
  // third parent on its own line, and keep different Parentage labels separate.
  const branches = new Map<string, { anchor: Point; sourceIds: string[]; children: FamilyTreeParent[] }>();
  const addBranch = (relation: FamilyTreeParent, sourceIds: string[], anchor: Point) => {
    const branchId = `${sourceIds.join('/')}/${cards.get(relation.targetId)!.y}/${relation.certainty}`;
    const branch = branches.get(branchId);
    if (branch) branch.children.push(relation);
    else branches.set(branchId, { anchor, sourceIds, children: [relation] });
  };
  for (const relations of incoming.values()) {
    const byStyle = new Map<string, FamilyTreeParent[]>();
    for (const line of relations) {
      const style = `${line.certainty}/${line.parentage}`;
      const group = byStyle.get(style);
      if (group) group.push(line);
      else byStyle.set(style, [line]);
    }
    for (const sameStyle of byStyle.values()) {
      const [a, b] = sameStyle;
      const key = a && b ? pairKey(a.sourceId, b.sourceId) : '';
      const shared = sameStyle.length === 2 ? anchors.get(key) : undefined;
      if (shared && a && b) {
        addBranch(a, [a.sourceId, b.sourceId].sort(), shared);
      } else {
        for (const relation of sameStyle) {
          const source = cards.get(relation.sourceId)!;
          addBranch(relation, [relation.sourceId], point(source.x, source.y + m.cardHeight));
        }
      }
    }
  }

  const occupied = new Map<number, Array<{ left: number; right: number }>>();
  for (const { anchor, sourceIds, children } of branches.values()) {
    const first = children[0]!;
    const targetY = cards.get(first.targetId)!.y;
    const sourceY = cards.get(sourceIds[0]!)!.y + m.cardHeight;
    const acrossRows = atRow.get(first.targetId)! - atRow.get(sourceIds[0]!)! > 1;
    const trunk = acrossRows
      ? [anchor, point(anchor.x, sourceY + m.clearance), point(outside(), sourceY + m.clearance)]
      : [anchor];
    const branchX = trunk.at(-1)!.x;
    const ports = children.map((relation) => {
      const target = cards.get(relation.targetId)!;
      const port = incoming.get(relation.targetId)!.length > 1 && sourceIds.length === 1
        ? (anchor.x <= target.x ? -1 : 1) * m.clearance
        : 0;
      return target.x + port;
    });

    // Keep unrelated parent branches from sharing the same horizontal segment.
    const left = Math.min(branchX, ...ports);
    const right = Math.max(branchX, ...ports);
    const offsets = first.certainty === 'confirmed' ? [m.track, m.track * 2, 0] : [0, m.track * 2, m.track];
    const lanes = offsets.map((offset) => targetY - m.clearance - offset);
    const y = lanes.find((lane) => (occupied.get(lane) ?? []).every((segment) => right <= segment.left || left >= segment.right)) ?? lanes[0]!;
    if (!occupied.has(y)) occupied.set(y, []);
    occupied.get(y)!.push({ left, right });

    trunk.push(point(branchX, y));
    if (children.length > 1) {
      strokes.push({
        id: `${first.id}-trunk`, members: [...sourceIds, ...children.map((child) => child.targetId)],
        certainty: first.certainty, points: trunk, label: point(branchX, y),
      });
    }
    children.forEach((relation, i) => {
      const x = ports[i]!;
      const hasParentage = relation.parentage && relation.parentage !== 'biological';
      const labelBeside = hasParentage || Math.abs(x - branchX) < m.clearance * 2;
      const width = labelWidth(relation.id);
      const direction = Math.sign(x - branchX);
      const targetX = cards.get(relation.targetId)!.x;
      const blockedOnRight = [branchX, targetX].some((port) => port > x && port <= x + width + m.insetX);
      const labelSide = labelBeside ? (blockedOnRight ? 'left' : 'right') : undefined;
      // Above the horizontal branch, keep the caption clear of the parent's vertical line.
      const label = labelBeside ? point(x, middle(y, targetY))
        : point(branchX + direction * Math.max(Math.abs(x - branchX) / 2, width / 2 + m.insetX), y);
      if (width > 0) {
        const left = labelSide === 'left' ? width + m.insetX : labelSide === 'right' ? 0 : width / 2;
        const right = labelSide === 'right' ? width + m.insetX : labelSide === 'left' ? 0 : width / 2;
        minX = Math.min(minX, label.x - left);
        maxX = Math.max(maxX, label.x + right);
      }
      strokes.push({
        id: relation.id, members: [...sourceIds, relation.targetId], certainty: relation.certainty,
        points: [...(children.length === 1 ? trunk : [point(branchX, y)]), point(x, y), point(x, targetY)],
        relation, label, labelSide,
      });
    });
  }

  const dx = m.insetX - minX;
  const dy = -minY;
  for (const card of cards.values()) { card.x += dx; card.y += dy; }
  const translate = (p: Point) => point(p.x + dx, p.y + dy);
  return {
    width: Math.max(maxX, outsideEdge) + dx + m.insetX,
    height: maxY + dy,
    cards,
    strokes: strokes.map((line) => ({ ...line, points: line.points.map(translate), label: translate(line.label) })),
  };
}
