import { annotationIsComplete, isValidEdge, maxEdgePoints, minEdgePoints } from './perimeter';

// DOMAIN - drawing a wall on a camera picture (the same rules as the web and iOS apps). Each edge is a line through
// 2 to 100 points that follows the wall: first the TOP edge, then the BOTTOM edge. A drawing is never changed:
// every action returns a new one.
//   drawing { top: point[], bottom: point[], current: 'top' | 'bottom' }

export const emptyDrawing = () => ({ top: [], bottom: [], current: 'top' });
// A saved outline, to change it again.
export const drawingFrom = (a) => ({ top: [...a.top], bottom: [...a.bottom], current: 'bottom' });

export const canFinishTop = (d) => d.current === 'top' && isValidEdge(d.top);
export const drawingIsReady = (d) => d.current === 'bottom' && isValidEdge(d.top) && isValidEdge(d.bottom);

export function drawingHint(d) {
  if (d.current === 'top') {
    return d.top.length < minEdgePoints
      ? 'Tap along the TOP edge of the wall (at least 2 points)'
      : 'Add more points where the edge bends, or press "Top Edge Done"';
  }
  return d.bottom.length < minEdgePoints ? 'Now tap along the BOTTOM edge (at least 2 points)' : 'Add more points, or drag a point to adjust it';
}

export function tapPoint(d, point) {
  const points = d[d.current];
  return points.length >= maxEdgePoints ? d : { ...d, [d.current]: [...points, point] };
}

export function movePoint(d, edge, index, point) {
  if (index < 0 || index >= d[edge].length) return d;
  return { ...d, [edge]: d[edge].map((p, i) => (i === index ? point : p)) };
}

export const finishTop = (d) => (canFinishTop(d) ? { ...d, current: 'bottom' } : d);

// Takes back the last point; with no bottom point left it goes back to the top edge.
export function undoPoint(d) {
  if (d.current === 'bottom' && d.bottom.length === 0) return { ...d, current: 'top' };
  return d[d.current].length === 0 ? d : { ...d, [d.current]: d[d.current].slice(0, -1) };
}

// The outline to save, or null when it is not finished. A plain 2-point edge is stored left to right, whichever end
// was tapped first; a longer edge keeps the tapping order, so it can follow corners and steps.
export function annotationOf(d, frameWidth, frameHeight) {
  if (!drawingIsReady(d)) return null;
  const rounded = (v) => Math.round(v * 100000) / 100000;
  const stored = (edge) =>
    (edge.length === 2 ? [...edge].sort((a, b) => a.x - b.x) : edge).map((p) => ({ x: rounded(p.x), y: rounded(p.y) }));
  const annotation = { top: stored(d.top), bottom: stored(d.bottom), frameWidth, frameHeight };
  return annotationIsComplete(annotation) ? annotation : null;
}

// The area between the two edges, for drawing: along the top, then back along the bottom. The bottom edge may have been
// tapped in either direction, so it is walked starting from the end nearest to where the top edge finishes.
export function wallOutline(top, bottom) {
  if (top.length < 2 || bottom.length < 2) return [];
  const from = top[top.length - 1];
  const distance = (p) => Math.hypot(p.x - from.x, p.y - from.y);
  const startsNear = distance(bottom[0]) <= distance(bottom[bottom.length - 1]);
  return [...top, ...(startsNear ? bottom : [...bottom].reverse())];
}
