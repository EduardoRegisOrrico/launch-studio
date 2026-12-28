import { parsePath, reduceInstructions } from "@remotion/paths";

/** Outlines as SVG path data, and one outline that turns into another. No React in here: `Morph.tsx` draws it. */

type Point = [number, number];

/** Centre, width and height, in pixels */
export interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const round = (n: number) => Math.round(n * 100) / 100;

/** A rectangle with round corners. A radius of 999 makes a pill or a dot. */
export const boxPath = ({ x, y, w, h }: Place, radius = 0): string => {
  const r = Math.min(radius, w / 2, h / 2);
  // What a cubic curve needs to look like a quarter of a circle
  const c = r * 0.4477;
  const [l, t, right, b] = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
  return [
    `M${round(l + r)} ${round(t)}L${round(right - r)} ${round(t)}C${round(right - c)} ${round(t)} ${round(right)} ${round(t + c)} ${round(right)} ${round(t + r)}`,
    `L${round(right)} ${round(b - r)}C${round(right)} ${round(b - c)} ${round(right - c)} ${round(b)} ${round(right - r)} ${round(b)}`,
    `L${round(l + r)} ${round(b)}C${round(l + c)} ${round(b)} ${round(l)} ${round(b - c)} ${round(l)} ${round(b - r)}`,
    `L${round(l)} ${round(t + r)}C${round(l)} ${round(t + c)} ${round(l + c)} ${round(t)} ${round(l + r)} ${round(t)}Z`,
  ].join("");
};

/** One closed line. `at` is how far along each point is, from 0 to 1. */
interface Ring {
  points: Point[];
  at: number[];
  hole: boolean;
  centre: Point;
  size: Point;
}

const CURVE = 14;

/** The closed lines of a path, with curves cut into short straight pieces */
const lines = (d: string): Point[][] => {
  const found: Point[][] = [];
  let line: Point[] = [];
  const add = (x: number, y: number) => {
    const last = line.at(-1);
    if (!last || Math.hypot(last[0] - x, last[1] - y) > 1e-6) line.push([x, y]);
  };
  for (const step of reduceInstructions(parsePath(d))) {
    if (step.type === "M") {
      line = [];
      found.push(line);
      add(step.x, step.y);
    } else if (step.type === "L") add(step.x, step.y);
    else if (step.type === "C") {
      const [x0, y0] = line.at(-1) as Point;
      for (let i = 1; i <= CURVE; i++) {
        const k = i / CURVE;
        const [a, b, c, e] = [(1 - k) ** 3, 3 * k * (1 - k) ** 2, 3 * k * k * (1 - k), k ** 3];
        add(a * x0 + b * step.cp1x + c * step.cp2x + e * step.x, a * y0 + b * step.cp1y + c * step.cp2y + e * step.y);
      }
    }
  }
  return found
    .map((points) => {
      const [first, last] = [points[0] as Point, points.at(-1) as Point];
      return points.length > 1 && Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-6 ? points.slice(0, -1) : points;
    })
    .filter((points) => points.length > 2);
};

const area = (points: Point[]) => points.reduce((sum, [x, y], i) => {
  const [nx, ny] = points[(i + 1) % points.length] as Point;
  return sum + (x * ny - nx * y) / 2;
}, 0);

const inside = ([x, y]: Point, points: Point[]) =>
  points.reduce((is, [ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length] as Point;
    return ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax) ? !is : is;
  }, false);

const box = (points: Point[]) => {
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const [l, t, r, b] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  return { centre: [(l + r) / 2, (t + b) / 2] as Point, size: [Math.max(r - l, 1e-6), Math.max(b - t, 1e-6)] as Point };
};

const rings = (d: string): Ring[] => {
  const all = lines(d);
  return all.map((line, i) => {
    const hole = all.filter((other, n) => n !== i && inside(line[0] as Point, other)).length % 2 === 1;
    // Outer lines all run one way and holes the other, so that a shape and its copy never cut each other out.
    const points = area(line) > 0 === hole ? [...line].reverse() : line;
    const { centre, size } = box(points);
    // Length is measured as if the shape were a square. Then a corner of a thin bar meets a corner of a window.
    const steps = points.map(([x, y], n) => {
      const [nx, ny] = points[(n + 1) % points.length] as Point;
      return Math.hypot((nx - x) / size[0], (ny - y) / size[1]);
    });
    const whole = steps.reduce((sum, step) => sum + step, 0);
    let gone = 0;
    const at = steps.map((step) => {
      const here = gone / whole;
      gone += step;
      return here;
    });
    return { points, at, hole, centre, size };
  });
};

/** The point at a share of the way around, from 0 to 1 */
const along = ({ points, at }: Ring, share: number): Point => {
  const k = share - Math.floor(share);
  let [low, high] = [0, at.length - 1];
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if ((at[middle] as number) <= k) low = middle;
    else high = middle - 1;
  }
  const from = at[low] as number;
  const to = at[low + 1] ?? 1;
  const [a, b] = [points[low] as Point, points[(low + 1) % points.length] as Point];
  const part = to > from ? (k - from) / (to - from) : 0;
  return [mix(a[0], b[0], part), mix(a[1], b[1], part)];
};

const TURNS = 96;

