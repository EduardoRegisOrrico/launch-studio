#!/usr/bin/env node
/**
 * Makes the clips of one video look like they were filmed on the same day. Clips from an AI and from different
 * phones differ in tint and in contrast, and next to each other everybody sees it. This measures them and writes a
 * correction for each to looks.json, next to the video's code. The clips stay as they are.
 *
 * Usage:
 *   pnpm clip:match --video <project>/<slug> [--to <clip>] [--strength 0.7]
 *     --to         the clip that is right, and the others follow. Without it they all meet in the middle
 *     --strength   0 changes nothing, 1 goes all the way
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readGrid, readPictures, writeSheet } from "../lib/frames.mjs";
import { ROOT, StudioError, findVideo, parseArgs, relative, runMain } from "../lib/studio.mjs";
import { inspect } from "./library.mjs";

const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
const mean = (list) => list.reduce((sum, x) => sum + x, 0) / list.length;

/**
 * The tint of the light and how dark and bright a clip gets, all from 0 to 1. The tint is read where it is bright,
 * because light things are mostly white and show the color of the light, and a wall of green leaves is not a tint.
 */
export function measure(pixels) {
  const count = pixels.length / 3;
  const luma = new Float32Array(count);
  const bright = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    const color = [pixels[3 * i] / 255, pixels[3 * i + 1] / 255, pixels[3 * i + 2] / 255];
    luma[i] = 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2];
    for (let c = 0; c < 3; c++) bright[c] += color[c] ** 6 / count;
  }
  luma.sort();
  const light = bright.map((x) => Math.max(x, 1e-9) ** (1 / 6));
  return { tint: light.map((x) => x / mean(light)), dark: luma[Math.floor(count * 0.05)], bright: luma[Math.floor(count * 0.95)] };
}

/** What a clip has to be multiplied by and what has to be added, so that it comes near the goal */
export function lookFor(clip, goal, strength) {
  // A dark scene may stay darker than a bright one, so contrast only goes half of the way.
  const half = strength / 2;
  const contrast = clamp(((goal.bright - goal.dark) / Math.max(clip.bright - clip.dark, 0.05)) ** half, 0.85, 1.2);
  const lift = clamp(clip.dark + (goal.dark - clip.dark) * half - clip.dark * contrast, -0.06, 0.06);
  const round = (x) => Math.round(x * 1000) / 1000;
  return { gain: clip.tint.map((x, c) => round(clamp((goal.tint[c] / x) ** strength, 0.75, 1.33) * contrast)), lift: [lift, lift, lift].map(round) };
}

const apply = (picture, { gain, lift }) => Buffer.from(picture.map((x, i) => clamp(Math.round(x * gain[i % 3] + lift[i % 3] * 255), 0, 255)));

async function main() {
  const { flags } = parseArgs(process.argv.slice(2));
  const { project, slug, assets } = findVideo(flags.video);
  const strength = Number(flags.strength ?? 0.7);
  if (!(strength >= 0 && strength <= 1)) throw new StudioError("--strength goes from 0 to 1.");
  const clips = ["own", "generated"].flatMap((folder) => {
    const dir = path.join(assets, folder);
    return fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith(".mp4") && !name.endsWith(".part.mp4")).map((name) => ({ name: path.parse(name).name, file: path.join(dir, name), src: `projects/${project}/${slug}/${folder}/${name}` })) : [];
  });
  if (clips.length < 2) throw new StudioError(`${project}/${slug} has ${clips.length} clip(s). There have to be two to match.`);
  for (const clip of clips) Object.assign(clip, measure(readGrid(clip.file, { width: 64, height: 36, pixels: "rgb24", before: "fps=2," })));

  const right = flags.to === undefined ? undefined : clips.find(({ name }) => name === flags.to);
  if (flags.to !== undefined && !right) throw new StudioError(`There is no clip called ${flags.to}. There is: ${clips.map(({ name }) => name).join(", ")}.`);
  const goal = right ?? { tint: [0, 1, 2].map((c) => mean(clips.map(({ tint }) => tint[c]))), dark: mean(clips.map(({ dark }) => dark)), bright: mean(clips.map(({ bright }) => bright)) };
  const looks = Object.fromEntries(clips.filter((clip) => clip !== right).map((clip) => [clip.src, lookFor(clip, goal, strength)]));

  const code = path.join(ROOT, "src/projects", project, slug);
  fs.mkdirSync(code, { recursive: true });
  const file = path.join(code, "looks.json");
  fs.writeFileSync(file, `${JSON.stringify(looks, null, 2)}\n`);

  const size = { width: 480, height: 270 };
  const cells = clips.flatMap((clip, i) => {
    const { width, height, fps, durationSec } = inspect(clip.file).facts;
    const [picture] = readPictures(clip.file, [Math.floor((durationSec * fps) / 2)], { ...size, before: width > height ? "" : "crop=iw:iw*9/16," });
    return [picture, looks[clip.src] ? apply(picture, looks[clip.src]) : picture].map((each) => ({ picture: each, label: String(i + 1) }));
  });
  const sheet = path.join(ROOT, "out/own", `${project}-${slug}-looks.png`);
  fs.mkdirSync(path.dirname(sheet), { recursive: true });
  writeSheet(sheet, cells, { ...size, columns: 2 });

  clips.forEach((clip, i) => console.log(`${i + 1}  ${clip.name}: ${looks[clip.src] ? `red x${looks[clip.src].gain[0]}, green x${looks[clip.src].gain[1]}, blue x${looks[clip.src].gain[2]}` : "stays, the others follow it"}`));
  console.log(`Saved ${relative(file)}\nBefore on the left, after on the right:  ${relative(sheet)}`);
  console.log("Look at it. If a clip is meant to feel different, such as a night among days, take it out of looks.json.");
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await runMain(main);
