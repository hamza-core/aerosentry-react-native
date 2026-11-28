// What PictureCanvas draws for a saved wall: the watched area (dashed) and the outline of each cell with its name.
export function cellOverlay(wall) {
  const a = wall.annotation;
  const marked = wall.cells.filter((c) => c.corners.length === 4);
  return {
    paths: [
      ...(a ? [{ points: [a.top[0], a.top[1], a.bottom[1], a.bottom[0]], closed: true, fill: true, dashed: true, color: '#4C8DF6' }] : []),
      // corners are kept as TL, BL, TR, BR; the outline goes TL -> TR -> BR -> BL
      ...marked.map((c) => ({ points: [c.corners[0], c.corners[2], c.corners[3], c.corners[1]], closed: true, color: '#FFFFFF', width: 2 })),
    ],
    labels: marked.map((c) => ({
      text: c.label,
      point: { x: c.corners.reduce((s, p) => s + p.x, 0) / 4, y: c.corners.reduce((s, p) => s + p.y, 0) / 4 },
    })),
  };
}
