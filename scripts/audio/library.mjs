#!/usr/bin/env node
/**
 * The sound library: find a sound, or build the files again from the recordings listed in `sounds.mjs`.
 *
 * Usage: node scripts/audio/library.mjs [words]              Lists sounds whose name or use matches
 *        node scripts/audio/library.mjs --build [names]      Downloads the recordings, and makes the files, the catalog and the page
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { ROOT, StudioError, runMain } from "../lib/studio.mjs";
import { click, decode, prepare, press } from "./recording.mjs";
import { GROUPS, SOUNDS, SOURCES, addressOf } from "./sounds.mjs";
import { RATE, db, loudness, peakSecond, wav } from "./synth.mjs";

const FOLDER = path.join(ROOT, "public/sfx/library");
const DOWNLOADS = path.join(ROOT, "node_modules/.cache/launch-studio-sounds");
const CATALOG = path.join(ROOT, "src/kit/sfx-library.json");
const PAGE = path.join(ROOT, "public/sfx/index.html");
const run = promisify(execFile);

/** A recording is downloaded once and kept. */
async function download(take, file) {
  const { repo, folder } = SOURCES[take.source];
  const kept = path.join(DOWNLOADS, repo, folder, file);
  if (fs.existsSync(kept)) return kept;
  const address = addressOf(take, file);
  for (let attempt = 1; ; attempt++) {
    const answer = await fetch(address).catch((error) => ({ ok: false, status: error.message }));
    if (answer.ok) {
      const bytes = Buffer.from(await answer.arrayBuffer());
      fs.mkdirSync(path.dirname(kept), { recursive: true });
      fs.writeFileSync(`${kept}.part`, bytes);
      fs.renameSync(`${kept}.part`, kept);
      return kept;
    }
    if (attempt === 3) throw new Error(`Could not download ${address}: ${answer.status}`);
    await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
  }
}

async function build(name, index) {
  const { group, takes, one, click: isClick, most, around } = SOUNDS[name];
  const take = takes[index];
  let recording = await decode(await download(take, take.file));
  if (take.then) recording = press(recording, await decode(await download(take, take.then)));
  if (isClick) recording = click(recording);
  const channels = prepare(recording, { one: one || isClick, tight: group === "switches", most, around, designed: SOURCES[take.source].designed, bed: group === "places" });
  const seconds = +(channels[0].length / RATE).toFixed(3);
  const level = db(GROUPS[group].target - loudness(channels));
  if (!(level > 0 && level < 20)) throw new Error(`${name}, take ${index + 1}, is silent or broken: its level came out as ${level}.`);
  // Short sounds are FLAC: exact, and half the size of WAV. Long ones are MP3.
  const long = seconds > 0.6;
  const file = `${group}/${name}-${index + 1}.${long ? "mp3" : "flac"}`;
  fs.mkdirSync(path.join(FOLDER, group), { recursive: true });
  const encode = run("ffmpeg", ["-v", "error", "-y", "-i", "pipe:0", "-map_metadata", "-1", "-fflags", "+bitexact", ...(long ? ["-b:a", channels.length === 1 ? "112k" : "176k"] : ["-compression_level", "12"]), "-flags:a", "+bitexact", path.join(FOLDER, file)]);
  // 14 bits are far below what is heard under music, and make the files a fifth smaller.
  encode.child.stdin.end(wav(channels.map((side) => side.map((x) => Math.round(x * 8191) / 8191.75))));
  await encode;
  return { file, seconds, peak: +peakSecond(channels).toFixed(3), level: +level.toFixed(3) };
}

/** The page also says where each take comes from. */
function page(catalog) {
  const sounds = Object.fromEntries(Object.entries(catalog).map(([name, entry]) => [name, {
    ...entry,
    takes: entry.takes.map((facts, i) => ({ ...facts, from: SOURCES[SOUNDS[name].takes[i].source].credit})),
  }]));
  return fs.readFileSync(path.join(ROOT, "scripts/audio/library.html"), "utf8").replace("/*DATA*/", () => `const GROUPS = ${JSON.stringify(GROUPS)};\nconst SOUNDS = ${JSON.stringify(sounds)};`);
}

async function buildAll(names) {
  const wanted = names.length ? names : Object.keys(SOUNDS);
  const unknown = wanted.find((name) => !Object.hasOwn(SOUNDS, name));
  if (unknown) throw new StudioError(`There is no sound called "${unknown}". The names are in scripts/audio/sounds.mjs.`);
  const jobs = wanted.flatMap((name) => Array.from({ length: SOUNDS[name].takes.length }, (_, take) => [name, take]));
  if (!names.length) fs.rmSync(FOLDER, { recursive: true, force: true });

  const made = {};
  await Promise.all(Array.from({ length: Math.min(jobs.length, Math.max(1, os.availableParallelism() - 4)) }, () => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url));
    const next = () => (jobs.length ? worker.postMessage(jobs.shift()) : worker.terminate().then(resolve));
    worker.on("error", reject);
    worker.on("message", ({ name, take, facts }) => {
      (made[name] ??= [])[take] = facts;
      next();
    });
    next();
  })));

  const before = names.length && fs.existsSync(CATALOG) ? JSON.parse(fs.readFileSync(CATALOG, "utf8")) : {};
  const catalog = {};
  for (const [name, { group, about, play }] of Object.entries(SOUNDS)) {
    const takes = made[name] ?? before[name]?.takes;
    if (takes) catalog[name] = { group, about, play: play ?? GROUPS[group].play, takes };
  }
  const lines = Object.entries(catalog).map(([name, entry]) => `  ${JSON.stringify(name)}: ${JSON.stringify(entry)}`);
  fs.writeFileSync(CATALOG, `{\n${lines.join(",\n")}\n}\n`);
  fs.writeFileSync(PAGE, page(catalog));
  console.log(`Made ${Object.values(made).flat().length} files of ${Object.keys(made).length} sounds in public/sfx/library. Listen to them in public/sfx/index.html.`);
}

function list(words) {
  const catalog = JSON.parse(fs.readFileSync(CATALOG, "utf8"));
  const found = Object.entries(catalog).filter(([name, { group, about }]) => words.every((word) => `${name} ${group} ${about} ${GROUPS[group].about}`.toLowerCase().includes(word.toLowerCase())));
  if (!found.length) throw new StudioError(`No sound matches "${words.join(" ")}". Run it without words to see all of them.`);
  let last;
  for (const [name, { group, about, takes }] of found) {
    if (group !== last) console.log(`\n${group.toUpperCase()}  ${GROUPS[group].about}`);
    last = group;
    const lengths = takes.map(({ seconds }) => seconds);
    const [short, long] = [Math.min(...lengths), Math.max(...lengths)].map((s) => s.toFixed(s < 1 ? 2 : 1));
    console.log(`  ${name.padEnd(17)} ${`${takes.length} take${takes.length > 1 ? "s" : ""}`.padEnd(8)} ${(short === long ? `${short} s` : `${short}-${long} s`).padEnd(12)} ${about}`);
  }
  console.log(`\nIn a video: cue("${found[0][0]}")(frame). To hear them, open public/sfx/index.html in a browser.`);
}

if (isMainThread) {
  await runMain(async () => {
    const args = process.argv.slice(2);
    const words = args.filter((arg) => arg !== "--build");
    if (args.includes("--build")) await buildAll(words);
    else list(words);
  });
} else {
  parentPort.on("message", async ([name, take]) => {
    try {
      parentPort.postMessage({ name, take, facts: await build(name, take) });
    } catch (error) {
      throw new Error(`${name}, take ${take + 1}: ${error.message}`);
    }
  });
}
