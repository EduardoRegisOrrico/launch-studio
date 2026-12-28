import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Point = [number, number];

/** Leaves out every point that is less than `tolerance` away from the straight piece between the points that stay. */
const simplify = (points: Point[], tolerance: number): Point[] => {
  const keep = new Uint8Array(points.length);
  const far = (points[0] as Point).slice() as Point;
  let half = 0;
  points.forEach(([x, y], i) => {
    const [hx, hy] = points[half] as Point;
    if (Math.hypot(x - far[0], y - far[1]) > Math.hypot(hx - far[0], hy - far[1])) half = i;
  });
  const stack: Point[] = [[0, half], [half, points.length]];
  keep[0] = keep[half] = 1;
  while (stack.length) {
    const [a, b] = stack.pop() as Point;
    const [ax, ay] = points[a] as Point;
    const [bx, by] = points[b % points.length] as Point;
    const length = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
    let [worst, at] = [tolerance, -1];
    for (let i = a + 1; i < b; i++) {
      const [x, y] = points[i] as Point;
      const k = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length));
      const off = Math.hypot(x - ax - k * (bx - ax), y - ay - k * (by - ay));
      if (off > worst) [worst, at] = [off, i];
    }
    if (at < 0) continue;
    keep[at] = 1;
    stack.push([a, at], [at, b]);
  }
  return points.filter((_, i) => keep[i]);
};

/**
 * Pixels cut every corner off, by a pixel or two. Where only very short pieces lie between two long ones, the long ones
 * are drawn on until they meet, if that is close by. Without this, a bevel turns the cut corner inside out. The steps
 * of a curve look like this too, but there the pieces around them are not long.
 */
const sharpen = (points: Point[], short = 3, longest = 5, side = 7): Point[] => {
  const count = points.length;
  const at = (i: number) => points[((i % count) + count) % count] as Point;
  const length = (i: number) => Math.hypot(at(i + 1)[0] - at(i)[0], at(i + 1)[1] - at(i)[1]);
  const start = points.findIndex((_, i) => length(i - 1) >= short);
  if (start < 0) return points;
  const out: Point[] = [];
  for (let i = start; i < start + count; ) {
    let end = i;
    let gone = 0;
    while (end < start + count && length(end) < short) gone += length(end++);
    const [a, b, c, d] = [at(i - 1), at(i), at(end), at(end + 1)];
    const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]];
    const cross = ux * vy - uy * vx;
    const turn = Math.abs(Math.atan2(cross, ux * vx + uy * vy));
    if (end > i && gone < longest && turn > 0.5 && Math.hypot(ux, uy) > side && Math.hypot(vx, vy) > side) {
      const k = ((c[0] - b[0]) * vy - (c[1] - b[1]) * vx) / cross;
      const corner: Point = [b[0] + ux * k, b[1] + uy * k];
      if (Math.hypot(corner[0] - b[0], corner[1] - b[1]) < 4 * gone) {
        out.push(corner);
        i = end + 1;
        continue;
      }
    }
    out.push(b);
    i++;
  }
  return out;
};

const area = (loop: Point[]) => loop.reduce((sum, [x, y], i) => {
  const [nx, ny] = loop[(i + 1) % loop.length] as Point;
  return sum + (x * ny - nx * y) / 2;
}, 0);
const contains = (loop: Point[], [x, y]: Point) => {
  let inside = false;
  loop.forEach(([ax, ay], i) => {
    const [bx, by] = loop[(i + 1) % loop.length] as Point;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  });
  return inside;
};

/**
 * The outline of whatever `draw` puts on an empty canvas, as shapes to extrude. How far a pixel at the edge is covered
 * says where in that pixel the edge is, so the outline is much finer than the pixels. This is how a letter of any font
 * the browser can show, or a logo that is only a picture, becomes a solid thing without a font file or a drawing of it.
 * Shapes are in pixels, with y up and the bottom left corner at 0, 0.
 */
