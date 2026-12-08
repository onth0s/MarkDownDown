/**
 * SVG rendering primitives shared across diagram and table renderers.
 *
 * Text measurement deliberately lives in `text-metrics.ts`; it used to be a flat
 * per-character constant here, which is what made node boxes wrong.
 */

export const SVG_NS = 'http://www.w3.org/2000/svg';
export const BASELINE_RATIO = 0.35;

/** Format the responsive scale-floor style attribute shared by diagram & table SVGs. */
export function scaleFloorStyle(w: number, minScale: number): string {
  return ` style="--svg-min-w:${Math.round(w * minScale)}px"`;
}

/** Compute segment lengths and total arc length for a polyline. */
export function polylineLengths(points: Point[]): { segs: number[]; total: number } {
  const segs: number[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    segs.push(d);
    total += d;
  }
  return { segs, total };
}

/** Round a number to 1 decimal place. */
export function round1(v: number): string {
  return String(Math.round(v * 10) / 10);
}

/** Format an SVG coordinate pair: "x y" (rounded to 1dp). */
export function coordPair(x: number, y: number): string {
  return `${round1(x)} ${round1(y)}`;
}

/** Format SVG x/y attributes: x="..." y="..." */
export function xyAttrs(x: number, y: number): string {
  return `x="${round1(x)}" y="${round1(y)}"`;
}

/** A point in SVG user space. */
export interface Point {
  x: number;
  y: number;
}

/** An axis-aligned bounding box in SVG user space. */
export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Union of two boxes; either may be omitted. */
export function unionBox(a: Box | undefined, b: Box): Box {
  if (!a) return { ...b };
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

/** Test if two boxes overlap within an optional tolerance. */
export function boxOverlaps(a: Box, b: Box, tolerance = 0): boolean {
  return (
    a.minX < b.maxX - tolerance &&
    a.maxX > b.minX + tolerance &&
    a.minY < b.maxY - tolerance &&
    a.maxY > b.minY + tolerance
  );
}

/** Inflate (expand) a box by a margin in all directions. */
export function inflateBox(b: Box, by: number): Box {
  return {
    minX: b.minX - by,
    minY: b.minY - by,
    maxX: b.maxX + by,
    maxY: b.maxY + by,
  };
}
