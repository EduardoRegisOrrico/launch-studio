/** A typeface for letters that are drawn or built one by one, and how tight it is set (parts of the size) */
export interface Face {
  /** Like in CSS, for example `brand.fonts.display` */
  family: string;
  weight: number;
  tight: number;
}

export interface Glyph {
  text: string;
  x: number;
  width: number;
  /** Number of the word it is in */
  word: number;
}
export interface Line {
  glyphs: Glyph[];
  width: number;
}

const UNIT = 200;
const lines = new Map<string, Line>();
let ruler: CanvasRenderingContext2D | null = null;

export const cssFont = ({ weight, family }: Face, size: number) => `${weight} ${size}px ${family}`;

/** Where each letter stands, for a size of 1. Kerning included. */
export const setLine = (text: string, face: Face): Line => {
  const key = `${face.weight}|${face.family}|${face.tight}|${text}`;
  const known = lines.get(key);
  if (known) return known;
  const c = (ruler ??= document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D);
  c.textRendering = "geometricPrecision";
  c.font = cssFont(face, UNIT);
  let word = 0;
  const glyphs = Array.from(text).map((letter, i, all) => {
    const before = all.slice(0, i).join("");
    const width = c.measureText(letter).width / UNIT;
    const x = c.measureText(before + letter).width / UNIT - width + i * face.tight;
    if (letter === " ") word++;
    return { text: letter, x, width, word };
  });
  const last = glyphs.at(-1);
  const line = { glyphs, width: last ? last.x + last.width : 0 };
  lines.set(key, line);
  return line;
};
