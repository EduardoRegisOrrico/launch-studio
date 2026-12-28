import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import { after, before, test } from "node:test";
import { lost, loudness, MONO, PHONE, voiceAbove, without } from "../scripts/lib/hearing.mjs";
import { movement, shakes, stutters } from "../scripts/lib/motion.mjs";
import { makeStudio } from "./helpers.mjs";

let studio;
const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);
const audit = (file, ...options) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [studio.at("scripts/audit.mjs"), file, "--out", studio.at("audit", file), ...options], { cwd: studio.root, encoding: "utf8" });
  return { code: status, output: stdout + stderr, report: () => JSON.parse(fs.readFileSync(studio.at("audit", file, "report.json"), "utf8")) };
};

before(() => {
  studio = makeStudio();
  ffmpeg("-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=4", "-g", "60", "-pix_fmt", "yuv420p", studio.at("whole.mp4"));
  // Without re-encoding, the cut has to keep the frames since the last keyframe and hide them.
  ffmpeg("-ss", "1", "-i", studio.at("whole.mp4"), "-c", "copy", studio.at("trimmed.mp4"));
});

after(() => studio.remove());

test("audits a trimmed file by the frames it shows, not by the ones it holds", () => {
  const packets = Number(execFileSync("ffprobe", ["-v", "error", "-count_packets", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", studio.at("trimmed.mp4")]).toString());
  assert.equal(packets, 120);
  const { code, output, report } = audit("trimmed.mp4");
  assert.equal(code, 0, output);
  assert.equal(report().frames, 90);
  assert.equal(report().durationSec, 3);
  assert.equal(audit("whole.mp4").report().frames, 120);
});

/** A pattern that moves sideways: `places` says where it is in each frame. As one row of gray cells for each frame. */
const CELLS = 60;
const pan = (places) => Uint8Array.from(places.flatMap((x) => Array.from({ length: CELLS }, (_, i) => 128 + 100 * Math.sin((i + x) * 0.5) * Math.cos((i + x) * 0.23))));
const stuttersIn = (places, fps) => stutters(pan(places), CELLS, fps);
const frames = (count, place) => Array.from({ length: count }, (_, f) => place(f));

test("a clip with too few pictures is found, and so is its rate", () => {
  assert.deepEqual(stuttersIn(frames(90, (f) => f * 0.4), 30), []);
  for (const [clip, film] of [[24, 30], [25, 30], [15, 30], [24, 60], [30, 60]]) {
    const [found, ...more] = stuttersIn(frames(90, (f) => Math.floor((f * clip) / film + 1e-6) * 0.4), film);
    assert.equal(more.length, 0);
    assert.equal(found?.pictures, clip, `${clip} in ${film}`);
    assert.ok(found.from < 10 && found.to > 80);
  }
  // A push over the clip changes every picture a little, and it still stutters.
  assert.equal(stuttersIn(frames(90, (f) => Math.floor((f * 24) / 30 + 1e-6) * 0.4 + f * 0.02), 30)[0]?.pictures, 24);
});

test("an animation that pauses, or moves on every beat, does not stutter", () => {
  assert.deepEqual(stuttersIn(frames(90, (f) => Math.min(f, 40) * 0.4 + Math.max(0, f - 60) * 0.4), 30), []);
  assert.deepEqual(stuttersIn(frames(240, (f) => Math.floor(f / 30) * 4 + Math.min(12, f % 30) * 0.3), 60), []);
});

test("steps that are big and small in turns shake", () => {
  const shaken = (places) => shakes(movement(pan(places), CELLS), 30);
  assert.deepEqual(shaken(frames(60, (f) => f * 0.4)), []);
  assert.deepEqual(shaken(frames(60, (f) => 12 * (1 - Math.exp(-f / 12)))), []);
  const [found] = shaken(frames(60, (f) => f * 0.4 + (f % 2) * 0.2));
  assert.ok(found.to - found.from > 50);
});

test("the audit says what stutters, and where a loop jumps", () => {
  const moving = (name, rate, place) => ffmpeg("-f", "lavfi", "-i", `color=c=white:s=640x360:r=${rate}:d=3`, "-f", "lavfi", "-i", `color=c=red:s=120x120:r=${rate}:d=3`, "-filter_complex", `[0][1]overlay=x='${place}':y=120:format=rgb,fps=30`, "-pix_fmt", "yuv420p", studio.at(name));
  moving("even.mp4", 30, "20+120*t");
  moving("uneven.mp4", 24, "20+120*t");
  moving("round.mp4", 30, "260+200*sin(2*PI*t/3)");
  assert.deepEqual(audit("even.mp4").report().problems, []);
  assert.match(audit("uneven.mp4").output, /stutters at .*about 24 new pictures a second in a film of 30.*1\.25 times as fast/);
  assert.match(audit("even.mp4", "--loop").output, /The loop jumps/);
  assert.deepEqual(audit("round.mp4", "--loop").report().problems, []);
});

test("a voice is measured only while it speaks, and where it is closest", () => {
  const [quiet, said] = [Array(20).fill(-70), Array(30).fill(-20)];
  assert.equal(voiceAbove(Array(50).fill(-70), Array(50).fill(-20)), null);
  const voice = [...quiet, ...said, ...quiet, ...said];
  // The music is loud in the pauses, which is fine, and too loud under the second line, which is not.
  const music = [...Array(20).fill(-18), ...Array(30).fill(-38), ...Array(20).fill(-18), ...Array(30).fill(-25)];
  const { by, worst } = voiceAbove(voice, music);
  assert.deepEqual(worst, { by: 5, at: 6.9 });
  assert.ok(by > 5 && by < 18);
  // What is in both parts is not the voice.
  assert.deepEqual(without([-20, -20, -30], [-20, -70, -20]).map(Math.round), [-70, -20, -70]);
});

test("bass that a phone can't play is found, and so are sides that cancel each other", () => {
  const sound = (name, wave) => ffmpeg("-f", "lavfi", "-i", `aevalsrc='${wave}':s=48000:d=6`, studio.at(name));
  // Two seconds of something else in the middle of a tone
  const middle = "between(t,2,4)";
  sound("bass.wav", `0.2*sin(2*PI*900*t)*(1-${middle})+0.8*sin(2*PI*50*t)*${middle}|0.2*sin(2*PI*900*t)*(1-${middle})+0.8*sin(2*PI*50*t)*${middle}`);
  sound("sides.wav", `0.3*sin(2*PI*900*t)|0.3*sin(2*PI*900*t)*(1-2*${middle})`);
  const near = ([{ from, to } = {}, ...more]) => {
    assert.equal(more.length, 0);
    assert.ok(Math.abs(from - 2) < 0.4 && Math.abs(to - 4) < 0.4, `${from} to ${to}`);
  };
  const parts = (file, filter) => [loudness(studio.at(file)), loudness(studio.at(file), filter)];
  near(lost(...parts("bass.wav", PHONE), { most: 16 }));
  assert.deepEqual(lost(...parts("bass.wav", MONO), { most: 8 }), []);
  near(lost(...parts("sides.wav", MONO), { most: 8 }));
});
