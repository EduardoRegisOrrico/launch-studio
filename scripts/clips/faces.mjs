#!/usr/bin/env node
/**
 * Finds where the faces are in the clips of one video, so that captions stay off them. It writes faces.json, next to
 * the video's code, for `<SyncedCaptions avoid={...} />`, and says which `focus` keeps the face in both formats.
 * It runs on this computer and no picture leaves it. It finds faces, and can't tell whose they are.
 *
 * Usage:
 *   pnpm clip:faces --video <project>/<slug>
 *
 * The first use downloads the model, 0.2 MB: YuNet by Shiqi Yu (MIT).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchOnce } from "../lib/fetched.mjs";
import { readPictures, writeSheet } from "../lib/frames.mjs";
import { readModel, runModel } from "../lib/onnx.mjs";
import { ROOT, StudioError, findVideo, parseArgs, relative, runMain } from "../lib/studio.mjs";
import { clipsOf, inspect } from "./library.mjs";

export const FACE_MODEL = {
  url: "https://huggingface.co/opencv/face_detection_yunet/resolve/3cc26e7f1014a5ee5d74a42acee58bafc9d0a310/face_detection_yunet_2023mar.onnx",
  sha256: "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4",
};
/** Seconds between two looks at a clip */
const EVERY = 0.5;
/** From this score on it may be a face, and from the second one it is. A face that looks at the camera has about 0.9. */
const MAYBE = 0.7;
const SURE = 0.85;
const round = (x) => Math.round(x * 1000) / 1000;

/** How much two boxes share, from 0 to 1 */
const shared = (a, b) => {
  const wide = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const high = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  const both = Math.max(0, wide) * Math.max(0, high);
  return both / (a.w * a.h + b.w * b.h - both);
};

/** The boxes in what the model says, surest first: [x, y, width, height, how sure], from 0 to 1. One face gives many boxes, and one stays. */
export function facesIn(said, { width, height }) {
  const found = [];
  for (const step of [8, 16, 32]) {
    const columns = width / step;
    const [sure, there, box] = ["cls", "obj", "bbox"].map((name) => said[`${name}_${step}`].data);
    for (let i = 0; i < sure.length; i++) {
      const score = Math.sqrt(Math.max(0, sure[i]) * Math.max(0, there[i]));
      if (score < MAYBE) continue;
      const [w, h] = [Math.exp(box[4 * i + 2]) * step, Math.exp(box[4 * i + 3]) * step];
      found.push({ score, w, h, x: ((i % columns) + box[4 * i]) * step - w / 2, y: (Math.floor(i / columns) + box[4 * i + 1]) * step - h / 2 });
    }
  }
  const kept = [];
  for (const face of found.sort((a, b) => b.score - a.score)) if (kept.every((other) => shared(face, other) < 0.3)) kept.push(face);
  return kept.map(({ x, y, w, h, score }) => [x / width, y / height, w / width, h / height, score].map(round));
}

/** A face that isn't sure has to be there in the look before and in the one after too. Rust and shadows rarely are. */
export function steady(looks) {
  const box = ([x, y, w, h]) => ({ x, y, w, h });
  const near = (face, look) => look?.some((other) => shared(box(face), box(other)) > 0.1);
  return looks.map((faces, i) => faces.filter((face) => face[4] >= SURE || (near(face, looks[i - 1]) && near(face, looks[i + 1]))).map((face) => face.slice(0, 4)));
}

/** The model wants blue, green and red as three pictures one after the other. */
function planes(picture) {
  const count = picture.length / 3;
  const data = new Float32Array(picture.length);
  for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) data[c * count + i] = picture[3 * i + 2 - c];
  return data;
}

/** The faces in a picture with red, green and blue for each point. Both sides have to be a multiple of 32. */
export const findFaces = (model, picture, { width, height }) => facesIn(runModel(model, { input: { dims: [1, 3, height, width], data: planes(picture) } }), { width, height });

/** The middle of the largest faces, which is where the picture may not be cut */
export function focusOf(at) {
  const largest = at.flatMap((faces) => (faces.length ? [faces.reduce((a, b) => (b[2] * b[3] > a[2] * a[3] ? b : a))] : []));
  if (!largest.length) return undefined;
  const middle = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
  return { x: Math.round(middle(largest.map(([x, , w]) => x + w / 2)) * 100) / 100, y: Math.round(middle(largest.map(([, y, , h]) => y + h / 2)) * 100) / 100 };
}

