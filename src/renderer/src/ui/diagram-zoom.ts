export interface DiagramPoint {
  x: number;
  y: number;
}

/** The drawn size of a line's caption. */
export interface LabelSize {
  width: number;
  height: number;
}

export interface DiagramViewport extends DiagramPoint {
  scale: number;
}

export function zoomDiagramAt(view: DiagramViewport, pointer: DiagramPoint, delta: number, minimum = 0.1): DiagramViewport {
  const scale = Math.min(2, Math.max(minimum, view.scale * Math.exp(-delta * 0.0015)));
  if (scale === view.scale) return view;
  const ratio = scale / view.scale;
  return {
    scale,
    x: pointer.x - (pointer.x - view.x) * ratio,
    y: pointer.y - (pointer.y - view.y) * ratio,
  };
}
