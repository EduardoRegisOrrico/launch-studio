import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { bounds, click, decode, prepare } from "../scripts/audio/recording.mjs";
import { GROUPS, SOUNDS, SOURCES, addressOf } from "../scripts/audio/sounds.mjs";
import { RATE, db, loudness, noiseFrom } from "../scripts/audio/synth.mjs";
import { ROOT } from "../scripts/lib/studio.mjs";

const LIBRARY = path.join(ROOT, "public/sfx/library");
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, "src/kit/sfx-library.json"), "utf8"));
const sounds = (...words) => spawnSync(process.execPath, [path.join(ROOT, "bin/launch-studio.mjs"), "sounds", ...words], { encoding: "utf8" });

test("every take in the catalog has its file, and no file is left over", () => {
  assert.deepEqual(Object.keys(catalog), Object.keys(SOUNDS));
  for (const [name, { takes }] of Object.entries(catalog)) assert.equal(takes.length, SOUNDS[name].takes.length, name);
  const expected = Object.values(catalog).flatMap(({ takes }) => takes.map(({ file }) => file));
  const files = fs.readdirSync(LIBRARY).flatMap((group) => fs.readdirSync(path.join(LIBRARY, group)).map((file) => `${group}/${file}`));
  assert.deepEqual(files.sort(), expected.sort());
});

test("every take names a source pinned to a commit, and THIRD_PARTY.md lists that source", () => {
  const credits = fs.readFileSync(path.join(ROOT, "THIRD_PARTY.md"), "utf8");
  for (const { repo, commit, credit } of Object.values(SOURCES)) {
    assert.match(commit, /^[0-9a-f]{40}$/);
    for (const words of [repo, commit, credit]) assert.ok(credits.includes(words), `THIRD_PARTY.md does not say "${words}"`);
  }
  for (const [name, { group, takes }] of Object.entries(SOUNDS)) {
    assert.ok(GROUPS[group], name);
    for (const take of takes) assert.ok(new URL(addressOf(take, take.file)).pathname.includes(SOURCES[take.source].commit), name);
  }
});

test("clicks and keys are heard at once, at the loudness the catalog says", async () => {
  for (const [name, { group, takes }] of Object.entries(catalog)) {
    if (!["mouse-click", "switch-heavy", "light-switch", "key-laptop", "key-clicky"].includes(name)) continue;
    for (const { file, level } of takes) {
      const channels = await decode(path.join(LIBRARY, file));
      const top = Math.max(...channels[0].map(Math.abs));
      const first = channels[0].findIndex((x) => Math.abs(x) > top * 0.1);
      assert.ok(first < 0.02 * RATE, `${file} starts ${Math.round((first / RATE) * 1000)} ms late`);
      assert.ok(Math.abs(db(GROUPS[group].target - loudness(channels)) / level - 1) < 0.05, `${file} does not match its level`);
    }
  }
});

/** A second of quiet room with short knocks at the given seconds. */
function recording(...knocks) {
  const noise = noiseFrom(7);
  return [Float64Array.from({ length: 2 * RATE }, (_, i) => {
    const t = i / RATE;
    return noise() * 0.001 + knocks.reduce((sum, at) => sum + (t < at ? 0 : 0.8 * noise() * Math.exp((at - t) / 0.01)), 0);
  })];
}

test("a take keeps one click of a recording, and joins a press to its release", () => {
  const [start, end] = bounds(recording(0.4, 1.2), { one: true });
  assert.ok(Math.abs(start - 400) < 3 && end > 420 && end < 520, `${start} to ${end}`);
  // A press and a release 100 ms apart are one click.
  assert.ok(bounds(recording(0.4, 0.5), { one: true })[1] > 510);

  const [joined] = prepare(click(recording(0.4, 1.2)), { one: true });
  assert.ok(joined.length / RATE < 0.3);
  const loudest = (from, to) => Math.max(...joined.slice(from * RATE, to * RATE).map(Math.abs));
  assert.ok(loudest(0, 0.02) > 0.3 && loudest(0.05, 0.07) < 0.05 && loudest(0.075, 0.1) > 0.3);
});

test("finds a sound by what it is for", () => {
  const mouse = sounds("mouse");
  assert.equal(mouse.status, 0, mouse.stderr);
  assert.match(mouse.stdout, /mouse-click +7 takes/);
  assert.doesNotMatch(mouse.stdout, /whoosh-fast/);
  const nothing = sounds("submarine");
  assert.equal(nothing.status, 1);
  assert.match(nothing.stderr, /No sound matches "submarine"/);
});
