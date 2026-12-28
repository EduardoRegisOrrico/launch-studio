/** Colors worked out from the brand's own, for pictures that are drawn. Transparent ones are taken as solid. */
type RGB = [number, number, number];

let reader: CanvasRenderingContext2D | null = null;
const rgb = (color: string): RGB => {
  const short = /^#([\da-f])([\da-f])([\da-f])$/i.exec(color);
  const hex = short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : color;
  if (/^#[\da-f]{6}/i.test(hex)) return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as RGB;
  reader ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  reader.clearRect(0, 0, 1, 1);
  reader.fillStyle = color;
  reader.fillRect(0, 0, 1, 1);
  return [...reader.getImageData(0, 0, 1, 1).data.slice(0, 3)] as RGB;
};

/** `a` with a part of `b` in it */
export const blend = (a: string, b: string, part: number) => {
  const [from, to] = [rgb(a), rgb(b)];
  return `#${from.map((v, i) => Math.round(v + ((to[i] as number) - v) * part).toString(16).padStart(2, "0")).join("")}`;
};

/** How bright a color looks, 0 to 1 */
export const luminance = (color: string) => {
  const [r, g, b] = rgb(color).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as RGB;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** From 1 (the same) to 21 (black on white). Large type needs 3, small type 4.5 */
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
};
/** The first one that can be read on `ground` as large type, or else the one that is easiest to read */
export const readable = (ground: string, ...inks: string[]) =>
  inks.find((ink) => contrast(ground, ink) >= 3) ?? inks.reduce((best, ink) => (contrast(ground, ink) > contrast(ground, best) ? ink : best));
