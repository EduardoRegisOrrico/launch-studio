import { AbsoluteFill } from "remotion";
import timing from "../../../../public/projects/example/starter-song.timing.json";
import { AudioBed, cue, fitMusic, land, SfxTrack } from "../../../kit";
import { readable } from "../../../kit/colors";
import { box, type C, type Face, fill, FlatFilm, inside, line, type Page, picture, rise, widthOf, write, xOf } from "../../../kit/flat";
import { arrive, bump, leave, mix, ramp, random, settle, smooth, travel } from "../../../kit/moves";
import { brand, LOOK, SCREENS, WORDS } from "./words";

/**
 * Flat 2D. One line does everything, and it is always the brand's color, or white on it:
 *
 *   0 to 2    it is the text cursor. Then it gets so wide that it is the next scene
 *   2 to 5    it wipes from one color to the next
 *   5 to 10   it is a slit. The product's window comes out of it, and goes back in
 *   10 to 12  it lies down under one word a beat, and gets longer
 *   12 to 16  the color shrinks to a dot, and the dot lands as the logo
 *
 * 120 BPM: a beat is half a second, a bar is two. Every position comes from the time alone.
 */
export const FLAT_STARTER_FPS = 60;
const FPS = FLAT_STARTER_FPS;
const LENGTH = 16;
export const FLAT_STARTER_DURATION = LENGTH * FPS;
/** The last hit of the song */
const HIT = 13;

const TITLE: Face = { family: brand.fonts.display, weight: 700, tight: -0.035 };
const SMALL: Face = { family: brand.fonts.mono, weight: 500, tight: 0 };
const FONTS = [`700 40px ${brand.fonts.display}`, `500 40px ${brand.fonts.mono}`, `600 40px ${brand.fonts.body}`, `600 40px ${brand.fonts.mono}`];

const { colors } = brand;
const [LIGHT, DARK] = brand.mode === "dark" ? [colors.textPrimary, colors.background] : [colors.surfaceSubtle, colors.textPrimary];
/** The page most scenes are on, and the opposite of it */
const [PAPER, INK] = brand.mode === "dark" ? [DARK, LIGHT] : [LIGHT, DARK];
const MAIN = colors.primary;
const ON_MAIN = readable(MAIN, "#ffffff", DARK);
/** Pages of the three steps: ground, words, and the line that brings it */
const STEPS = [
  { ground: MAIN, words: ON_MAIN, line: MAIN },
  { ground: INK, words: PAPER, line: PAPER },
  { ground: PAPER, words: INK, line: MAIN },
] as const;

/** The largest size at which every one of these fits */
const fit = (lines: readonly string[], width: number, largest: number, face = TITLE) => Math.min(largest, ...lines.map((text) => width / widthOf(text, face, 1)));

/** When each letter of the second line is typed. Nobody types in perfect time. */
const KEYS = Array.from(WORDS.hook[1] as string).map((_, i, all) => 0.4 + (i / Math.max(1, all.length - 1)) * 0.9 + (random(i + 3) - 0.5) * 0.03);
const WIPES = [3, 4];
const OPEN = 5;
const LOOKS = [7, 8];
const BACK = 9;
const SHUT = 10;
const CLAIM = [10, 10.5, 11, 11.5];
const DOT = 12.4;

const hook = (c: C, t: number, { width: W, height: H, vertical }: Page) => {
  fill(c, PAPER);
  const [first, second] = WORDS.hook as [string, string];
  const size = fit(WORDS.hook, W * 0.82, vertical ? 230 : 290);
  const left = (W - Math.max(widthOf(first, TITLE, size), widthOf(second, TITLE, size))) / 2;
  const base = H / 2 - size * 0.12;
  const next = base + size * 1.02;
  write(c, first, left, base, { face: TITLE, size, color: INK });
  const typed = KEYS.filter((key) => key <= t).length;
  write(c, second, left, next, { face: TITLE, size, color: INK, count: typed });
  const down = arrive(ramp(t, 0.24, 0.4), 6);
  const place = (i: number) => left + (i === 0 ? 0 : xOf(second, i, TITLE, size)) + size * 0.07;
  const now = typed === 0 ? place(0) : mix(place(typed - 1), place(typed), arrive(ramp(t, KEYS[typed - 1] as number, (KEYS[typed - 1] as number) + 0.05), 4));
  const x = mix(left + widthOf(first, TITLE, size) + size * 0.09, now, down);
  const y = mix(base, next, down);
  // It gets as tall as the page, then as wide.
  const tall = travel(ramp(t, 1.5, 1.78));
  const wide = leave(ramp(t, 1.72, 2), 2.6);
  const thick = mix(size * 0.085, 16, tall);
  if (wide > 0) fill(c, MAIN, mix(x - thick / 2, -2, wide), -2, mix(thick, W + 4, wide), H + 4);
  else line(c, x, mix(y - size * 0.78, -20, tall), mix(y + size * 0.14, H + 20, tall), thick, MAIN);
};

