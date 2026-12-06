// Drawing geometry in CSS pixels and SVG units. The lane from the Republic to
// the Joint Border Authority needs room on both sides of the line.
const diagram = {
  width: 764, cardWidth: 204, cardHeight: 112, rowStep: 168, firstRow: 30,
  columns: [110, 372, 634], rootJointPort: 52, jointVarnPort: 48
};
const jointLaneX = (diagram.columns[1] + diagram.columns[2]) / 2;

const tiers = [
  [{ id: 'andara', name: 'Andara Prime', type: 'state', dates: '49970 GZ – today', lead: 'Sera Venn', column: 1 }],
  [{ id: 'republic', name: 'Kethran Republic', type: 'state', dates: '50179 GZ – today', lead: 'Mara Venn', column: 1 }],
  [
    { id: 'commonwealth', name: 'Ashfall Commonwealth', type: 'state', dates: '50185 GZ – today', lead: 'Neri Asko', column: 0 },
    { id: 'navy', name: 'Kethran Navy', type: 'organization', categories: 'Military', dates: '50155 GZ – today', lead: 'Alys Venn', more: 2, column: 1 },
    { id: 'varn', name: 'Varn Protectorate', type: 'state', dates: '50078 GZ – today', lead: 'Oren Tal', column: 2 }
  ],
  [
    { id: 'harbor', name: 'Harbor Commission', type: 'organization', categories: 'Government', dates: '50187 – 50203 GZ', ended: true, column: 0 },
    { id: 'joint', name: 'Joint Border Authority', type: 'organization', categories: 'Government, Producer', dates: '50190 GZ – today', lead: 'Tesh Varo', x: jointLaneX }
  ]
];

const structureEntries = Object.fromEntries(tiers.flat().map(entry => [entry.id, entry]));
const typeLabel = type => type === 'state' ? 'State' : 'Organization';

function layoutStructure(rows) {
  const entries = rows.flatMap((row, depth) => row.map(entry => ({
    ...entry, x: entry.x ?? diagram.columns[entry.column], y: diagram.firstRow + depth * diagram.rowStep
  })));
  const byId = Object.fromEntries(entries.map(entry => [entry.id, entry]));
  const height = diagram.firstRow + (rows.length - 1) * diagram.rowStep + diagram.cardHeight + diagram.firstRow;
  return { entries, byId, height };
}

function StructureHeader({ center, above, hidden, toggleUncertain }) {
  return h(ViewHeader, {
    title: 'Structure of ' + center.name, type: center.type,
    controls: [
      { label: 'Above', value: above, less: 'Show one less level above', more: 'Show one more level above' },
      { label: 'Below', value: 2, less: 'Show one less level below', more: 'Show one more level below' }
    ],
    hidden, toggleUncertain
  });
}

function StructureCard({ entry, centered, selected, hovered, onHover }) {
  const { id, name, type, dates, categories, lead, more, ended, x, y } = entry;
  return h('article', {
    className: ['m4-card', centered && 'is-current', selected && 'is-selected', ended && 'is-ended', hovered && 'is-hovered'].filter(Boolean).join(' '),
    'aria-current': centered || undefined, style: { left: x, top: y },
    onPointerEnter: () => onHover(id),
    onPointerLeave: () => onHover(null)
  },
    h(W.TypeTag, { type, label: typeLabel(type) }),
    h('span', { className: 'structure-card-name text-ui-strong' }, name),
    h('span', { className: 'm4-date wb-date text-caption' }, dates),
    categories && h('span', { className: 'text-caption m4-muted' }, categories),
    lead && h('span', { className: 'structure-lead text-label' },
      h(W.TypeTag, { type: 'character', label: 'Character', variant: 'icon' }), lead,
      more && h('span', { className: 'structure-lead-count wb-number text-caption', title: 'Two more leaders' }, '+' + more)));
}

function structureLines(byId) {
  const { andara, republic, commonwealth, navy, varn, harbor, joint } = byId;
  const { cardWidth, cardHeight, rootJointPort, jointVarnPort } = diagram;
  const bottom = entry => entry.y + cardHeight;
  const middleY = entry => entry.y + cardHeight / 2;
  const jointDeparture = republic.x + rootJointPort;
  const jointArrival = joint.x + jointVarnPort;
  const branchY = (bottom(republic) + navy.y) / 2;
  const jointTurnY = (bottom(varn) + joint.y) / 2;

  const lines = [
    { entries: ['republic', 'navy'], d: `M${republic.x} ${bottom(republic)} V${navy.y}` },
    { entries: ['republic', 'commonwealth'], d: `M${republic.x} ${bottom(republic)} V${branchY} H${commonwealth.x} V${commonwealth.y}` },
    { entries: ['republic', 'varn'], d: `M${republic.x + cardWidth / 2} ${middleY(republic)} H${varn.x} V${varn.y}` },
    { entries: ['commonwealth', 'harbor'], d: `M${commonwealth.x} ${bottom(commonwealth)} V${harbor.y}`, tone: 'is-ended' },
    { entries: ['republic', 'joint'], d: `M${jointDeparture} ${bottom(republic)} V${branchY} H${jointLaneX} V${joint.y}` },
    { entries: ['varn', 'joint'], d: `M${varn.x} ${bottom(varn)} V${jointTurnY} H${jointArrival} V${joint.y}` }
  ];
  if (andara) {
    lines.unshift({ entries: ['andara', 'republic'], d: `M${andara.x} ${bottom(andara)} V${republic.y}` });
  }
  return lines;
}

function StructureCanvas({ layout, lines, center, selected, previewHover, children }) {
  const [pointerEntry, setPointerEntry] = React.useState(null);
  const hovered = pointerEntry ?? previewHover;
  const { width, cardWidth, cardHeight } = diagram;
  const { entries, height } = layout;

  return h('div', { className: 'm4-drawing-scroll wb-scroll' },
    h('div', {
      className: 'm4-drawing',
      style: { width, height, '--diagram-card-width': cardWidth + 'px', '--diagram-card-height': cardHeight + 'px' }
    },
      h(DiagramLines, { width, height, lines, hovered }),
      entries.map(entry => h(StructureCard, {
        key: entry.id, entry, centered: center === entry.id, selected: selected === entry.id,
        hovered: hovered === entry.id, onHover: setPointerEntry
      })),
      children));
}

function StructureDrawing({ above, previewHover }) {
  const layout = layoutStructure(above === 0 ? tiers.slice(1) : tiers);
  const { republic, varn } = layout.byId;
  const varnLabelY = (republic.y + diagram.cardHeight + varn.y) / 2;

  return h(StructureCanvas, {
    layout, lines: structureLines(layout.byId), center: republic.id, selected: 'navy', previewHover
  }, h('span', { className: 'm4-line-label text-caption', style: { left: varn.x, top: varnLabelY } }, 'Vassal'));
}
