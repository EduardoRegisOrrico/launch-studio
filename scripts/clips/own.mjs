#!/usr/bin/env node
/**
 * Brings in clips that somebody filmed. A phone films in HDR, turned on its side, at a rate that wanders, and
 * writes the place into the file. The copy that comes out has normal colors, stands upright, runs at one rate and
 * says nothing about the place. The original is only read.
 *
 * Usage:
 *   pnpm clip:own --from <file> --video <project>/<slug> [--name <clip>] [--start 12] [--end 20] [--fps 30] [--voice] [--clean] [--force]
 *     --from     again for each file, when there are more
 *     --start    seconds of the file, to take only a part of it
 *     --fps      24, 25 or 30, whatever fits, unless you say so. A clip filmed at 60 or more and brought in with --fps 60
 *                can play at half speed and still move smoothly
 *     --voice    somebody speaks in it: brings the voice to one level
 *     --clean    takes out the noise behind the voice too, such as a fan or a street. `--clean 40` takes out more than 24 dB
 */
import fs from "node:fs";
import path from "node:path";
import { ffmpeg } from "../lib/ffmpeg.mjs";
import { readGrid, readPictures, writeSheet } from "../lib/frames.mjs";
import { stutters } from "../lib/motion.mjs";
import { ROOT, StudioError, parseArgs, relative, runMain } from "../lib/studio.mjs";
import { CLEAN_BY, cleanVoice } from "../voice/clean.mjs";
import { assertFree, clipPaths, inspect } from "./library.mjs";

/** The rate of the film, or the one that drops every second picture of a faster clip evenly */
const fitting = (fps) => (fps > 40 ? fitting(fps / 2) : [24, 25, 30].reduce((best, rate) => (Math.abs(rate - fps) < Math.abs(best - fps) ? rate : best)));

/** HDR as a phone (HLG) or a camera (PQ) writes it. White paper stays white, and only what is brighter is pressed together. */
const HDR = new Set(["arib-std-b67", "smpte2084"]);
const TO_NORMAL = "zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=mobius:param=0.55:peak=5:desat=0,zscale=t=bt709:m=bt709:r=tv";
/** 4K at most. A film in 1080p can then come twice as close, or cut an upright picture out of a wide one. */
const SIZE = "scale='trunc(iw*min(1,3840/max(iw,ih))/2)*2':'trunc(ih*min(1,3840/max(iw,ih))/2)*2'";

/** A clip name out of a file name: "IMG_0412 (1).MOV" is img-0412-1 */
const nameOf = (file) =>
  path
    .parse(file)
    .name.normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "clip";

const seconds = (value, flag) => {
  if (value === undefined) return undefined;
  const number = Number(value);
  if (value === true || !(number >= 0)) throw new StudioError(`--${flag} takes seconds, such as --${flag} 12.5.`);
  return number;
};

