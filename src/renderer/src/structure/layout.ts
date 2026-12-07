import type { StructureData, StructureEntry, StructureLine } from '../../../shared/api';

type Point = { x: number; y: number };
type Measures = ReturnType<typeof structureMeasures>;
type Card = Point & { level: number };
export type StructureLabelSize = { width: number; height: number };

export function structureMeasures(style: Pick<CSSStyleDeclaration, 'getPropertyValue'>) {
  const size = (name: string) => parseFloat(style.getPropertyValue(name));
  return {
    width: size('--width-structure-card'),
    height: size('--height-structure-card'),
    columnGap: size('--space-6') * 2 + size('--space-3'),
    rowGap: size('--space-6') + size('--space-8'),
    labelGap: size('--space-2'),
    labelInset: size('--space-1'),
    clearance: size('--space-6') + size('--network-dot-width') / 2,
    margin: size('--space-8'),
    dragThreshold: size('--space-1'),
  };
}

export function layoutStructure(
  { entryId, entries, lines }: StructureData, size: Measures, labelSizes: ReadonlyMap<string, StructureLabelSize>,
) {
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
  const { offsets, extraGap } = arrangeLabels(routes.filter((route) => route.sameRow), labelSizes, size.labelGap);
  const columns = labelColumns(routes, labelSizes, size.labelGap + size.labelInset);
  for (const card of cards.values()) {
    for (const [level, extra] of extraGap) if (level < card.level) card.y += extra;
  }
  const paths = routes.map((route) => drawLine(route, size, offsets, extraGap, columns));
  const left = Math.min(min, ...paths.map(({ points, label, line, labelBeside }) =>
    Math.min(...points.map(({ x }) => x), label.x - (labelBeside ? 0 : (labelSizes.get(line.id)?.width ?? 0) / 2)))) - size.margin;
  const right = Math.max(max, ...paths.map(({ points, label, line, labelBeside }) => {
    const width = labelSizes.get(line.id)?.width ?? 0;
    return Math.max(...points.map(({ x }) => x), label.x + (labelBeside ? size.labelInset + width : width / 2));
  })) + size.margin;
  for (const card of cards.values()) card.x -= left;
  const strokes = paths.map(({ line, points, label, labelBeside }) => ({
    ...line,
    points: points.map(({ x, y }) => `${x - left},${y}`).join(' '),
    label: { x: label.x - left, y: label.y },
    labelBeside,
  }));
  return {
    cards,
    strokes,
    center: cards.get(entryId)!,
    width: right - left,
    height: size.margin + Math.max(
      ...[...cards.values()].map(({ y }) => y + size.height),
      ...paths.map(({ label, line }) => label.y + (labelSizes.get(line.id)?.height ?? 0) / 2),
    ),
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
    const startX = portX.get(upper)!.get(line.id)!;
    const endX = portX.get(lower)!.get(line.id)!;
    const sameRow = upper.level === lower.level;
    const between = [...cards.values()].filter((card) => card.level > upper.level && card.level < lower.level);
    const lane = between.length ? freeLane(endX, between, size, min, max) : endX;

    // A vassal on the next row can leave from the side when that path clears the whole upper row.
    const direction = Math.sign(endX - upper.x);
    const side = upper.x + direction * size.width / 2;
    const half = size.width / 2 + size.clearance;
    const fromSide = line.kind === 'vassal-of' && !sameRow && !between.length && (endX - side) * direction >= size.clearance
      && [...cards.values()].every((card) => card === upper || card.level !== upper.level
        || card.x + half < Math.min(side, endX) || card.x - half > Math.max(side, endX));
    const labelX = sameRow ? (startX + endX) / 2 : endX;
    const gapAfter = sameRow ? upper.level : lower.level - 1;
    return { line, upper, lower, startX, endX, lane, sameRow, side: fromSide ? side : null, labelX, gapAfter };
  });
}

type Route = ReturnType<typeof routeLines>[number];