export const trace = (width: number, height: number, draw: (c: CanvasRenderingContext2D) => void, tolerance = 0.08): THREE.Shape[] => {
  const canvas = document.createElement("canvas");
  // One empty pixel all around, so that every outline closes
  const [w, h] = [Math.ceil(width) + 2, Math.ceil(height) + 2];
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  c.save();
  c.beginPath();
  c.rect(1, 1, w - 2, h - 2);
  c.clip();
  c.translate(1, 1);
  draw(c);
  c.restore();
  const { data } = c.getImageData(0, 0, w, h);
  const cover = (x: number, y: number) => (data[(y * w + x) * 4 + 3] as number) / 255;

  // Marching squares: from edge to edge of each cell, with the filled side on the left
  const next = new Map<number, number>();
  const spot = (edge: number): Point => {
    const [x, y, down] = [(edge >> 1) % w, Math.floor((edge >> 1) / w), edge & 1];
    const a = cover(x, y);
    const b = down ? cover(x, y + 1) : cover(x + 1, y);
    const k = (0.5 - a) / (b - a);
    // The middle of a pixel is half a pixel in, and the canvas has one empty pixel around it.
    return [x + (down ? 0 : k) - 0.5, height - (y + (down ? k : 0) - 0.5)];
  };
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const [a, b, d, e] = [cover(x, y), cover(x + 1, y), cover(x + 1, y + 1), cover(x, y + 1)];
      const kind = Number(a >= 0.5) | (Number(b >= 0.5) << 1) | (Number(d >= 0.5) << 2) | (Number(e >= 0.5) << 3);
      if (kind === 0 || kind === 15) continue;
      const at = (y * w + x) << 1;
      const [top, right, bottom, left] = [at, ((y * w + x + 1) << 1) | 1, ((y + 1) * w + x) << 1, at | 1];
      const joined = a + b + d + e >= 2;
      const lines: Record<number, Point[]> = {
        1: [[top, left]], 2: [[right, top]], 3: [[right, left]], 4: [[bottom, right]], 6: [[bottom, top]], 7: [[bottom, left]],
        8: [[left, bottom]], 9: [[top, bottom]], 11: [[right, bottom]], 12: [[left, right]], 13: [[top, right]], 14: [[left, top]],
        5: joined ? [[top, right], [bottom, left]] : [[top, left], [bottom, right]],
        10: joined ? [[left, top], [right, bottom]] : [[right, top], [left, bottom]],
      };
      for (const [from, to] of lines[kind] as Point[]) next.set(from, to);
    }
  }
  const loops: Point[][] = [];
  while (next.size) {
    const first = next.keys().next().value as number;
    const loop: Point[] = [];
    for (let edge: number | undefined = first; edge !== undefined && next.has(edge); ) {
      loop.push(spot(edge));
      const to = next.get(edge) as number;
      next.delete(edge);
      edge = to;
    }
    if (loop.length > 8 && Math.abs(area(loop)) > 4) loops.push(sharpen(simplify(loop, tolerance)));
  }
  const way = Math.sign(area(loops.reduce((a, b) => (Math.abs(area(a)) > Math.abs(area(b)) ? a : b), loops[0] ?? [])));
  const solid = loops.filter((loop) => Math.sign(area(loop)) === way).sort((a, b) => Math.abs(area(a)) - Math.abs(area(b)));
  const shapes = solid.map((loop) => new THREE.Shape(loop.map(([x, y]) => new THREE.Vector2(x, y))));
  for (const hole of loops.filter((loop) => Math.sign(area(loop)) !== way)) {
    const owner = solid.findIndex((loop) => contains(loop, hole[0] as Point));
    if (owner >= 0) (shapes[owner] as THREE.Shape).holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
  }
  return shapes;
};

/** An extruded outline whose curved sides shine like one surface, not like a row of small flat ones. */
export const extrude = (shapes: THREE.Shape[], { depth, bevel, grow = 0 }: { depth: number; bevel: number; grow?: number }) => {
  const inner = Math.max(1e-4, depth - 2 * bevel);
  const geometry = new THREE.ExtrudeGeometry(shapes, { depth: inner, bevelThickness: bevel, bevelSize: bevel, bevelOffset: grow - bevel, bevelSegments: 5, curveSegments: 24 });
  geometry.translate(0, 0, -inner / 2);
  const { position, normal } = geometry.attributes as { position: THREE.BufferAttribute; normal: THREE.BufferAttribute };
  for (const { start, count, materialIndex } of geometry.groups) {
    if (materialIndex !== 1) continue;
    const side = new THREE.BufferGeometry();
    side.setAttribute("position", new THREE.BufferAttribute((position.array as Float32Array).slice(start * 3, (start + count) * 3), 3));
    (normal.array as Float32Array).set(toCreasedNormals(side, 0.6).getAttribute("normal").array as Float32Array, start * 3);
  }
  return geometry;
};
