// Plan outline geometry: the building footprint is a simple polygon given by its vertices (m).

export interface Point { x: number; y: number }

export interface PlanProps {
  area: number; perimeter: number; cx: number; cy: number;
  /** Bounding box: overall dimensions along X and Y. */
  minX: number; minY: number; dx: number; dy: number;
}

const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
const onSegment = (p: Point, a: Point, b: Point) =>
  Math.min(a.x, b.x) <= p.x && p.x <= Math.max(a.x, b.x) && Math.min(a.y, b.y) <= p.y && p.y <= Math.max(a.y, b.y);

function segmentsTouch(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (d1 * d2 < 0 && d3 * d4 < 0) return true;
  return (d1 === 0 && onSegment(a, c, d)) || (d2 === 0 && onSegment(b, c, d))
    || (d3 === 0 && onSegment(c, a, b)) || (d4 === 0 && onSegment(d, a, b));
}

/** Area (shoelace), perimeter, centroid and bounding box; a message when the outline is not usable. */
export function planProps(pts: Point[]): PlanProps | string {
  const n = pts.length;
  if (n < 3) return 'The plan outline needs at least 3 vertices with both X and Y.';
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    if (a.x === b.x && a.y === b.y) return 'Two consecutive vertices are the same point (do not repeat the first vertex at the end).';
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsTouch(a, b, pts[j], pts[(j + 1) % n])) return 'The plan outline crosses itself - enter the vertices in order around the building.';
    }
  }
  let twice = 0;
  let cx = 0;
  let cy = 0;
  let perimeter = 0;
  const o = pts[0];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const k = cross(o, a, b);
    twice += k;
    cx += (a.x + b.x - 2 * o.x) * k;
    cy += (a.y + b.y - 2 * o.y) * k;
    perimeter += Math.hypot(b.x - a.x, b.y - a.y);
  }
  if (Math.abs(twice) < 1e-9) return 'The plan outline has no area.';
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return {
    area: Math.abs(twice) / 2, perimeter, cx: o.x + cx / (3 * twice), cy: o.y + cy / (3 * twice),
    minX, minY, dx: Math.max(...xs) - minX, dy: Math.max(...ys) - minY,
  };
}