// Keep each caption on its own line. Pack captions that overlap horizontally
// onto separate rows, then make room for those rows between the cards.
function arrangeLabels(routes: Route[], sizes: ReadonlyMap<string, StructureLabelSize>, gap: number) {
  const labels = routes.flatMap(({ line, labelX, gapAfter }) => {
    const size = sizes.get(line.id);
    return size ? [{ id: line.id, gapAfter, left: labelX - size.width / 2, right: labelX + size.width / 2, height: size.height }] : [];
  }).sort((a, b) => a.left - b.left);

  const rowsByGap = new Map<number, { right: number; height: number; ids: string[] }[]>();
  for (const { id, gapAfter, left, right, height } of labels) {
    const rows = rowsByGap.get(gapAfter) ?? [];
    const row = rows.find((candidate) => candidate.right + gap <= left);
    if (row) {
      row.right = right;
      row.height = Math.max(row.height, height);
      row.ids.push(id);
    } else rows.push({ right, height, ids: [id] });
    rowsByGap.set(gapAfter, rows);
  }

  const offsets = new Map<string, number>();
  const extraGap = new Map<number, number>();
  for (const [level, rows] of rowsByGap) {
    let offset = 0;
    let previousHeight = 0;
    for (const { height, ids } of rows) {
      if (previousHeight) offset += (previousHeight + height) / 2 + gap;
      for (const id of ids) offsets.set(id, offset);
      previousHeight = height;
    }
    if (offset > 0) extraGap.set(level, offset);
  }
  return { offsets, extraGap };
}

// Reserve horizontal room for the text beside each vertical line. Crowded lines
// fan out between card rows and return to their original ports below the captions.
function labelColumns(routes: Route[], sizes: ReadonlyMap<string, StructureLabelSize>, gap: number) {
  const routesByGap = new Map<number, Route[]>();
  for (const route of routes) {
    if (route.sameRow) continue;
    const row = routesByGap.get(route.gapAfter) ?? [];
    row.push(route);
    routesByGap.set(route.gapAfter, row);
  }
  const columns = new Map<string, number>();
  for (const row of routesByGap.values()) {
    let used = 0;
    const starts = row.sort((a, b) => a.endX - b.endX).map(({ line, endX }) => {
      const start = { id: line.id, x: endX - used, used };
      used += (sizes.get(line.id)?.width ?? 0) + gap;
      return start;
    });
    for (const [index, column] of pack(starts, 0).entries()) columns.set(column.id, column.x + starts[index]!.used);
  }
  return columns;
}

function drawLine(
  route: Route, size: Measures, offsets: ReadonlyMap<string, number>,
  extraGap: ReadonlyMap<number, number>, columns: ReadonlyMap<string, number>,
) {
  const { line, upper, lower, startX, endX, lane, sameRow, side, labelX, gapAfter } = route;
  const offset = offsets.get(line.id) ?? 0;
  const start = { x: startX, y: upper.y + size.height };
  const end = { x: endX, y: lower.y + (sameRow ? size.height : 0) };
  const rail = start.y + size.rowGap / 2 + (sameRow ? offset : 0);
  const lastRail = sameRow ? rail : end.y - size.rowGap / 2 - (extraGap.get(gapAfter) ?? 0);
  const sideY = upper.y + size.height / 2;
  const points = side !== null
    ? [{ x: side, y: sideY }, { x: endX, y: sideY }, { x: endX, y: lastRail }]
    : [start, { x: startX, y: rail }, { x: lane, y: rail },
      { x: lane, y: lastRail }];
  const column = columns.get(line.id) ?? endX;
  const returnRail = end.y - size.labelInset;
  if (column !== endX) {
    points.push({ x: column, y: lastRail }, { x: column, y: returnRail }, { x: endX, y: returnRail });
  } else if (side === null) {
    points.push({ x: endX, y: lastRail });
  }
  points.push(end);
  const labelY = side !== null && column === endX ? lastRail : (lastRail + returnRail) / 2;
  const label = sameRow ? { x: labelX, y: lastRail }
    : { x: column, y: labelY };
  return { line, points, label, labelBeside: !sameRow };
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
