#!/usr/bin/env node
/**
 * Measures how a reference video is built, so its pacing can be borrowed and its footage left alone.
 * It works on a file, and writes:
 *  - study.md, study.json   length, shots, movement, opening, sound, tempo, colors
 *  - shots-N.png            one picture per shot, more for long ones
 *  - opening.png            the first 3 seconds, every half second
 *  - changes-N.png          one row per change that is not a plain cut, to see what it is
 *
 * Usage:
 *   pnpm study:video <video file> [--out <dir>]
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { measureSound, readGrid, readPictures, runs, writeSheet } from "./lib/frames.mjs";
import { ROOT, StudioError, parseArgs, quote, runMain, widenPath } from "./lib/studio.mjs";

const USAGE = "Usage: pnpm study:video <video file> [--out <dir>]";
const MAX_SECONDS = 180;
/** The studio wants the product on screen by then. */
const OPENING_SECONDS = 3;
/** Enough for a fast 90 second film. More would only fill the agent's context. */
const MAX_SHOT_PICTURES = 100;
const MAX_CHANGE_ROWS = 24;

const round = (n, digits = 2) => Number(n.toFixed(digits));
const clock = (n) => `${n.toFixed(1)}s`;
/** A length. One decimal would turn a shot of one frame into 0.0. */
const span = (n) => `${n.toFixed(n < 1 ? 2 : 1)}s`;
const percent = (n) => `${round(n * 100, n < 0.01 ? 1 : 0)}%`;
const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
};

// ---------------------------------------------------------------- Read the file

