import { cssFont, type Face, type Glyph, setLine } from "../letters";
import { arrive, leave, ramp } from "../moves";

export type C = CanvasRenderingContext2D;

/** Further than any page, for clips that only have a top and a bottom */
const FAR = 20000;

export const widthOf = (text: string, face: Face, size: number) => setLine(text, face).width * size;
/** Left edge of a letter, from the start of the line. One past the end is the place of the cursor. */
export const xOf = (text: string, index: number, face: Face, size: number) => {
  const { glyphs, width } = setLine(text, face);
  return (glyphs[index]?.x ?? width) * size;
};

export interface Act {
  x?: number;
  y?: number;
  turn?: number;
  scaleX?: number;
  scaleY?: number;
  alpha?: number;
  color?: string;
}
export interface TextOptions {
  face: Face;
  size: number;
  color: string;
  /** 0 left, 0.5 middle, 1 right */
  align?: number;
  /** Only the first letters */
  count?: number;
  /** What a letter does at the moment. Null hides it. */
  act?: (i: number, glyph: Glyph, x: number) => Act | null;
  outline?: number;
}
/** Text letter by letter, `y` is the baseline. Gives back the x of the first letter. */
export const write = (c: C, text: string, x: number, y: number, { face, size, color, align = 0, count = Infinity, act, outline }: TextOptions) => {
  const { glyphs, width } = setLine(text, face);
  const left = x - width * size * align;
  c.font = cssFont(face, size);
  c.textRendering = "geometricPrecision";
  glyphs.forEach((g, i) => {
    if (i >= count || g.text === " ") return;
    const gx = left + g.x * size;
    const a = act?.(i, g, gx);
    if (a === null) return;
    c.fillStyle = a?.color ?? color;
    if (!a) {
      if (outline) {
        c.strokeStyle = color;
        c.lineWidth = outline;
        c.strokeText(g.text, gx, y);
      } else c.fillText(g.text, gx, y);
      return;
    }
    const half = (g.width * size) / 2;
    const middle = size * 0.35;
    c.save();
    c.globalAlpha *= a.alpha ?? 1;
    c.translate(gx + half + (a.x ?? 0), y - middle + (a.y ?? 0));
    if (a.turn) c.rotate(a.turn);
    c.scale(a.scaleX ?? 1, a.scaleY ?? 1);
    c.fillText(g.text, -half, middle);
    c.restore();
  });
  return left;
};

/** One line of text takes the place of another: the old one goes up, the new one comes from below, behind a slit. */
export const roll = (c: C, from: string, to: string, k: number, x: number, y: number, o: TextOptions) => {
  if (k <= 0 || from === to) return write(c, from, x, y, o);
  if (k >= 1) return write(c, to, x, y, o);
  c.save();
  c.beginPath();
  c.rect(-FAR, y - o.size * 0.86, FAR * 2, o.size * 1.12);
  c.clip();
  write(c, from, x, y - k * o.size * 1.3, o);
  const left = write(c, to, x, y + (1 - k) * o.size * 1.14, o);
  c.restore();
  return left;
};
/** Letters come up from behind their own baseline, one after the other. `gone` takes them away again, upwards. */
export const rise = (c: C, text: string, x: number, y: number, t: number, start: number, o: TextOptions, { step = 0.012, length = 0.34, gone = Infinity } = {}) => {
  if (t < start) return;
  c.save();
  c.beginPath();
  c.rect(-FAR, y - o.size * 0.9, FAR * 2, o.size * 1.18);
  c.clip();
  write(c, text, x, y, {
    ...o,
    act: (i) => {
      const k = arrive(ramp(t, start + i * step, start + i * step + length), 8);
      const out = gone === Infinity ? 0 : leave(ramp(t, gone - 0.16 + i * step * 0.4, gone + i * step * 0.4), 2.4);
      return { y: (1 - k) * o.size * 1.15 - out * o.size * 1.2 };
    },
  });
  c.restore();
};

/** A flat color. Without a rectangle it covers the whole page. */
export const fill = (c: C, color: string, x = 0, y = 0, w = c.canvas.width, h = c.canvas.height) => {
  c.fillStyle = color;
  // The whole page and a little more: Blur draws it a fraction of a pixel to the side.
  if (x === 0 && y === 0 && w === c.canvas.width && h === c.canvas.height) c.fillRect(-2, -2, w + 4, h + 4);
  else c.fillRect(x, y, w, h);
};
export const box = (c: C, x: number, y: number, w: number, h: number, r: number) => {
  c.beginPath();
  c.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.max(0, Math.min(r, w / 2, h / 2)));
};
/** Everything `draw` does stays inside the rectangle */
export const inside = (c: C, x: number, y: number, w: number, h: number, r: number, draw: () => void) => {
  c.save();
  if (r > 0) box(c, x, y, w, h, r);
  else {
    // A side that lies on the edge of the page goes a little past it, like `fill`.
    const { width: W, height: H } = c.canvas;
    const [l, t] = [x <= 0 ? x - 2 : x, y <= 0 ? y - 2 : y];
    c.beginPath();
    c.rect(l, t, Math.max(0, x + w - l + (x + w >= W ? 2 : 0)), Math.max(0, y + h - t + (y + h >= H ? 2 : 0)));
  }
  c.clip();
  draw();
  c.restore();
};
/** A tick, drawn from its short end. `size` is the box it stands in. */
export const tick = (c: C, x: number, y: number, size: number, k: number, color: string, thick = 0.13) => {
  if (k <= 0) return;
  const [a, b, d] = [[-0.27, 0.02], [-0.07, 0.21], [0.29, -0.2]].map(([px, py]) => [x + (px as number) * size, y + (py as number) * size]) as [[number, number], [number, number], [number, number]];
  const first = 0.32;
  c.strokeStyle = color;
  c.lineWidth = size * thick;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(...a);
  const p = Math.min(1, k / first);
  c.lineTo(a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p);
  if (k > first) {
    const q = (k - first) / (1 - first);
    c.lineTo(b[0] + (d[0] - b[0]) * q, b[1] + (d[1] - b[1]) * q);
  }
  c.stroke();
};

/** The logo, or any picture, around its middle. `height` is what it measures when `scale` is 1. */
export const picture = (c: C, image: CanvasImageSource & { width: number | SVGAnimatedLength; height: number | SVGAnimatedLength }, x: number, y: number, height: number, { turn = 0, scaleX = 1, scaleY = 1, alpha = 1 } = {}) => {
  const own = image instanceof HTMLImageElement ? [image.naturalWidth, image.naturalHeight] : [Number(image.width), Number(image.height)];
  const width = (height * (own[0] as number)) / (own[1] as number);
  c.save();
  c.globalAlpha *= alpha;
  c.translate(x, y);
  c.rotate(turn);
  c.scale(scaleX, scaleY);
  c.drawImage(image, -width / 2, -height / 2, width, height);
  c.restore();
};

/** A line with round ends: cursor, playhead, reader, wipe. `head` is the size of a handle on its top. */
export const line = (c: C, x: number, top: number, bottom: number, width: number, color: string, head = 0) => {
  c.fillStyle = color;
  box(c, x - width / 2, top, width, bottom - top, width / 2);
  c.fill();
  if (head <= 0) return;
  const r = head * 0.1;
  c.strokeStyle = color;
  c.lineWidth = r * 2;
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(x - head / 2 + r, top - head * 0.8 + r);
  c.lineTo(x + head / 2 - r, top - head * 0.8 + r);
  c.lineTo(x, top - r);
  c.closePath();
  c.fill();
  c.stroke();
};
