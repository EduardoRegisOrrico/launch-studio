/**
 * A storyboard is a video written as data: the project's design, its screens as plain HTML, and
 * the scenes. A chat app sends this instead of code, so nothing it sends ever runs.
 */
import { z } from "zod";
import { DEFAULT_VOICE, LANGUAGES, VOICES } from "./voices.mjs";

export const FPS = 30;
/** One beat of the studio's song (120 bpm). Every scene lasts whole beats, so cuts land on the music. */
export const BEAT_SECONDS = 0.5;
export const MIN_SECONDS = 6;
export const MAX_SECONDS = 40;

/** Any CSS color, and nothing else that CSS would accept in the same place. */
const COLOR = /^(#(?:[0-9a-f]{3}|[0-9a-f]{6})|(?:rgb|hsl|hwb|lab|lch|oklab|oklch)a?\([\w\s.,%/+-]{1,60}\))$/i;
const POINT = /^(\d+(?:\.\d+)?)%[\s,]+(\d+(?:\.\d+)?)%$/;

const color = z.string().regex(COLOR, "a CSS color such as #1c1917 or oklch(0.62 0.19 259)");
const family = z.string().regex(/^[\p{L}\p{N} _-]{1,60}$/u, "only the font's name, such as Inter");
const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,40}$/, "lowercase letters, numbers and hyphens");
const file = z.string().min(1).max(120);
const words = (max) => z.string().trim().min(1).max(max);
/** Some chats fill in everything they could leave out, with an empty text. */
const maybe = (max) => z.string().trim().max(max).transform((value) => value || undefined).optional();
const pixels = (min, max) => z.number().int().min(min).max(max);

export const brandSchema = z.object({
  name: words(60),
  url: maybe(80).describe("Short address for the end, such as example.com"),
  mode: z.enum(["light", "dark"]).describe("The theme the product opens in"),
  colors: z.object({
    primary: color,
    background: color.describe("Behind everything"),
    surface: color.describe("Cards and windows"),
    text: color,
    mutedText: color,
    accent: color.optional(),
    border: color.optional(),
  }),
  headingFont: family,
  bodyFont: family,
  fontFiles: z.array(z.object({ family, file, weight: z.string().regex(/^\d{3}( \d{3})?$/).default("400 700") })).max(8).default([]).describe("Only for fonts that are not on Google Fonts: the project's own files, copied with add_files"),
  logo: maybe(120).describe("A picture in the Files folder, by name"),
  logoSvg: maybe(20_000).describe("Or the logo's own <svg> code, copied from the project"),
  logoHasName: z.boolean().default(false).describe("The logo already has the name written out"),
  foundIn: z.array(z.string().trim().min(1).max(200)).min(1).max(12).describe("The project files this design was read from. Without a project: the site or files the person gave you"),
});

export const screenSchema = z.object({
  id,
  html: maybe(80_000).describe("Static HTML of one screen, rebuilt from the project's own components. Scripts never run and outside addresses never load. Pictures in the Files folder work by name: <img src=\"logo.png\">"),
  image: maybe(120).describe("Or a screenshot from the Files folder, instead of html"),
  css: z.string().max(40_000).optional().describe("CSS for this screen only"),
  tailwind: z.boolean().default(false).describe("The HTML uses Tailwind classes. Put the project's @theme in css"),
  width: pixels(320, 1920).optional().describe("Width the screen is laid out at. 1280 for a web app, 390 for a phone"),
  height: pixels(400, 1920).optional(),
  tall: z.object({ width: pixels(320, 1920), height: pixels(400, 1920) }).optional().describe("Size to use in the 9:16 version, when the HTML is responsive. Example: 640 x 900"),
  address: maybe(80).describe("Shown in the browser bar"),
});

const step = z.object({
  at: z.number().min(0).max(20).describe("Seconds after the scene starts"),
  do: z.enum(["focus", "wide", "click", "type", "show", "hide", "scroll", "class"]).describe("focus: camera moves in on target. wide: camera moves back. click: cursor goes there and clicks. type: text is typed into target. show/hide: target appears or disappears. scroll: page scrolls to target. class: adds or removes a CSS class"),
  target: maybe(200).describe('A CSS selector in the HTML, such as "#export". On a screenshot, a point such as "62% 40%"'),
  text: z.string().max(200).optional().describe("For type"),
  zoom: z.number().min(1).max(3).optional().describe("For focus. Leave out to fit the target. It never cuts the target off"),
  add: z.string().max(80).optional().describe("For class"),
  remove: z.string().max(80).optional().describe("For class"),
});