/** Draws the boxes on a picture, for the sheet */
function outline(picture, faces, { width, height }) {
  const drawn = Buffer.from(picture);
  for (const [x, y, w, h] of faces) {
    const [left, top, right, bottom] = [x * width, y * height, (x + w) * width, (y + h) * height].map(Math.round);
    for (let r = Math.max(0, top); r <= Math.min(height - 1, bottom); r++)
      for (let c = Math.max(0, left); c <= Math.min(width - 1, right); c++)
        if (Math.min(r - top, bottom - r, c - left, right - c) < 2) drawn.set([255, 80, 20], (r * width + c) * 3);
  }
  return drawn;
}

async function main() {
  const { flags } = parseArgs(process.argv.slice(2));
  const { project, slug } = findVideo(flags.video);
  const clips = clipsOf(flags.video);
  if (!clips.length) throw new StudioError(`${project}/${slug} has no clips yet. Bring them in with pnpm clip:own or pnpm clip:add.`);
  const model = readModel(fs.readFileSync(await fetchOnce(FACE_MODEL.url, path.join(ROOT, ".launch-studio/faces", path.basename(FACE_MODEL.url)), FACE_MODEL.sha256)));

  const tracks = {};
  const cells = [];
  const sheetSize = { width: 320, height: 180 };
  for (const [number, clip] of clips.entries()) {
    const { width, height, fps, durationSec } = inspect(clip.file).facts;
    // Both sides are a multiple of 32, as the model needs them. A face too small for this is too small to matter.
    const scale = 384 / Math.max(width, height);
    const size = { width: Math.max(1, Math.round((width * scale) / 32)) * 32, height: Math.max(1, Math.round((height * scale) / 32)) * 32 };
    const last = Math.max(0, Math.floor(durationSec * fps) - 1);
    const frames = Array.from({ length: Math.floor(last / fps / EVERY) + 1 }, (_, i) => Math.round(i * EVERY * fps));
    const at = steady(readPictures(clip.file, frames, size).map((picture) => findFaces(model, picture, size)));
    const seen = at.filter((faces) => faces.length).length;
    if (seen) tracks[clip.src] = { every: EVERY, ratio: round(width / height), at };
    const focus = focusOf(at);
    console.log(`${number + 1}  ${clip.name}: ${focus ? `faces in ${Math.round((100 * seen) / at.length)}% of it, at most ${Math.max(...at.map((faces) => faces.length))} at once.  focus: { x: ${focus.x}, y: ${focus.y} }` : "no faces"}`);
    // The picture with the most faces, and one from each end
    const most = at.reduce((best, faces, i) => (faces.length > at[best].length ? i : best), 0);
    const own = width >= height ? sheetSize : { width: 100, height: 178 };
    for (const i of new Set([0, most, at.length - 1])) {
      const [picture] = readPictures(clip.file, [frames[i]], own);
      const canvas = Buffer.alloc(sheetSize.width * sheetSize.height * 3, 40);
      const drawn = outline(picture, at[i], own);
      for (let r = 0; r < own.height; r++) drawn.copy(canvas, r * sheetSize.width * 3, r * own.width * 3, (r + 1) * own.width * 3);
      cells.push({ picture: canvas, label: `${number + 1} ${(frames[i] / fps).toFixed(1)}s` });
    }
  }

  const code = path.join(ROOT, "src/projects", project, slug);
  fs.mkdirSync(code, { recursive: true });
  const file = path.join(code, "faces.json");
  fs.writeFileSync(file, `${JSON.stringify(tracks)}\n`);
  const sheet = path.join(ROOT, "out/own", `${project}-${slug}-faces.png`);
  fs.mkdirSync(path.dirname(sheet), { recursive: true });
  writeSheet(sheet, cells, { ...sheetSize, columns: 3 });
  console.log(`Saved ${relative(file)}. Look at what it found:  ${relative(sheet)}`);
  if (Object.keys(tracks).length) console.log('Use:  import faces from "./faces.json";   <SyncedCaptions ... avoid={{ takes, faces }} />');
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await runMain(main);
