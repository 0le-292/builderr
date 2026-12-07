import type { StructureData, StructureEntry, StructureLine } from '../../../shared/api';

type Point = { x: number; y: number };
type Measures = ReturnType<typeof structureMeasures>;
type Card = Point & { level: number };

export function structureMeasures(style: Pick<CSSStyleDeclaration, 'getPropertyValue'>) {
  const size = (name: string) => parseFloat(style.getPropertyValue(name));
  return {
    width: size('--width-structure-card'),
    height: size('--height-structure-card'),
    columnGap: size('--space-6') * 2 + size('--space-3'),
    rowGap: size('--space-6') + size('--space-8'),
    clearance: size('--space-6') + size('--network-dot-width') / 2,
    margin: size('--space-8'),
    dragThreshold: size('--space-1'),
  };
}

export function layoutStructure({ entryId, entries, lines }: StructureData, size: Measures) {
  const rows = new Map<number, StructureEntry[]>();
  const related = new Map<string, Set<string>>();
  for (const entry of entries) {
    const row = rows.get(entry.level) ?? [];
    row.push(entry);
    rows.set(entry.level, row);
    related.set(entry.id, new Set());
  }
  for (const line of lines) {
    related.get(line.sourceId)!.add(line.targetId);
    related.get(line.targetId)!.add(line.sourceId);
  }
  const levels = [...rows.keys()].sort((a, b) => a - b);
  const firstLevel = levels[0]!;
  const cards = new Map<string, Card>();
  for (const level of [...levels].sort((a, b) => Math.abs(a) - Math.abs(b))) {
    const desired = rows.get(level)!.map((entry) => {
      const known = [...related.get(entry.id)!].flatMap((id) => cards.get(id)?.x ?? []);
      return { id: entry.id, x: known.length ? known.reduce((sum, x) => sum + x, 0) / known.length : 0 };
    }).sort((a, b) => a.x - b.x);
    const y = size.margin + (level - firstLevel) * (size.height + size.rowGap);
    for (const { id, x } of pack(desired, size.width + size.columnGap)) cards.set(id, { level, x, y });
  }

  const min = Math.min(...[...cards.values()].map(({ x }) => x)) - size.width / 2;
  const max = Math.max(...[...cards.values()].map(({ x }) => x)) + size.width / 2;
  const routes = routeLines(lines, cards, size, min, max);
  const left = Math.min(min, ...routes.map(({ lane }) => lane)) - size.margin;
  const right = Math.max(max, ...routes.map(({ lane }) => lane)) + size.margin;
  for (const card of cards.values()) card.x -= left;
  const strokes = routes.map(({ line, points, label }) => ({
    ...line,
    points: points.map(({ x, y }) => `${x - left},${y}`).join(' '),
    label: { x: label.x - left, y: label.y },
  }));
  return {
    cards,
    strokes,
    center: cards.get(entryId)!,
    width: right - left,
    height: size.margin * 2 + (levels.at(-1)! - firstLevel) * (size.height + size.rowGap) + size.height,
  };
}

// Preserve the order in a row and group overlapping positions. Each group stays centered
// on its preferred positions, so a child with room can sit directly below its parent.
function pack(row: { id: string; x: number }[], spacing: number) {
  const groups: { start: number; end: number; sum: number; mean: number }[] = [];
  for (const [index, { x }] of row.entries()) {
    const group = { start: index, end: index + 1, sum: x - index * spacing, mean: x - index * spacing };
    while (groups.length && groups.at(-1)!.mean > group.mean) {
      const previous = groups.pop()!;
      group.start = previous.start;
      group.sum += previous.sum;
      group.mean = group.sum / (group.end - group.start);
    }
    groups.push(group);
  }
  return groups.flatMap(({ start, end, mean }) =>
    row.slice(start, end).map(({ id }, index) => ({ id, x: mean + (start + index) * spacing })));
}

function routeLines(lines: StructureLine[], cards: ReadonlyMap<string, Card>, size: Measures, min: number, max: number) {
  const pairs = lines.map((line) => {
    const parent = cards.get(line.targetId)!;
    const child = cards.get(line.sourceId)!;
    return parent.y <= child.y ? { line, upper: parent, lower: child } : { line, upper: child, lower: parent };
  });
  const ports = new Map<Card, { line: StructureLine; other: Card; top: boolean }[]>();
  const connect = (card: Card, other: Card, top: boolean, line: StructureLine) => {
    const list = ports.get(card) ?? [];
    list.push({ line, other, top });
    ports.set(card, list);
  };
  for (const { line, upper, lower } of pairs) {
    connect(upper, lower, false, line);
    connect(lower, upper, lower.y !== upper.y, line);
  }
  const portX = new Map<Card, Map<string, number>>();
  for (const [card, list] of ports) {
    const positions = new Map<string, number>();
    for (const top of [true, false]) {
      const ordered = list.filter((port) => port.top === top).sort((a, b) => a.other.x - b.other.x);
      for (const [index, { line }] of ordered.entries()) {
        positions.set(line.id, card.x + (index - (ordered.length - 1) / 2) * size.width / (ordered.length + 1));
      }
    }
    portX.set(card, positions);
  }

  return pairs.map(({ line, upper, lower }) => {
    const start = { x: portX.get(upper)!.get(line.id)!, y: upper.y + size.height };
    const sameRow = upper.y === lower.y;
    const end = { x: portX.get(lower)!.get(line.id)!, y: lower.y + (sameRow ? size.height : 0) };
    const rail = start.y + size.rowGap / 2;
    const lastRail = sameRow ? rail : end.y - size.rowGap / 2;
    let lane = end.x;
    const between = [...cards.values()].filter((card) => card.y > upper.y && card.y < lower.y);
    if (between.length) lane = freeLane(end.x, between, size, min, max);
    const points = [start, { x: start.x, y: rail }, { x: lane, y: rail },
      { x: lane, y: lastRail }, { x: end.x, y: lastRail }, end];

    // A vassal on the next row can leave from the side when that path clears the whole upper row.
    const side = upper.x + Math.sign(end.x - upper.x) * size.width / 2;
    const direction = Math.sign(end.x - upper.x);
    const half = size.width / 2 + size.clearance;
    const unobstructed = [...cards.values()].every((card) => card === upper || card.y !== upper.y
      || card.x + half < Math.min(side, end.x) || card.x - half > Math.max(side, end.x));
    if (line.kind === 'vassal-of' && !sameRow && !between.length && unobstructed
      && (end.x - side) * direction >= size.clearance) {
      const y = upper.y + size.height / 2;
      points.splice(0, points.length, { x: side, y }, { x: end.x, y }, end);
    }
    const label = sameRow ? { x: (start.x + end.x) / 2, y: rail } : { x: end.x, y: lastRail };
    return { line, points, label, lane };
  });
}

// Intervening rows block vertical routes. Find the nearest corridor that clears
// every box, with the outside edges available even when all inside lanes are blocked.
function freeLane(wanted: number, cards: Card[], size: Measures, min: number, max: number) {
  const half = size.width / 2 + size.clearance;
  const blocked = cards.map(({ x }) => ({ left: x - half, right: x + half }));
  const candidates = [wanted, min - size.clearance, max + size.clearance, ...blocked.flatMap(({ left, right }) => [left, right])];
  return candidates.filter((x) => blocked.every(({ left, right }) => x <= left || x >= right))
    .reduce((a, b) => Math.abs(a - wanted) <= Math.abs(b - wanted) ? a : b);
}