const base = {
  seconds: z.number().min(1.5).max(20),
  into: z.enum(["dissolve", "zoom", "whip", "cut"]).default("dissolve").describe("How this scene comes in"),
  say: maybe(500).describe("What the narrator says in this scene. Needs voice. The scene gets longer when the words need it"),
};

export const sceneSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("title"), ...base, text: words(80), highlight: maybe(40).describe("Words of the text to show in the brand color"), above: maybe(40).describe("Small line above, such as the product's name"), logo: z.boolean().default(false) }),
  z.object({
    type: z.literal("screen"),
    ...base,
    screen: id,
    headline: maybe(60),
    captions: z.array(z.object({ at: z.number().min(0).max(20).default(0), text: words(110) })).max(6).default([]).describe("One line at a time at the bottom, for people watching without sound"),
    steps: z.array(step).max(20).default([]),
  }),
  z.object({ type: z.literal("points"), ...base, points: z.array(z.object({ title: words(50), detail: maybe(90) })).min(2).max(4) }),
  z.object({ type: z.literal("outro"), ...base, headline: words(60), action: maybe(50).describe("What to do next. Leave out to show the brand's url") }),
]);

const parts = {
  title: words(80),
  brand: brandSchema,
  css: z.string().max(40_000).describe("CSS shared by every screen: the project's variables, base styles and components"),
  screens: z.array(screenSchema).max(10),
  scenes: z.array(sceneSchema).min(2).max(14),
  backdrop: z.enum(["plain", "glow", "grid"]).describe("Behind the scenes: the plain background color, a soft light in the brand color, or a faint grid"),
  voice: z
    .object({
      language: z.enum(LANGUAGES).describe("Language of what is said"),
      speaker: z.enum(Object.keys(VOICES)).default(DEFAULT_VOICE).describe(Object.entries(VOICES).map(([name, about]) => `${name}: ${about}`).join(". ")),
      speed: z.number().min(0.8).max(1.3).default(1),
      file: maybe(120).describe("A recording from the Files folder, instead of the free voice: one file that says the text of every scene, in order"),
    })
    .describe("The narrator, for scenes with say. The free voice is made here and costs nothing"),
  music: z.string().max(120).describe('"studio" for the built-in song, "none", or an audio file in the Files folder'),
};

export const storyboardSchema = z.object({ ...parts, css: parts.css.default(""), screens: parts.screens.default([]), backdrop: parts.backdrop.default("glow"), music: parts.music.default("studio"), voice: parts.voice.optional() });

/** The same parts, all optional: a change sends only what changed. */
export const storyboardChanges = Object.fromEntries(Object.entries(parts).map(([name, part]) => [name, part.optional()]));

/** Screens are matched by id, so one can be replaced alone. Every other part is replaced whole. */
export function mergeStoryboard(saved, { screens, ...changes }) {
  const given = Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined));
  const byId = new Map([...(saved?.screens ?? []), ...(screens ?? [])].map((screen) => [screen.id, screen]));
  return { ...saved, ...given, screens: [...byId.values()] };
}

/** "62% 40%" as fractions, or null when the target is a selector. */
export const pointOf = (target) => {
  const match = POINT.exec(target ?? "");
  return match && { x: Math.min(1, match[1] / 100), y: Math.min(1, match[2] / 100) };
};

export const wholeBeats = (seconds) => Math.max(1, Math.round(seconds / BEAT_SECONDS)) * BEAT_SECONDS;

/** Every scene with its start on the finished video's clock, in seconds. */
export function timeline(scenes) {
  let start = 0;
  return scenes.map((scene, index) => {
    const seconds = wholeBeats(scene.seconds);
    const entry = { index, scene, start, seconds };
    start += seconds;
    return entry;
  });
}

const count = (text) => text.trim().split(/\s+/).length;
const NEEDS_TARGET = new Set(["focus", "click", "type", "show", "hide", "scroll", "class"]);

/** Seconds between a cut and the first word, and between the last word and the next cut. */
export const VOICE_IN = 0.3;
const VOICE_OUT = 0.3;

/** The scenes with room for what is said in them. `spoken` has the seconds of speech in each one, or nothing. */
export const makeRoom = (scenes, spoken) =>
  scenes.map((scene, i) => (spoken[i] ? { ...scene, seconds: Math.max(wholeBeats(scene.seconds), Math.ceil((VOICE_IN + spoken[i] + VOICE_OUT) / BEAT_SECONDS) * BEAT_SECONDS) } : scene));