/** One of the three pages. `edge` is where the line is: letters give way when it passes them. */
const step = (c: C, t: number, i: number, page: Page, passed: (x: number) => number) => {
  const { width: W, height: H, vertical } = page;
  const { ground, words } = STEPS[i % STEPS.length] as (typeof STEPS)[number];
  fill(c, ground);
  const size = fit(WORDS.steps, W * 0.84, vertical ? 210 : 330);
  const base = H / 2 + size * 0.34;
  const o = { face: TITLE, size, color: words, align: 0.5 };
  const text = WORDS.steps[i] as string;
  if (i === 0) return rise(c, text, W / 2, base, t, 1.98, o, { step: 0.018 });
  write(c, text, W / 2, base, { ...o, act: (_, g, x) => {
    const after = t - passed(x + (g.width * size) / 2);
    return { y: settle(after, size * 0.16, 17, 8), turn: settle(after, 0.07, 14, 7) };
  } });
};

const steps = (c: C, t: number, page: Page) => {
  const { width: W, height: H } = page;
  /** The line of wipe `i` crosses the page and is gone on the beat. */
  const from = (i: number) => (WIPES[i] as number) - 0.3;
  const edge = (i: number) => mix(-20, W + 20, smooth(ramp(t, from(i), WIPES[i] as number)));
  const passed = (i: number) => (x: number) => {
    const k = (x + 20) / (W + 40);
    return from(i) + 0.3 * (0.5 - Math.sin(Math.asin(1 - 2 * k) / 3));
  };
  const now = t < from(0) ? 0 : t < from(1) ? 1 : 2;
  if (now === 0) return step(c, t, 0, page, () => 0);
  const x = edge(now - 1);
  if (x < W) step(c, t, now - 1, page, now === 1 ? () => 0 : passed(0));
  inside(c, 0, 0, Math.min(W, Math.max(0, x)), H, 0, () => step(c, t, now, page, passed(now - 1)));
  if (x < W + 10) line(c, x, -20, H + 20, 20, now === 1 ? PAPER : MAIN);
};

const product = (c: C, t: number, page: Page) => {
  const { width: W, height: H, vertical, screens } = page;
  fill(c, PAPER);
  const screen = (vertical ? screens.tall : screens.wide) as HTMLCanvasElement;
  const h = H * (vertical ? 0.56 : 0.74);
  const w = Math.min(W * 0.88, (h * screen.width) / screen.height);
  const tall = (w * screen.height) / screen.width;
  const middle = H * (vertical ? 0.43 : 0.435);
  const top = middle - tall / 2;
  const size = fit([WORDS.screen], W * 0.86, vertical ? 84 : 92);
  const base = vertical ? top + tall + size * 1.7 : top + tall + (H - top - tall) / 2 + size * 0.3;

  // The slit, and the word that goes into it
  const slit = arrive(ramp(t, 4.56, 4.74), 6);
  if (t < OPEN) {
    const words = fit(WORDS.steps, W * 0.84, vertical ? 210 : 330);
    const pull = leave(ramp(t, 4.7, OPEN), 2.2) * widthOf(WORDS.steps[2] as string, TITLE, words) * 0.52;
    const o = { face: TITLE, size: words, color: INK, align: 0.5 };
    const mid = H / 2 + words * 0.34;
    inside(c, 0, 0, W / 2, H, 0, () => void write(c, WORDS.steps[2] as string, W / 2 + pull, mid, o));
    inside(c, W / 2, 0, W / 2, H, 0, () => void write(c, WORDS.steps[2] as string, W / 2 - pull, mid, o));
    return line(c, W / 2, mix(H / 2, top - 30, slit), mix(H / 2, top + tall + 30, slit), 14, MAIN);
  }
  const shut = leave(ramp(t, SHUT - 0.34, SHUT - 0.02), 2.4);
  const wide = (arrive(ramp(t, OPEN, OPEN + 0.5), 6) + settle(t - OPEN - 0.24, 0.02, 15, 7)) * (1 - shut);
  // Inside the window the camera goes to two places, and is never quite still.
  const [a, b] = LOOK as [(typeof LOOK)[number], (typeof LOOK)[number]];
  const [one, two, home] = [...LOOKS, BACK].map((at) => travel(ramp(t, at - 0.24, at + 0.16))) as [number, number, number];
  const near = one * (1 - home);
  const zoom = 1 + 0.75 * near + 0.05 * ramp(t, OPEN, SHUT);
  const [fx, fy] = [mix(0.5, mix(a.x, b.x, two), near), mix(0.5, mix(a.y, b.y, two), near)];
  // Never past the edge of the recording
  const keep = (f: number) => Math.min(1 - 0.5 / zoom, Math.max(0.5 / zoom, f));
  const half = (w * wide) / 2;
  if (half > 1) {
    inside(c, W / 2 - half, top, half * 2, tall, 26 * Math.min(1, half / 60), () => {
      c.imageSmoothingQuality = "high";
      c.drawImage(screen, W / 2 - keep(fx) * w * zoom, top + tall / 2 - keep(fy) * tall * zoom, w * zoom, tall * zoom);
    });
  }
  const rim = Math.max(1 - ramp(t, OPEN + 0.12, OPEN + 0.42), ramp(t, SHUT - 0.3, SHUT - 0.2));
  if (rim > 0) for (const side of [-1, 1]) line(c, W / 2 + side * half, mix(middle, top - 30, rim), mix(middle, top + tall + 30, rim), 14 * rim, MAIN);
  rise(c, WORDS.screen, W / 2, base, t, OPEN + 0.3, { face: TITLE, size, color: INK, align: 0.5 }, { step: 0.014, gone: SHUT - 0.3 });
};

