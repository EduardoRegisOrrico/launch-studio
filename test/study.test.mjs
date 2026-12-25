import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { makeStudio } from "./helpers.mjs";

let studio;
const lavfi = (...sources) => sources.flatMap((source) => ["-f", "lavfi", "-i", source]);
const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);
const study = (...args) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [studio.at("scripts/study.mjs"), ...args], { cwd: studio.root, encoding: "utf8" });
  return { code: status, output: stdout + stderr };
};
const measured = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "study.json"), "utf8"));
const near = (actual, expected, slack, what) => assert.ok(Math.abs(actual - expected) <= slack, `${what}: expected about ${expected}, got ${actual}`);
/** Size of a PNG, from its header. */
const pngWidth = (file) => fs.readFileSync(file).readUInt32BE(16);
const pngHeight = (file) => fs.readFileSync(file).readUInt32BE(20);

before(() => {
  studio = makeStudio();
  // Moving, still, moving, still: cuts at 1, 3.5, 5 and 6 s. A click every half second, so they are all on a beat.
  ffmpeg(
    ...lavfi("testsrc2=s=320x180:r=30:d=1", "smptebars=s=320x180:r=30:d=2.5", "testsrc=s=320x180:r=30:d=1.5", "yuvtestsrc=s=320x180:r=30:d=1", "mandelbrot=s=320x180:r=30,trim=duration=2"),
    ...lavfi("aevalsrc='0.6*sin(2*PI*200*t)*exp(-25*mod(t,0.5))':d=8"),
    "-filter_complex", "[0]format=yuv420p,setsar=1[a];[1]format=yuv420p,setsar=1[b];[2]format=yuv420p,setsar=1[c];[3]format=yuv420p,setsar=1[d];[4]format=yuv420p,setsar=1[e];[a][b][c][d][e]concat=n=5[v]",
    "-map", "[v]", "-map", "5:a", studio.at("Cuts on beats.mp4"),
  );
  // Upright, no sound, one dissolve from 1 to 1.6 s.
  ffmpeg(
    ...lavfi("smptebars=s=180x320:r=30:d=1.6", "testsrc=s=180x320:r=30:d=2,select='eq(n,0)',loop=60:1:0,trim=duration=2,setpts=N/30/TB"),
    "-filter_complex", "[0]format=yuv420p,settb=1/30,setsar=1[a];[1]format=yuv420p,fps=30,settb=1/30,setsar=1[b];[a][b]xfade=transition=fade:duration=0.6:offset=1",
    studio.at("silent.mp4"),
  );
});

after(() => studio.remove());