/**
 * What a schema cannot say. `errors` stop the video from being saved; `advice` is what a careful
 * editor would point out, and the chat can fix it or explain it.
 * @param {(name: string) => ({ kind: string } | undefined)} findFile
 */
export function checkStoryboard(storyboard, findFile) {
  const errors = [];
  const advice = [];
  const need = (name, kind, where) => {
    const found = name && findFile(name);
    if (name && !found) errors.push(`${where}: there is no file called "${name}" in the Files folder. Copy it with add_files, or ask the person to put it in the Files folder.`);
    else if (found && found.kind !== kind) errors.push(`${where}: "${name}" is not ${kind === "image" ? "a picture" : kind === "font" ? "a font" : "an audio file"}.`);
  };
  const { brand, screens, scenes, music, voice } = storyboard;
  need(brand.logo, "image", "brand.logo");
  for (const font of brand.fontFiles) need(font.file, "font", "brand.fontFiles");
  if (!["studio", "none"].includes(music)) need(music, "audio", "music");
  need(voice?.file, "audio", "voice.file");
  if (!voice && scenes.some(({ say }) => say)) errors.push("A scene has something to say and there is no voice. Add voice, with the language.");

  const byId = new Map(screens.map((screen) => [screen.id, screen]));
  for (const screen of screens) {
    if (Boolean(screen.html) === Boolean(screen.image)) errors.push(`Screen "${screen.id}": give either html or image.`);
    need(screen.image, "image", `Screen "${screen.id}"`);
  }

  const shots = timeline(scenes);
  const total = shots.reduce((sum, { seconds }) => sum + seconds, 0);
  if (total < MIN_SECONDS || total > MAX_SECONDS) errors.push(`The scenes add up to ${total} s. A video lasts ${MIN_SECONDS} to ${MAX_SECONDS} s.`);
  for (const { index, scene, seconds } of shots) {
    const where = `Scene ${index + 1} (${scene.type})`;
    if (scene.type === "screen") {
      const screen = byId.get(scene.screen);
      if (!screen) errors.push(`${where}: there is no screen called "${scene.screen}".`);
      for (const step of scene.steps) {
        const name = `${where}, step "${step.do}" at ${step.at} s`;
        if (step.at >= seconds) errors.push(`${name}: the scene is only ${seconds} s long.`);
        if (NEEDS_TARGET.has(step.do) && !step.target) errors.push(`${name}: say what it acts on with target.`);
        if (step.do === "type" && !step.text) errors.push(`${name}: give the text.`);
        if (step.do === "class" && !step.add && !step.remove) errors.push(`${name}: give add or remove.`);
        if (screen?.image && step.target && (!pointOf(step.target) || !["focus", "click"].includes(step.do))) errors.push(`${name}: a screenshot only takes focus, wide and click, with a point such as "62% 40%".`);
      }
      const captions = [...scene.captions].sort((a, b) => a.at - b.at);
      captions.forEach((caption, i) => {
        if (caption.at >= seconds) return errors.push(`${where}: the caption "${caption.text}" starts after the scene ends.`);
        const shown = (captions[i + 1]?.at ?? seconds) - caption.at;
        if (caption.text.length / 15 > shown + 0.3) advice.push(`${where}: "${caption.text}" is on screen for ${shown} s and takes about ${Math.ceil(caption.text.length / 15)} s to read. Shorten it or give it longer.`);
      });
      if (seconds > 4 && !scene.steps.length) advice.push(`${where}: nothing happens for ${seconds} s. Add steps or make it shorter.`);
    }
    const headline = scene.type === "title" ? scene.text : scene.headline;
    if (headline && count(headline) > 7) advice.push(`${where}: "${headline}" has ${count(headline)} words. Headlines work best with 7 or fewer.`);
    if (scene.type === "outro" && seconds < 2.5) advice.push(`${where}: keep the ending for at least 2.5 s.`);
  }
  const product = shots.find(({ scene }) => scene.type === "screen");
  if (!product) advice.push("The product never appears. Add a screen.");
  else if (product.start > 3) advice.push(`The product first appears at ${product.start} s. Show it within 3 s.`);
  if (scenes.at(-1).type !== "outro") advice.push("The video has no ending with the name and where to go next. Add an outro.");
  if (scenes.length > 3 && !scenes.some((scene) => scene.type === "screen" && scene.steps.some((step) => step.do === "focus" || step.do === "click"))) advice.push("The camera never moves in and nothing is clicked. Show the feature being used.");
  return { errors, advice, total };
}