const claim = (c: C, t: number, { width: W, height: H, vertical }: Page) => {
  const i = CLAIM.filter((at) => at <= t).length - 1;
  const at = CLAIM[i] as number;
  const last = i === CLAIM.length - 1;
  const [ground, words] = last ? [MAIN, ON_MAIN] : i % 2 ? [INK, PAPER] : [PAPER, INK];
  fill(c, ground);
  const size = fit(WORDS.claim, W * 0.86, vertical ? 330 : 470);
  const base = H / 2 + size * 0.22;
  const gone = leave(ramp(t, 11.86, 12), 2);
  c.save();
  c.translate(W / 2, H / 2);
  const pop = 1 + 0.3 * Math.exp(-22 * (t - at)) + settle(t - at, 0.03, 24, 9);
  c.scale(pop * (1 - gone * 0.4), pop * (1 - gone * 0.4));
  c.translate(-W / 2, -H / 2);
  write(c, WORDS.claim[i] as string, W / 2, base, { face: TITLE, size, color: words, align: 0.5 });
  c.restore();
  // The line falls over at the first word, then gets longer with every one.
  const lie = i === 0 ? travel(ramp(t, SHUT - 0.02, SHUT + 0.22)) : 1;
  const long = W * 0.84 * mix(i / 4, (i + 1) / 4, arrive(ramp(t, at, at + 0.24), 6)) * (1 - gone);
  const y = mix(H / 2, base + size * 0.24, lie);
  c.save();
  c.translate(W / 2, y);
  c.rotate((Math.PI / 2) * (1 - lie));
  c.fillStyle = last ? ON_MAIN : MAIN;
  const length = mix(H * 0.6, long, lie);
  box(c, -length / 2, -10, length, 20, 10);
  c.fill();
  c.restore();
};