/** How far the second line has to be turned along itself, so that nothing twists on the way */
const turn = (a: Ring, b: Ring): number => {
  const even = (ring: Ring) => Array.from({ length: TURNS }, (_, i) => {
    const [x, y] = along(ring, i / TURNS);
    return [(x - ring.centre[0]) / ring.size[0], (y - ring.centre[1]) / ring.size[1]] as Point;
  });
  const [one, two] = [even(a), even(b)];
  let [best, least] = [0, Number.POSITIVE_INFINITY];
  for (let shift = 0; shift < TURNS; shift++) {
    let sum = 0;
    for (let i = 0; i < TURNS && sum < least; i++) {
      const [p, q] = [one[i] as Point, two[(i + shift) % TURNS] as Point];
      sum += (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
    }
    if (sum < least) [best, least] = [shift, sum];
  }
  return best / TURNS;
};

const distance = (a: Ring, b: Ring) => Math.hypot(a.centre[0] - b.centre[0], a.centre[1] - b.centre[1]) + Math.abs(Math.sqrt(a.size[0] * a.size[1]) - Math.sqrt(b.size[0] * b.size[1]));
const dot = (ring: Ring): Ring => ({ ...ring, points: ring.points.map(() => ring.centre) });

/**
 * Who turns into whom. The closest ones go together. What is left over splits off from the closest shape, or melts
 * into it, and a hole that has no partner opens from a point.
 */
const pairs = (from: Ring[], to: Ring[]): [Ring, Ring][] => {
  const found: [Ring, Ring][] = [];
  const [a, b] = [new Set(from), new Set(to)];
  const all = from.flatMap((one) => to.map((two) => ({ one, two, far: distance(one, two) }))).sort((x, y) => x.far - y.far);
  for (const { one, two } of all) if (a.has(one) && b.has(two)) {
    found.push([one, two]);
    a.delete(one);
    b.delete(two);
  }
  const closest = (ring: Ring, others: Ring[]) => [...others].sort((x, y) => distance(ring, x) - distance(ring, y))[0];
  for (const ring of a) found.push([ring, (ring.hole ? undefined : closest(ring, to)) ?? dot(ring)]);
  for (const ring of b) found.push([(ring.hole ? undefined : closest(ring, from)) ?? dot(ring), ring]);
  return found;
};

export interface MorphOptions {
  /** 0 to 1: how much the side in front leaves before the side behind, so that it stretches like something soft */
  melt?: number;
  /** Speed on the way, a function from 0 to 1 */
  ease?: (k: number) => number;
}

/** Points on a line without corners. Corners are added to them, so they stay sharp. */
const EVEN = 90;

/**
 * One outline turns into another. Gives a function: the time from 0 to 1 in, SVG path data out. At 0 and at 1 it is
 * exactly the path that went in.
 */
export const morph = (from: string, to: string, { melt = 0, ease = (k) => k }: MorphOptions = {}) => {
  const [a, b] = [rings(from), rings(to)];
  const matched = [...pairs(a.filter(({ hole }) => !hole), b.filter(({ hole }) => !hole)), ...pairs(a.filter(({ hole }) => hole), b.filter(({ hole }) => hole))];
  const ready = matched.map(([one, two]) => {
    const shift = turn(one, two);
    const wrap = (n: number) => n - Math.floor(n);
    const shares = [...Array.from({ length: EVEN }, (_, i) => i / EVEN), ...one.at, ...two.at.map((n) => wrap(n - shift))].sort((x, y) => x - y).filter((n, i, list) => i === 0 || n - (list[i - 1] as number) > 1e-5);
    const [dx, dy] = [two.centre[0] - one.centre[0], two.centre[1] - one.centre[1]];
    const far = Math.hypot(dx, dy);
    const soft = melt * clamp(far / Math.max(...one.size, 1));
    return {
      soft,
      points: shares.map((share) => {
        const [p, q] = [along(one, share), along(two, share + shift)];
        // 0 in front, 1 behind, on the way to the new place
        const back = far > 0 ? clamp(0.5 - ((p[0] - one.centre[0]) * dx + (p[1] - one.centre[1]) * dy) / (far * Math.hypot(...one.size))) : 0;
        return { p, q, back };
      }),
    };
  });
  return (k: number): string => {
    if (k <= 0) return from;
    if (k >= 1) return to;
    return ready
      .map(({ points, soft }) => {
        const line = points.map(({ p, q, back }) => {
          const here = ease(clamp(k * (1 + soft) - soft * back));
          return `${round(mix(p[0], q[0], here))} ${round(mix(p[1], q[1], here))}`;
        });
        return `M${line.join("L")}Z`;
      })
      .join("");
  };
};

/** Puts an outline, such as the path of a logo, into a place, as large as fits. `turned` is in degrees. */
export const fitPath = (d: string, { x, y, w, h }: Place, turned = 0): string => {
  const all = lines(d);
  const { centre, size } = box(all.flat());
  const scale = Math.min(w / size[0], h / size[1]);
  const [cos, sin] = [Math.cos((turned * Math.PI) / 180) * scale, Math.sin((turned * Math.PI) / 180) * scale];
  const put = (px: number, py: number) => {
    const [dx, dy] = [px - centre[0], py - centre[1]];
    return `${round(x + dx * cos - dy * sin)} ${round(y + dx * sin + dy * cos)}`;
  };
  return reduceInstructions(parsePath(d))
    .map((step) => {
      if (step.type === "Z") return "Z";
      if (step.type === "C") return `C${put(step.cp1x, step.cp1y)} ${put(step.cp2x, step.cp2y)} ${put(step.x, step.y)}`;
      return `${step.type}${put(step.x, step.y)}`;
    })
    .join("");
};
