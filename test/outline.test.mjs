import assert from "node:assert/strict";
import { test } from "node:test";
import { getBoundingBox } from "@remotion/paths";
import { boxPath, fitPath, morph } from "../src/kit/outline.ts";

const line = boxPath({ x: 500, y: 700, w: 900, h: 16 }, 999);
const window = boxPath({ x: 500, y: 400, w: 800, h: 500 }, 24);
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not near ${b}`);
const parts = (d) => d.split("M").length - 1;

test("a shape starts and ends as exactly the path it was given", () => {
  const change = morph(line, window, { melt: 0.4 });
  assert.equal(change(0), line);
  assert.equal(change(-1), line);
  assert.equal(change(1), window);
});

test("a thin line opens into a window as a rectangle, not as something twisted", () => {
  const change = morph(line, window);
  for (const k of [0.1, 0.35, 0.5, 0.8]) {
    const { x1, y1, x2, y2 } = getBoundingBox(change(k));
    near(x2 - x1, 900 - 100 * k, 1.5, "width");
    near(y2 - y1, 16 + 484 * k, 1.5, "height");
    near((y1 + y2) / 2, 700 - 300 * k, 1.5, "middle");
    // A rectangle fills its box. A twisted one doesn't.
    const points = change(k).slice(1, -1).split("L").map((p) => p.split(" ").map(Number));
    const area = Math.abs(points.reduce((sum, [x, y], i) => {
      const [nx, ny] = points[(i + 1) % points.length];
      return sum + (x * ny - nx * y) / 2;
    }, 0));
    assert.ok(area / ((x2 - x1) * (y2 - y1)) > 0.97, `at ${k} it fills ${area / ((x2 - x1) * (y2 - y1))} of its box`);
  }
});

test("corners stay sharp on the way", () => {
  const square = "M0 0H100V100H0Z";
  const change = morph(square, "M300 0L350 100H250Z");
  assert.match(change(1e-9), /(^|[ML])0 0(L|Z)/);
  assert.match(change(1e-9), /(^|[ML])100 100(L|Z)/);
  assert.match(change(1 - 1e-9), /(^|[ML])300 0(L|Z)/);
});

test("one shape splits into two, two melt into one, and a hole opens from a point", () => {
  const two = `M400 100L500 280H300Z${boxPath({ x: 400, y: 330, w: 200, h: 30 }, 15)}`;
  assert.equal(parts(morph(line, two)(0.5)), 2);
  assert.equal(parts(morph(two, line)(0.5)), 2);
  const start = getBoundingBox(morph(line, two)(1e-9));
  near(start.x2 - start.x1, 900, 1, "both parts start as the line");
  const ring = `${boxPath({ x: 0, y: 0, w: 100, h: 100 }, 50)}${boxPath({ x: 0, y: 0, w: 60, h: 60 }, 30)}`;
  const opening = morph(boxPath({ x: 0, y: 0, w: 100, h: 100 }, 50), ring)(0.5).split("M").filter(Boolean).map((d) => getBoundingBox(`M${d}`));
  assert.deepEqual(opening.map(({ x1, x2 }) => Math.round(x2 - x1)), [100, 30]);
});

test("with melt the side in front goes first", () => {
  const [from, to] = [boxPath({ x: 0, y: 0, w: 100, h: 100 }), boxPath({ x: 1000, y: 0, w: 100, h: 100 })];
  const { x1, x2 } = getBoundingBox(morph(from, to, { melt: 0.4 })(0.5));
  assert.ok(x2 - x1 > 200, `it is ${x2 - x1} long`);
  near((x1 + x2) / 2, 500, 40, "middle");
});

test("a logo is put into its place, as large as fits, and turned", () => {
  const { x1, y1, x2, y2 } = getBoundingBox(fitPath("M10 10h20v40h-20z", { x: 500, y: 300, w: 400, h: 100 }));
  assert.deepEqual([x1, y1, x2, y2].map(Math.round), [475, 250, 525, 350]);
  const turned = getBoundingBox(fitPath("M10 10h20v40h-20z", { x: 500, y: 300, w: 400, h: 100 }, 90));
  assert.deepEqual([turned.x2 - turned.x1, turned.y2 - turned.y1].map(Math.round), [100, 50]);
});