test("finds the cuts, the still stretch, the beat and the colors of a film", () => {
  const { code, output } = study("Cuts on beats.mp4");
  assert.equal(code, 0, output);
  const dir = studio.at("out/study/cuts-on-beats");
  const result = measured(dir);

  assert.deepEqual(result.changes.map(({ kind }) => kind), ["cut", "cut", "cut", "cut"]);
  [1, 3.5, 5, 6].forEach((sec, i) => near(result.changes[i].sec, sec, 0.04, `cut ${i + 1}`));
  assert.deepEqual(result.shots.map(({ lengthSec }) => Math.round(lengthSec * 2) / 2), [1, 2.5, 1.5, 1, 2]);
  assert.equal(result.opening.changes, 1);

  near(result.movement.holds[0].startSec, 1, 0.1, "start of the still stretch");
  near(result.movement.holds[0].lengthSec, 2.5, 0.1, "length of the still stretch");

  near(result.sound.tempo.bpm, 120, 0.5, "tempo");
  near(result.sound.tempo.beatMs, 500, 3, "length of a beat");
  assert.ok(result.sound.tempo.changeToBeatMs <= 34, `the cuts are on the beats, give or take a frame, not ${result.sound.tempo.changeToBeatMs} ms away`);
  assert.ok(result.sound.lufs < 0 && result.sound.truePeak < 0);
  assert.ok(result.colors.every(({ hex }) => /^#[0-9a-f]{6}$/.test(hex)));

  assert.match(output, /Cuts: 4\. Dissolves or fades: 0/);
  assert.match(output, /\(estimate\)/);
  assert.match(output, /nearest beat: \d+ ms \(the median;/);
  assert.deepEqual(result.pictures, ["shots-1.png", "opening.png"]);
  for (const picture of result.pictures) assert.ok(output.includes(path.join(dir, picture)), `${picture} is not in the output`);
  assert.equal(pngWidth(path.join(dir, "shots-1.png")), 4 * 480 + 5 * 8);
  // The first 3 seconds in steps of half a second are 7 pictures, so two rows of 4.
  assert.equal(pngHeight(path.join(dir, "opening.png")), 2 * (270 + 21 + 8) + 8);
  assert.match(fs.readFileSync(path.join(dir, "study.md"), "utf8"), /\| s2 \| 1\.00s \| 2\.50s \| 5 \| cut \| 0% \|/);
});

test("studies an upright film without sound, and draws its dissolve", () => {
  const dir = studio.at("my studies/silent");
  const { code, output } = study("silent.mp4", "--out", dir);
  assert.equal(code, 0, output);
  const result = measured(dir);
  assert.equal(result.sound, null);
  assert.match(output, /\*\*Sound:\*\* silent/);
  assert.deepEqual([result.video.width, result.video.height], [180, 320]);
  assert.deepEqual(result.changes.map(({ kind }) => kind), ["dissolve"]);
  near(result.changes[0].sec, 1.3, 0.15, "middle of the dissolve");
  assert.deepEqual(result.pictures, ["shots-1.png", "opening.png", "changes-1.png"]);
  assert.equal(pngWidth(path.join(dir, "changes-1.png")), 8 * 136 + 9 * 8);
});

test("a file name cannot add a command to the line it prints", () => {
  const file = studio.at("it's $(touch ran) `touch ran`; touch ran.mp4");
  ffmpeg(...lavfi("color=red:s=32x32:r=5:d=181"), file);
  const { output } = study(file);
  const command = output.match(/ffmpeg (-ss .* part\.mp4)/)[1];
  // The shell must hand the name over as it is, and run nothing in it.
  const words = execFileSync("sh", ["-c", `printf '%s\\n' ${command}`], { cwd: studio.root, encoding: "utf8" }).trim().split("\n");
  assert.deepEqual(words, ["-ss", "0", "-t", "60", "-i", file, "part.mp4"]);
  assert.equal(fs.existsSync(studio.at("ran")), false);
});

test("explains what is wrong with a file it can't study, and writes nothing", () => {
  fs.writeFileSync(studio.at("notes.mp4"), "not a video");
  ffmpeg(...lavfi("sine=d=1"), studio.at("song.wav"));
  ffmpeg(...lavfi("color=red:s=32x32:r=5:d=181"), studio.at("long.mp4"));
  const out = studio.at("nothing");
  const cases = [
    [[], /^Usage: pnpm study:video <video file>/],
    [["gone.mp4"], /^No file at .*gone\.mp4\.$/m],
    [["scripts"], /is a folder/],
    [["https://example.com/film.mp4"], /not on a link/],
    [["Cuts", "on", "beats.mp4"], /put it in quotes/],
    [["notes.mp4"], /notes\.mp4 is not a video ffmpeg can read/],
    [["song.wav"], /no picture in it, only sound/],
    [["long.mp4"], /181 seconds long, and this studies up to 180/],
  ];
  for (const [args, message] of cases) {
    const { code, output } = study(...args, "--out", out);
    assert.equal(code, 1, `${args}: ${output}`);
    assert.match(output, message);
    assert.doesNotMatch(output, /at file:|node:internal/, `${args} printed a stack trace`);
  }
  assert.equal(fs.existsSync(out), false);
});