function probe(file) {
  let info;
  try {
    info = JSON.parse(
      execFileSync(
        "ffprobe",
        ["-v", "error", "-show_entries", "stream=codec_type,width,height,r_frame_rate,avg_frame_rate,color_transfer:stream_disposition=attached_pic:stream_side_data=rotation:format=duration", "-of", "json", file],
        { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
      ),
    );
  } catch (error) {
    if (error.code === "ENOENT") throw new StudioError("ffprobe was not found. Install ffmpeg: https://ffmpeg.org/download.html");
    throw new StudioError(`${path.basename(file)} is not a video ffmpeg can read.`);
  }
  // The cover of a song is also a video stream, with one frame.
  const video = info.streams.find((stream) => stream.codec_type === "video" && !stream.disposition?.attached_pic);
  if (!video) throw new StudioError(`${path.basename(file)} has no picture in it, only sound.`);
  const seconds = Number(info.format.duration);
  if (!(seconds > 0)) throw new StudioError(`${path.basename(file)} is a picture, not a video.`);
  if (seconds > MAX_SECONDS) {
    throw new StudioError(
      `${path.basename(file)} is ${Math.round(seconds)} seconds long, and this studies up to ${MAX_SECONDS}. Cut out the part you mean first, here the first minute: ffmpeg -ss 0 -t 60 -i ${quote(file)} part.mp4`,
    );
  }
  // Phones store upright video on its side, with a note to turn it.
  const turned = Math.abs(video.side_data_list?.find((data) => data.rotation)?.rotation ?? 0) % 180 === 90;
  const rate = (text) => text.split("/").reduce((a, b) => a / b);
  const steady = rate(video.r_frame_rate);
  return {
    width: turned ? video.height : video.width,
    height: turned ? video.width : video.height,
    // Recordings with a varying frame rate claim odd ones, like 1000. Their average is what is seen.
    rate: steady <= 60 ? video.r_frame_rate : String(Math.min(60, Math.round(rate(video.avg_frame_rate)) || 30)),
    hdr: ["smpte2084", "arib-std-b67"].includes(video.color_transfer),
  };
}

/** The whole film as small color grids: about 15 px per cell at 1080p, so different words on the same card still differ. */
function readFilm(file) {
  const { width, height, rate, hdr } = probe(file);
  const scale = 128 / Math.max(width, height);
  const cols = Math.max(1, Math.round(width * scale));
  const rows = Math.max(1, Math.round(height * scale));
  // An even frame rate, so frame numbers are times even when the file's own rate varies.
  const before = `fps=${rate},`;
  const grid = readGrid(file, { width: cols, height: rows, pixels: "rgb24", before });
  const cells = cols * rows;
  const total = Math.floor(grid.length / (cells * 3));
  if (total < 2) throw new StudioError(`${path.basename(file)} has fewer than two frames.`);
  const fps = rate.split("/").reduce((a, b) => a / b);

  // Cells with an edge in them hold what is in the picture. The rest is background.
  const detail = new Uint8Array(total * cells);
  const empty = new Array(total).fill(true);
  for (let f = 0; f < total; f++) {
    for (let i = 0; i < cells; i++) {
      const at = (f * cells + i) * 3;
      let step = 0;
      for (let c = 0; c < 3; c++) {
        if ((i + 1) % cols) step = Math.max(step, Math.abs(grid[at + c] - grid[at + c + 3]));
        if (i + cols < cells) step = Math.max(step, Math.abs(grid[at + c] - grid[at + c + cols * 3]));
      }
      if (step > 8) {
        detail[f * cells + i] = 1;
        empty[f] = false;
      }
    }
  }
  return { file, width, height, hdr, before, grid, cells, total, fps, detail, empty, frames: (sec) => Math.max(1, Math.round(sec * fps)) };
}

/**
 * How different two frames are. `mean` is the average change per cell (0-255), `replaced` the
 * share of what was in either picture that is now something else, `moved` the share of all cells
 * that changed enough to see.
 */
function compare({ grid, cells, detail }, a, b) {
  let sum = 0;
  let moved = 0;
  let content = 0;
  let replaced = 0;
  for (let i = 0; i < cells; i++) {
    const p = (a * cells + i) * 3;
    const q = (b * cells + i) * 3;
    const change = (Math.abs(grid[p] - grid[q]) + Math.abs(grid[p + 1] - grid[q + 1]) + Math.abs(grid[p + 2] - grid[q + 2])) / 3;
    sum += change;
    if (change > 10) moved++;
    if (detail[a * cells + i] || detail[b * cells + i]) {
      content++;
      if (change > 10) replaced++;
    }
  }
  return { mean: sum / cells, moved: moved / cells, replaced: content > cells * 0.01 ? replaced / content : 0 };
}

// ---------------------------------------------------------------- Find the changes

/** Frames where the picture is swapped at once. */
function findCuts(film, motion) {
  const { total, frames } = film;
  const near = frames(0.2);
  const around = (from, to) => motion.slice(Math.max(1, from), Math.min(total, to + 1)).sort((a, b) => b - a);
  const cuts = [];
  for (let f = 1; f < total; f++) {
    if (motion[f] < 1.5) continue;
    const { replaced } = compare(film, f - 1, f);
    if (replaced < 0.62) continue; // something popped up, but most of the picture stayed
    // A cut stands out from the frames around it. The third highest, so two other cuts close by don't hide it.
    const before = around(f - near, f - 1);
    const after = around(f + 1, f + near);
    const others = [...before, ...after].sort((a, b) => b - a)[2] ?? 0;
    const calmSide = Math.min(before[1] ?? 0, after[1] ?? 0);
    const alone = motion[f] >= 2.5 * (others + 0.3) && motion[f] >= 5 * (calmSide + 0.3);
    // In a burst of pictures every second or third frame is a cut, with a still frame on both sides.
    const beside = Math.max(Math.min(...motion.slice(Math.max(1, f - 2), f)), Math.min(...motion.slice(f + 1, f + 3)));
    const inBurst = replaced >= 0.8 && motion[f] >= 2.5 * (beside + 0.3);
    // A picture that is on screen for one frame is a jolt, not a shot.
    if ((alone || inBurst) && cuts.at(-1) !== f - 1) cuts.push(f);
  }
  // A flash also swaps the picture, but gives the same one back.
  return cuts.filter((f, i) => compare(film, f - 1, Math.min(f + frames(0.3), (cuts[i + 1] ?? total) - 1)).replaced >= 0.5);
}

/** 0 when the middle frame is an even blend of the two others, as in a dissolve. Movement gives 0.5 and more. */
function blendError({ grid, cells }, a, middle, b) {
  const size = cells * 3;
  let error = 0;
  let change = 0;
  for (let i = 0; i < size; i++) {
    const p = grid[a * size + i];
    const q = grid[b * size + i];
    error += Math.abs(grid[middle * size + i] - (p + q) / 2);
    change += Math.abs(p - q);
  }
  return change ? error / change : 1;
}

/** Changes that take several frames: the picture before and after differ far more than the picture usually does in that time. */
function findSlowChanges(film, cuts) {
  const { total, frames } = film;
  const found = [];
  const edges = [0, ...cuts, total];
  edges.slice(0, -1).forEach((first, i) => {
    const last = edges[i + 1] - 1;
    for (const sec of [0.1, 0.2, 0.4, 0.7]) {
      const half = frames(sec);
      for (let f = first + 2 * half; f <= last - 2 * half; f++) {
        const [a, b] = [f - half, f + half];
        const { mean, replaced } = compare(film, a, b);
        if (mean < 2.5 || replaced < 0.6) continue;
        const usual = Math.max(compare(film, Math.max(first, a - 2 * half), a).mean, compare(film, b, Math.min(last, b + 2 * half)).mean);
        const score = mean / (usual + 0.7);
        if (score < 1.3) continue;
        const blend = blendError(film, a, f, b);
        const kind = blend <= 0.3 ? "dissolve" : "move";
        // A blend or a smear in the middle is a sign of its own, so less difference is enough.
        const needed = kind === "dissolve" ? 1.3 : blend >= 0.75 ? 2 : 2.5;
        if (score >= needed) found.push({ kind, frame: f, from: a, to: b, strength: score / needed });
      }
    }
  });
  const kept = [];
  for (const change of found.sort((a, b) => b.strength - a.strength)) {
    if (kept.every((other) => change.to < other.from || change.from > other.to)) kept.push(change);
  }
  return kept;
}

function findChanges(film) {
  const { total, frames, empty } = film;
  const motion = Array.from({ length: total }, (_, f) => (f === 0 ? 0 : compare(film, f - 1, f).mean));
  const cuts = findCuts(film, motion);
  let changes = [...cuts.map((f) => ({ kind: "cut", frame: f, from: f - 1, to: f })), ...findSlowChanges(film, cuts)];
  // Out to an empty screen and in again is one change, not two or three.
  const reach = frames(0.4);
  for (const { from, to } of runs(empty, 1)) {
    changes = changes.filter((change) => change.to < from - reach || change.from > to + reach);
    if (from > 0 && to < total - 1) changes.push({ kind: "empty", frame: to + 1, from: from - 1, to: to + 1 });
  }
  return changes.sort((a, b) => a.frame - b.frame);
}

// ---------------------------------------------------------------- Movement, sound, colors

/** Stretches where nothing moves. Compared over half a second, so a slow push counts as movement. */
function findHolds(film) {
  const { total, frames } = film;
  const window = frames(0.5);
  const still = Array.from({ length: total }, (_, f) => f >= window && compare(film, f - window, f).moved < 0.0005);
  return runs(still, 1, window);
}

/** Tempo and beats from the studio's own beat finder, or null when the loud moments don't keep a steady time. */
function findBeats(file) {
  const temp = path.join(os.tmpdir(), `launch-studio-beats-${process.pid}.json`);
  const analyze = (...options) => {
    execFileSync(process.execPath, [path.join(ROOT, "scripts/audio/beats.mjs"), file, "--out", temp, ...options], { stdio: "ignore" });
    return JSON.parse(fs.readFileSync(temp, "utf8"));
  };
  try {
    const { bpm: guess, hits } = analyze();
    if (hits.length < 8) return null;
    // It always names a tempo, also for speech, and to the nearest 1%. Try the tempos around it:
    // `steady` is 1 when every hit falls on the same half-beat grid and near 0 when they fall anywhere.
    let best = { steady: 0 };
    for (let bpm = guess * 0.985; bpm <= guess * 1.015; bpm += guess * 0.00025) {
      const angles = hits.map(({ sec }) => (2 * Math.PI * sec * bpm) / 30);
      const sum = (wave) => angles.reduce((total, angle) => total + wave(angle), 0);
      const steady = Math.hypot(sum(Math.cos), sum(Math.sin)) / hits.length;
      if (steady > best.steady) best = { steady, bpm };
    }
    if (best.steady < 0.6) return null;
    return { bpm: round(best.bpm, 1), steady: round(best.steady), beats: analyze("--bpm", best.bpm.toFixed(3)).beats.map(({ sec }) => sec) };
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

function studySound(film, seconds) {
  const sound = measureSound(film.file, { minSilence: 0.4 });
  if (!sound) return null;
  const silences = sound.silences.map(({ end, length }) => ({ startSec: round(Math.max(0, end - length)), lengthSec: round(length) }));
  // Encoders shift the sound by a few hundredths, and the sound track rarely ends with the picture.
  const opening = silences.find(({ startSec }) => startSec < 0.1);
  const ending = silences.find(({ startSec, lengthSec }) => startSec + lengthSec > seconds - 0.5);
  return {
    lufs: sound.lufs,
    truePeak: sound.truePeak,
    startsAtSec: opening?.lengthSec ?? 0,
    endsAtSec: ending?.startSec ?? round(seconds),
    silences: silences.filter((silence) => silence !== opening && silence !== ending),
    tempo: findBeats(film.file),
  };
}

/** The colors that fill the most screen time, plus the strongest accent when it is small. */
function findColors({ grid, cells, total, frames }) {
  const bins = new Map();
  let counted = 0;
  for (let f = 0; f < total; f += frames(0.5)) {
    for (let i = 0; i < cells; i++) {
      const at = (f * cells + i) * 3;
      const key = ((grid[at] >> 4) << 8) | ((grid[at + 1] >> 4) << 4) | (grid[at + 2] >> 4);
      const bin = bins.get(key) ?? { count: 0, sum: [0, 0, 0] };
      bin.count++;
      for (let c = 0; c < 3; c++) bin.sum[c] += grid[at + c];
      bins.set(key, bin);
      counted++;
    }
  }
  const groups = [];
  for (const { count, sum } of [...bins.values()].sort((a, b) => b.count - a.count)) {
    const rgb = sum.map((value) => value / count);
    const close = groups.find((group) => Math.hypot(...group.rgb.map((value, c) => value - rgb[c])) < 48);
    if (close) close.count += count;
    else groups.push({ rgb, count });
  }
  const colors = groups.map(({ rgb, count }) => ({
    hex: `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`,
    share: round(count / counted, 3),
    vivid: Math.max(...rgb) - Math.min(...rgb),
  }));
  const top = colors.sort((a, b) => b.share - a.share).slice(0, 5);
  const accent = colors.filter(({ share }) => share >= 0.003).sort((a, b) => b.vivid - a.vivid)[0];
  return [...top, ...(accent && !top.includes(accent) ? [accent] : [])].map(({ hex, share }) => ({ hex, share }));
}

// ---------------------------------------------------------------- Pictures

function drawPictures(film, outDir, shots, changes) {
  const { file, width, height, before, total, fps, frames } = film;
  const portrait = height > width;
  const sized = (long) => {
    const short = Math.max(2, Math.round((long * Math.min(width, height)) / Math.max(width, height) / 2) * 2);
    return portrait ? { width: short, height: long } : { width: long, height: short };
  };
  const written = [];
  const draw = (list, size, columns, perSheet, name) => {
    const wanted = [...new Set(list.map(({ frame }) => frame))].sort((a, b) => a - b);
    const pictures = new Map(readPictures(file, wanted, { ...size, before }).map((picture, i) => [wanted[i], picture]));
    const cells = list.map(({ frame, label }) => ({ picture: pictures.get(frame), label }));
    for (let i = 0; i < cells.length; i += perSheet) {
      written.push(writeSheet(path.join(outDir, name(i / perSheet + 1)), cells.slice(i, i + perSheet), { ...size, columns }));
    }
  };

  // One picture from the middle of each shot, and one about every 2.5 s of a long one.
  const inShots = shots.flatMap(({ index, from, to }) => {
    const count = Math.max(1, Math.round((to - from + 1) / fps / 2.5));
    return Array.from({ length: count }, (_, i) => from + Math.floor(((i + 0.5) * (to - from + 1)) / count)).map((frame) => ({ frame, label: `s${index} ${clock(frame / fps)}` }));
  });
  const every = Math.ceil(inShots.length / MAX_SHOT_PICTURES);
  draw(inShots.filter((_, i) => i % every === 0), sized(480), portrait ? 7 : 4, portrait ? 21 : 20, (n) => `shots-${n}.png`);

  const step = frames(0.5); // as in audit.mjs, so both read the same way
  const opening = Array.from({ length: Math.floor((OPENING_SECONDS * fps) / step) + 1 }, (_, i) => i * step).filter((frame) => frame < total);
  draw(opening.map((frame) => ({ frame, label: `f${frame} ${clock(frame / fps)}` })), sized(480), portrait ? 8 : 4, 32, () => "opening.png");

  const slow = changes.filter(({ kind }) => kind !== "cut");
  const strips = slow.slice(0, MAX_CHANGE_ROWS).flatMap(({ from, to }) => {
    // A little before and after, so a row starts and ends on a picture that has settled.
    const first = Math.max(0, from - frames(0.1));
    const last = Math.min(total - 1, to + frames(0.1));
    return Array.from({ length: 8 }, (_, i) => Math.round(first + ((last - first) * i) / 7)).map((frame) => ({ frame, label: (frame / fps).toFixed(2) }));
  });
  if (strips.length) draw(strips, sized(240), 8, 64, (n) => `changes-${n}.png`);

  const notes = [];
  if (every > 1) notes.push(`There are too many shots to draw them all: shots-N.png shows one picture in ${every}.`);
  if (slow.length > MAX_CHANGE_ROWS) notes.push(`changes-N.png shows the first ${MAX_CHANGE_ROWS} of ${slow.length} changes that are not cuts.`);
  return { written, notes };
}

// ---------------------------------------------------------------- Report

const KINDS = { start: "", cut: "cut", dissolve: "dissolve or fade", empty: "through an empty screen", move: "fast move" };

function report(study) {
  const { video, shots, changes, pace, movement, opening, sound, colors, pictures, notes } = study;
  const count = (kind) => changes.filter((change) => change.kind === kind).length;
  const times = (list) => list.map(({ startSec, lengthSec }) => `${clock(startSec)} for ${span(lengthSec)}`).join(", ") || "none";
  const lines = [
    `# Study of ${video.file}`,
    "",
    "Numbers measured from the file. They don't say what is in the picture: open every picture listed at the end.",
    "",
    `- **Film:** ${clock(video.seconds)}, ${video.width}x${video.height}, ${video.fps} fps`,
    `- **Changes (estimate):** ${changes.length}. Cuts: ${count("cut")}. Dissolves or fades: ${count("dissolve")}. Through an empty screen: ${count("empty")}. Fast moves: ${count("move")}`,
    `- **Shots (estimate):** ${shots.length}. Middle length ${span(pace.medianSec)}, shortest ${span(pace.shortestSec)}, longest ${span(pace.longestSec)}, last ${span(pace.lastSec)}`,
    `- **Shot lengths in order:** ${shots.map(({ lengthSec }) => round(lengthSec, lengthSec < 1 ? 2 : 1)).join(", ")}`,
    ...(pace.bursts.length
      ? [`- **Bursts of very short shots:** ${pace.bursts.map((burst) => `${burst.shots} from ${clock(burst.startSec)} to ${clock(burst.endSec)}`).join(", ")}. The middle and the shortest length leave them out`]
      : []),
    `- **Movement:** something moves ${percent(movement.movingShare)} of the time. Holds still for 1 s or more at: ${times(movement.holds)}`,
    `- **First ${OPENING_SECONDS} seconds:** changes: ${opening.changes}. The first change in the film ${opening.firstChangeSec === null ? "was not found" : `is at ${clock(opening.firstChangeSec)}`}. Something moves ${percent(opening.movingShare)} of the time. The first frame is ${opening.startsEmpty ? "empty" : "not empty"}`,
  ];
  if (!sound) lines.push("- **Sound:** silent");
  else {
    lines.push(`- **Sound:** ${sound.lufs} LUFS, true peak ${sound.truePeak} dBTP. Heard from ${clock(sound.startsAtSec)} to ${clock(sound.endsAtSec)}. Silences in between: ${times(sound.silences)}`);
    if (!sound.tempo) lines.push("- **Tempo:** no steady beat found. That is normal under a voice, so listen for one");
    else {
      const { bpm, beatMs, changeToBeatMs } = sound.tempo;
      const distance = changeToBeatMs === null ? "" : `. From a change to the nearest beat: ${changeToBeatMs} ms (the median; a slow change is timed at its middle)`;
      lines.push(`- **Tempo (estimate):** ${bpm} BPM, so a beat is ${beatMs} ms and a bar of 4 beats ${round(240 / bpm)} s${distance}`);
    }
  }
  lines.push(`- **Colors by screen time:** ${colors.map(({ hex, share }) => `${hex} ${percent(share)}`).join(", ")}`, "", "What to trust:", ...notes.map((note) => `- ${note}`));

  const beats = sound?.tempo ? sound.tempo.bpm / 60 : null;
  const table = [
    "",
    "## Shots",
    "",
    `| Shot | Starts | Length |${beats ? " Beats |" : ""} Opens with | Moves |`,
    `|---|---|---|${beats ? "---|" : ""}---|---|`,
    ...shots.map((shot) => `| s${shot.index} | ${shot.startSec.toFixed(2)}s | ${shot.lengthSec.toFixed(2)}s |${beats ? ` ${round(shot.lengthSec * beats, 1)} |` : ""} ${KINDS[shot.opensWith]} | ${percent(shot.movingShare)} |`),
  ];
  const list = ["", "Pictures:", ...pictures.map((name) => `- ${name}`)];
  return { summary: lines.join("\n"), full: `${[...lines, ...table, ...list].join("\n")}\n` };
}

function study(file) {
  const film = readFilm(file);
  const { total, fps, empty } = film;
  const at = (frame) => round(frame / fps);
  const changes = findChanges(film);
  const holds = findHolds(film);
  const moving = (from, to) => {
    const still = holds.reduce((sum, hold) => sum + Math.max(0, Math.min(to, hold.to) - Math.max(from, hold.from) + 1), 0);
    return round(1 - still / (to - from + 1));
  };
  const shots = [{ kind: "start", frame: 0 }, ...changes].map(({ kind, frame }, i) => {
    const to = (changes[i]?.frame ?? total) - 1;
    return { index: i + 1, from: frame, to, startSec: at(frame), lengthSec: at(to - frame + 1), opensWith: kind, movingShare: moving(frame, to) };
  });
  // Pictures that flash by are one effect. Counted as shots, they would hide the pace of the rest.
  const bursts = runs(shots.map(({ lengthSec }) => lengthSec < 0.25), 4);
  const paced = shots.filter((_, i) => !bursts.some(({ from, to }) => i >= from && i <= to));
  const lengths = (paced.length ? paced : shots).map(({ lengthSec }) => lengthSec);
  const openingEnd = Math.min(total, film.frames(OPENING_SECONDS)) - 1;

  const sound = studySound(film, total / fps);
  if (sound?.tempo) {
    const { beats, ...tempo } = sound.tempo;
    const distances = changes.map(({ frame }) => Math.min(...beats.map((beat) => Math.abs(beat - frame / fps))));
    sound.tempo = { ...tempo, beatMs: Math.round(60000 / tempo.bpm), changeToBeatMs: distances.length ? Math.round(median(distances) * 1000) : null };
  }

  const lastFull = empty.lastIndexOf(false);
  const notes = [
    "Cuts are the surest. One between two pictures that look alike, or inside fast action, can be missed. One object that jumps on a plain background can be counted as a cut.",
    "A dissolve or a whip-pan can be missed or counted twice. A fast move may be a new scene, a quick zoom, or something big crossing the picture: changes-N.png shows which.",
    "A morph that never stops, or a new picture in every frame, has no edge to find. So a long shot can hold more than one scene: shots-N.png shows a picture of it about every 2.5 s.",
  ];
  if (fps < 20) notes.push(`At ${round(fps)} frames per second quick movement looks like cuts, so expect too many of them here.`);
  if (lastFull < total - 1) notes.push(`The film ends on an empty screen from ${clock((lastFull + 1) / fps)}, counted in the last shot.`);
  if (film.hdr) notes.push("This is an HDR file. Its colors look washed out here, in the numbers and in the pictures.");

  return {
    film,
    shots,
    changes,
    result: {
      video: { file: path.basename(file), seconds: at(total), width: film.width, height: film.height, fps: round(fps) },
      pace: { medianSec: round(median(lengths)), shortestSec: Math.min(...lengths), longestSec: Math.max(...lengths), lastSec: shots.at(-1).lengthSec, bursts: bursts.map(({ from, to }) => ({ startSec: shots[from].startSec, endSec: at(shots[to].to + 1), shots: to - from + 1 })) },
      changes: changes.map(({ kind, frame, from, to }) => ({ kind, sec: at(frame), fromSec: at(from), toSec: at(to) })),
      shots: shots.map(({ from, to, ...shot }) => shot),
      movement: { movingShare: moving(0, total - 1), holds: holds.filter(({ from, to }) => to - from + 1 >= fps).map(({ from, to }) => ({ startSec: at(from), lengthSec: at(to - from + 1) })) },
      opening: { startsEmpty: empty[0], firstChangeSec: changes[0] ? at(changes[0].frame) : null, changes: changes.filter(({ frame }) => frame <= openingEnd).length, movingShare: moving(0, openingEnd) },
      sound,
      colors: findColors(film),
      notes,
    },
  };
}

await runMain(async () => {
  widenPath();
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const [asked, ...extra] = positional;
  if (!asked) throw new StudioError(USAGE);
  if (/^https?:\/\//i.test(asked)) throw new StudioError("This works on a video file, not on a link. Ask the person for the file, or for a screen recording of the part they mean.");
  if (extra.length) throw new StudioError(`One video at a time. If the path has spaces, put it in quotes.\n${USAGE}`);
  if (flags.out === true || Array.isArray(flags.out)) throw new StudioError(USAGE);
  const file = path.resolve(asked);
  if (!fs.existsSync(file)) throw new StudioError(`No file at ${file}.`);
  if (fs.statSync(file).isDirectory()) throw new StudioError(`${file} is a folder. Give one video file.`);

  const name = path.parse(file).name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "video";
  const outDir = flags.out ? path.resolve(flags.out) : path.join(ROOT, "out/study", name);

  const { film, shots, changes, result } = study(file);
  fs.mkdirSync(outDir, { recursive: true });
  for (const old of fs.readdirSync(outDir)) {
    if (/^(shots-\d+|changes-\d+|opening)\.png$|^study\.(md|json)$/.test(old)) fs.rmSync(path.join(outDir, old));
  }
  const { written, notes } = drawPictures(film, outDir, shots, changes);
  result.notes.push(...notes);
  result.pictures = written.map((picture) => path.basename(picture));

  const { summary, full } = report(result);
  fs.writeFileSync(path.join(outDir, "study.json"), `${JSON.stringify(result, null, 2)}\n`);
  fs.writeFileSync(path.join(outDir, "study.md"), full);
  console.log(`${summary}\n\nEvery shot with its time: ${path.join(outDir, "study.md")}\n\nLook at every picture:`);
  for (const picture of written) console.log(`  ${picture}`);
});
