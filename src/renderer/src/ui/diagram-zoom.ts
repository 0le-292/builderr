export interface DiagramPoint {
  x: number;
  y: number;
}

export interface DiagramViewport extends DiagramPoint {
  scale: number;
}

export function zoomDiagramAt(view: DiagramViewport, pointer: DiagramPoint, delta: number): DiagramViewport {
  const scale = Math.min(2, Math.max(0.1, view.scale * Math.exp(-delta * 0.0015)));
  if (scale === view.scale) return view;
  const ratio = scale / view.scale;
  return {
    scale,
    x: pointer.x - (pointer.x - view.x) * ratio,
    y: pointer.y - (pointer.y - view.y) * ratio,
  };
}