/** Pictures of the clip with their seconds, so that whoever cuts it knows what is in it */
function look(paths, { width, height, fps, durationSec }, label) {
  const count = Math.min(16, Math.max(4, Math.ceil(durationSec)));
  const frames = [...new Set(Array.from({ length: count }, (_, i) => Math.floor(((i + 0.5) / count) * durationSec * fps)))];
  const wide = width >= height;
  const size = { width: wide ? 400 : 226, height: Math.round(((wide ? 400 : 226) * height) / width / 2) * 2 };
  const file = path.join(ROOT, "out/own", `${label}.png`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const cells = readPictures(paths.file, frames, size).map((picture, i) => ({ picture, label: `${(frames[i] / fps).toFixed(1)}s` }));
  return writeSheet(file, cells, { ...size, columns: wide ? 4 : 8 });
}

/** The speed at which every picture of a clip is on one frame of a film of 30 a second. Any other speed shows some of them longer. */
function speeds(file, { fps, width, height }) {
  const size = { width: 64, height: Math.max(1, Math.round((64 * height) / width)) };
  const even = (pictures) => Number((30 / pictures).toFixed(2));
  const lines = fps < 30 ? [`It has ${fps} pictures a second. In a film of 30 it moves evenly at speed: ${even(fps)}, and stutters at 1.`] : [];
  for (const { from, to, pictures } of stutters(readGrid(file, size), size.width * size.height, fps)) {
    lines.push(`From ${(from / fps).toFixed(1)} to ${(to / fps).toFixed(1)}s it holds only ${pictures} pictures a second, and repeats them. There, use speed: ${even(pictures)}.`);
  }
  return lines;
}

async function bring(from, { video, name, start, end, fps: asked, voice, clean, force }) {
  const paths = clipPaths(video, name, "own");
  assertFree(paths, force);
  if (!fs.existsSync(from)) throw new StudioError(`No file at ${from}.`);
  const source = inspect(from);
  const until = Math.min(end ?? Number.POSITIVE_INFINITY, source.facts.durationSec);
  const first = start ?? 0;
  // A file that says 8.004 s has no picture left at second 8.
  if (!(until - first >= 0.1)) throw new StudioError(`${path.basename(from)} is ${source.facts.durationSec} s long, so there is nothing from ${first} to ${end ?? "the end"}.`);
  const fps = asked ?? fitting(source.averageFps);
  const hdr = HDR.has(source.transfer);

  fs.mkdirSync(paths.dir, { recursive: true });
  const temp = path.join(paths.dir, `${name}.part.mp4`);
  const sound = path.join(paths.dir, `${name}.part.wav`);
  try {
    const cleaned = clean && source.facts.audio;
    if (cleaned) await cleanVoice(from, sound, { by: clean, from: first, length: until - first, picture: true });
    await ffmpeg([
      ...["-ss", String(first), "-t", String(until - first), "-i", path.resolve(from), ...(cleaned ? ["-i", sound] : [])],
      ...["-map", "0:v:0", "-map", cleaned ? "1:a:0" : "0:a:0?", "-map_metadata", "-1", "-map_chapters", "-1"],
      ...["-vf", [SIZE, ...(hdr ? [TO_NORMAL] : []), "format=yuv420p"].join(","), "-r", String(fps)],
      // A key picture every half second: the film asks for single pictures, and each one starts from a key.
      ...["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-g", String(Math.round(fps / 2))],
      ...(hdr ? ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"] : []),
      ...(voice ? ["-af", "loudnorm=I=-18:TP=-2:LRA=9"] : []),
      ...["-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart", temp],
    ]);
    const { facts } = inspect(temp);
    fs.renameSync(temp, paths.file);
    fs.writeFileSync(paths.meta, `${JSON.stringify({ kind: "own", file: path.basename(from), from: first, to: Number(until.toFixed(3)), addedAt: new Date().toISOString().slice(0, 10), ...facts }, null, 2)}\n`);
    const changed = [hdr && "HDR to normal colors", Math.abs(source.averageFps - fps) > 0.1 && `${source.averageFps} to ${fps} fps`, cleaned && "noise taken out", voice && "voice brought to one level"].filter(Boolean);
    const lines = [
      `Saved ${relative(paths.file)}: ${facts.width}x${facts.height}, ${facts.fps} fps, ${facts.durationSec}s${facts.audio ? ", has sound" : ", silent"}${changed.length ? ` (${changed.join(", ")})` : ""}`,
      `Look at it:  ${relative(look(paths, facts, `${video.replace("/", "-")}-${name}`))}`,
      `Use:  { src: "${paths.source}", what: "...", from: 0, to: 3, in: 0 }`,
    ];
    lines.push(...speeds(paths.file, facts));
    if (source.averageFps > 45 && fps <= 30) lines.push("It was filmed fast enough for slow motion. For that, bring it in with --fps 60 --force and use speed: 0.5.");
    if (Math.min(facts.width, facts.height) < 1080) lines.push("Note: smaller than 1080p, so it looks soft at full frame.");
    return lines.join("\n");
  } finally {
    for (const file of [temp, sound]) fs.rmSync(file, { force: true });
  }
}

await runMain(async () => {
  const { flags } = parseArgs(process.argv.slice(2));
  const files = [flags.from ?? []].flat();
  if (!files.length || files.includes(true) || typeof flags.video !== "string") throw new StudioError("Usage: pnpm clip:own --from <file> --video <project>/<slug> [--name <clip>] [--start 12] [--end 20] [--fps 30] [--voice] [--clean] [--force]");
  if (files.length > 1 && (flags.name || flags.start || flags.end)) throw new StudioError("--name, --start and --end are for one file. Bring these in one at a time.");
  const fps = flags.fps === undefined ? undefined : Number(flags.fps);
  if (fps !== undefined && !(fps >= 1 && fps <= 240)) throw new StudioError("--fps goes from 1 to 240.");
  for (const file of files) {
    console.log(await bring(file, { video: flags.video, name: flags.name ?? nameOf(file), start: seconds(flags.start, "start"), end: seconds(flags.end, "end"), fps, voice: Boolean(flags.voice || flags.clean), clean: flags.clean && (flags.clean === true ? CLEAN_BY : Number(flags.clean)), force: Boolean(flags.force) }));
  }
});