const ending = (c: C, t: number, { width: W, height: H, vertical, images }: Page) => {
  fill(c, PAPER);
  const logo = images.logo;
  const mark = vertical ? 330 : 300;
  const size = fit([WORDS.name], vertical ? W * 0.84 : W * 0.62, vertical ? 170 : 210);
  const name = widthOf(WORDS.name, TITLE, size);
  const wide = logo ? (mark * logo.naturalWidth) / logo.naturalHeight : 0;
  const gap = size * 0.3;
  const middle = H * (vertical ? 0.4 : 0.46);
  // The color of the last page shrinks to a dot; the dot jumps, and comes down as the logo.
  const small = travel(ramp(t, 11.98, DOT));
  const r = mix(Math.hypot(W, H) / 2 + 10, 26, small);
  const up = ramp(t, DOT, HIT);
  const y = middle - (vertical ? 420 : 300) * 4 * up * (1 - up) * 0.9 + (t < DOT ? mix(H / 2 - middle, 0, small) : 0);
  const squash = 0.3 * bump(t - DOT + 0.1, 0.12) - 0.16 * bump(t - DOT, HIT - DOT);
  if (t < HIT || !logo) {
    c.fillStyle = MAIN;
    c.beginPath();
    c.ellipse(W / 2, y, r * (1 + squash), r * (1 - squash), 0, 0, 7);
    if (t < HIT) c.fill();
  }
  if (t < HIT) return;
  const after = t - HIT;
  const ring = arrive(ramp(after, 0, 0.5), 4);
  c.strokeStyle = MAIN;
  c.lineWidth = 22 * (1 - ring);
  if (ring < 0.99) {
    c.beginPath();
    c.arc(W / 2, middle, mix(40, vertical ? 480 : 440, ring), 0, 7);
    c.stroke();
  }
  const aside = vertical || !logo ? 0 : travel(ramp(t, HIT + 0.34, HIT + 0.76));
  const x = W / 2 - (aside * (name + gap)) / 2;
  const grow = arrive(ramp(after, 0, 0.16), 5) + settle(after - 0.06, 0.16, 19, 7);
  const o = { face: TITLE, size, color: INK };
  if (vertical || !logo) rise(c, WORDS.name, W / 2, logo ? middle + mark / 2 + size * 1.25 : middle + size * 0.34, t, logo ? HIT + 0.3 : HIT, { ...o, align: 0.5 }, { step: 0.02 });
  else if (aside > 0) {
    const edge = x + wide / 2 + gap * 0.4;
    inside(c, edge, 0, W - edge, H, 0, () => void write(c, WORDS.name, x + wide / 2 + gap - (1 - aside) * (name + gap), middle + size * 0.35, o));
  }
  if (logo) picture(c, logo, x, middle, mark, { scaleX: grow + 0.1 * bump(after, 0.2), scaleY: grow - 0.1 * bump(after, 0.2), turn: settle(t - HIT - 0.6, -0.08, 14, 6) });

  // Below it, the cursor again
  const text = fit([WORDS.close], W * 0.84, 46, SMALL);
  const low = vertical ? middle + mark / 2 + size * 1.25 + 150 : middle + mark / 2 + 170;
  const start = HIT + 0.85;
  const count = Math.floor(ramp(t, start, start + 0.7) * WORDS.close.length);
  const left = W / 2 - widthOf(WORDS.close, SMALL, text) / 2;
  write(c, WORDS.close, left, low, { face: SMALL, size: text, color: INK, count });
  const done = t > start + 0.7;
  if (t > start - 0.1 && (!done || (t * 2) % 1 < 0.55)) line(c, left + xOf(WORDS.close, count, SMALL, text) + 10, low - text * 0.82, low + text * 0.2, 6, MAIN);
};

/** The whole film: what is on the page at a second. Nothing is remembered from one frame to the next. */
const draw = (c: C, t: number, page: Page) => {
  if (t < 2) return hook(c, t, page);
  if (t < 4.56) return steps(c, t, page);
  if (t < SHUT) return product(c, t, page);
  if (t < 12) return claim(c, t, page);
  return ending(c, t, page);
};

const music = fitMusic(timing, { endingSec: 37, landAt: HIT * FPS, fps: FPS });
const VOLUME = 0.34;
const at = (seconds: number) => Math.round(seconds * FPS);
const SOUNDS = [
  ...KEYS.map((key) => cue("key", 0.9)(at(key))),
  land("whoosh-fast", 0.6)(at(1.96)),
  ...WIPES.map((wipe) => land("whoosh-clean", 0.55)(at(wipe - 0.1))),
  land("swish", 0.5)(at(OPEN - 0.05)),
  cue("pop", 0.8)(at(OPEN + 0.08)),
  ...[...LOOKS, BACK].map((look) => land("swish", 0.35)(at(look))),
  land("swish", 0.5)(at(SHUT - 0.06)),
  ...CLAIM.map((word) => cue("hit-wood", 0.8)(at(word))),
  land("whoosh-clean", 0.5)(at(12.18)),
  cue("pop", 0.7)(at(DOT)),
  cue("hit-soft", 0.9)(at(HIT)),
  cue("chime")(at(HIT) + 4),
  ...Array.from({ length: 7 }, (_, i) => cue("key", 0.6)(at(HIT + 0.85 + i * 0.1))),
];

const LOGO = brand.logoPath ? { logo: brand.logoPath } : undefined;
export const FlatStarter: React.FC<{ quality?: number }> = ({ quality }) => (
  <AbsoluteFill style={{ backgroundColor: PAPER }}>
    <FlatFilm draw={draw} fonts={FONTS} images={LOGO} screens={SCREENS} quality={quality} />
    <AudioBed src="projects/example/starter-song.mp3" volume={VOLUME} fadeInFrames={4} fadeOutFrames={50} fit={music} />
    <SfxTrack cues={SOUNDS} musicDb={(frame) => music.levelDb(frame) + 20 * Math.log10(VOLUME)} />
  </AbsoluteFill>
);
