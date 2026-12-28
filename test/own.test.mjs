import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import { lookFor, measure } from "../scripts/clips/match.mjs";
import { makeStudio } from "./helpers.mjs";

const run = promisify(execFile);
let studio, phone, warm, cold;
const own = (file) => studio.at("public/projects/acme/launch/own", file);
const script = (name, ...args) =>
  run(process.execPath, [studio.at("scripts", name), ...args], { cwd: studio.root }).then(({ stdout, stderr }) => ({ code: 0, output: stdout + stderr }), ({ code, stdout, stderr }) => ({ code, output: stdout + stderr }));
const bring = (...args) => script("clips/own.mjs", "--video", "acme/launch", ...args);
const probe = (file) => JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file], { encoding: "utf8" }));
/** The average color of a clip, 0 to 255 */
const color = (file) => [...execFileSync("ffmpeg", ["-v", "error", "-i", file, "-frames:v", "1", "-vf", "scale=1:1:flags=area:in_color_matrix=bt709,format=rgb24", "-f", "rawvideo", "-"])];

before(async () => {
  studio = makeStudio();
  fs.mkdirSync(studio.at("public/projects/acme/launch"), { recursive: true });
  // What a phone writes: HDR, lying on its side, at a rate that is not quite 30, with the place in it.
  const flat = studio.at("flat.mov");
  phone = studio.at("IMG_0412 (1).MOV");
  await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=0xBFBFBF:s=640x360:r=29.7:d=2", "-f", "lavfi", "-i", "sine=d=2", "-vf", "format=yuv420p10le,setparams=color_primaries=bt2020:color_trc=arib-std-b67:colorspace=bt2020nc", "-c:v", "libx265", "-preset", "ultrafast", "-x265-params", "log-level=error", "-tag:v", "hvc1", "-c:a", "aac", "-metadata", "location=+48.8584+002.2945/", flat]);
  await run("ffmpeg", ["-v", "error", "-display_rotation", "90", "-i", flat, "-c", "copy", phone]);
  [warm, cold] = [studio.at("warm.mp4"), studio.at("cold.mp4")];
  const tinted = (tint, file) => run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", `gradients=s=320x180:c0=black:c1=${tint}:x0=0:y0=0:x1=320:y1=0:d=1:speed=0.00001:r=30`, "-pix_fmt", "yuv420p", file]);
  await Promise.all([tinted("0xffe0b0", warm), tinted("0xb0d0ff", cold)]);
});
after(() => studio.remove());

test("a clip from a phone comes in upright, in normal colors, at one rate and without its place", async () => {
  const original = crypto.createHash("sha256").update(fs.readFileSync(phone)).digest("hex");
  const { code, output } = await bring("--from", phone);
  assert.equal(code, 0, output);
  assert.match(output, /HDR to normal colors, 29\.7 to 30 fps/);
  const { streams, format } = probe(own("img-0412-1.mp4"));
  const video = streams.find((stream) => stream.codec_type === "video");
  assert.deepEqual([video.width, video.height, video.r_frame_rate, video.color_transfer, video.codec_name], [360, 640, "30/1", "bt709", "h264"]);
  assert.ok(streams.some((stream) => stream.codec_type === "audio"));
  assert.ok(!JSON.stringify([format.tags, streams.map(({ tags }) => tags)]).includes("48.8584"), "the place is still in the file");
  // White paper in HDR is at 75% of the scale, and has to end up nearly white.
  for (const part of color(own("img-0412-1.mp4"))) assert.ok(part > 215 && part < 245, `paper is ${part}`);
  assert.equal(crypto.createHash("sha256").update(fs.readFileSync(phone)).digest("hex"), original, "the original was changed");
  assert.equal(JSON.parse(fs.readFileSync(own("img-0412-1.meta.json"), "utf8")).file, path.basename(phone));
  assert.ok(fs.existsSync(studio.at("out/own/acme-launch-img-0412-1.png")), "there is no picture to look at");
});

test("only the part that was asked for comes in, and nothing is replaced by accident", async () => {
  const part = await bring("--from", warm, "--name", "part", "--start", "0.25", "--end", "0.75");
  assert.equal(part.code, 0, part.output);
  assert.ok(Math.abs(Number(probe(own("part.mp4")).format.duration) - 0.5) < 0.05);
  const again = await bring("--from", warm, "--name", "part");
  assert.equal(again.code, 1);
  assert.match(again.output, /already exists/);
  const late = await bring("--from", warm, "--name", "late", "--start", "9");
  assert.equal(late.code, 1);
  assert.match(late.output, /there is nothing from 9/);
  const edge = await bring("--from", warm, "--name", "edge", "--start", "0.99");
  assert.match(edge.output, /there is nothing from 0\.99/);
  fs.rmSync(own("part.mp4"));
});

test("a clip with too few pictures says at which speed it moves evenly", async () => {
  const file = studio.at("archive.mp4");
  // 24 pictures a second, and in the second half each one is there twice
  await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=white:s=320x180:r=24:d=4", "-f", "lavfi", "-i", "color=c=red:s=80x80:r=24:d=4", "-filter_complex", "[0][1]overlay=x='2*if(lt(n,48),n,48+2*floor((n-48)/2))':y=50:format=rgb", "-pix_fmt", "yuv420p", file]);
  const { code, output } = await bring("--from", file);
  assert.equal(code, 0, output);
  assert.match(output, /24 pictures a second\. In a film of 30 it moves evenly at speed: 1\.25/);
  assert.match(output, /From (1\.9|2|2\.0|2\.1) to (3\.8|3\.9)s it holds only 12 pictures a second.*speed: 2\.5/);
  fs.rmSync(own("archive.mp4"));
});

// The real models, where they are already on this computer. LAUNCH_STUDIO_TEST_VOICE downloads them, as the checks on GitHub do.
const ears = process.env.LAUNCH_STUDIO_WORDS ?? path.resolve(import.meta.dirname, "../.launch-studio/words");
const skip = !fs.existsSync(path.join(ears, "model/dpdfnet2_48khz_hr.onnx")) && !process.env.LAUNCH_STUDIO_TEST_VOICE && "the model is not on this computer";

test("the noise of a clip is taken out, and its picture and length stay", { skip, timeout: 300_000 }, async () => {
  const file = studio.at("noisy.mp4");
  await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=3", "-f", "lavfi", "-i", "anoisesrc=d=3:a=0.1:c=pink", "-pix_fmt", "yuv420p", "-c:a", "aac", file]);
  process.env.LAUNCH_STUDIO_WORDS = ears;
  const out = studio.at("clean.wav");
  const cleaned = await script("voice/clean.mjs", file, "--out", out);
  assert.equal(cleaned.code, 0, cleaned.output);
  const level = (sound) => Number(/mean_volume: ([-\d.]+)/.exec(spawnSync("ffmpeg", ["-hide_banner", "-i", sound, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" }).stderr)[1]);
  assert.ok(level(out) < level(file) - 15, `${level(file)} to ${level(out)} dB`);
  const { code, output } = await bring("--from", file, "--clean");
  assert.equal(code, 0, output);
  assert.match(output, /noise taken out/);
  const lengths = probe(own("noisy.mp4")).streams.map(({ duration }) => Number(duration));
  assert.ok(lengths.every((length) => Math.abs(length - 3) < 0.08), JSON.stringify(lengths));
  assert.deepEqual(fs.readdirSync(own("")).filter((name) => name.includes(".part.")), []);
  fs.rmSync(own("noisy.mp4"));
});

test("clips with different tints are brought together", async () => {
  fs.rmSync(own(""), { recursive: true, force: true });
  await Promise.all([bring("--from", warm), bring("--from", cold)]);
  const { code, output } = await script("clips/match.mjs", "--video", "acme/launch", "--strength", "1");
  assert.equal(code, 0, output);
  const looks = JSON.parse(studio.read("src/projects/acme/launch/looks.json"));
  const [w, c] = ["warm", "cold"].map((name) => looks[`projects/acme/launch/own/${name}.mp4`].gain);
  assert.ok(w[2] > w[0] && c[0] > c[2], output);
  const apart = ([a, b]) => Math.hypot(...a.map((x, i) => x - b[i]));
  const tints = [warm, cold].map((file) => execFileSync("ffmpeg", ["-v", "error", "-i", file, "-frames:v", "1", "-vf", "scale=64:36,format=rgb24", "-f", "rawvideo", "-"]));
  const after = tints.map((pixels, i) => measure(pixels.map((x, k) => Math.min(255, x * [w, c][i][k % 3]))).tint);
  assert.ok(apart(after) < apart(tints.map((pixels) => measure(pixels).tint)) / 3, JSON.stringify(after));

  await script("clips/match.mjs", "--video", "acme/launch", "--to", "cold");
  assert.deepEqual(Object.keys(JSON.parse(studio.read("src/projects/acme/launch/looks.json"))), ["projects/acme/launch/own/warm.mp4"]);
});

test("a dark scene stays darker than a bright one", () => {
  const [night, day] = [{ tint: [1, 1, 1], dark: 0, bright: 0.3 }, { tint: [1, 1, 1], dark: 0.1, bright: 0.95 }];
  const { gain, lift } = lookFor(night, day, 1);
  assert.ok(night.bright * gain[0] + lift[0] < 0.45);
});

test("cleaning up keeps the clips a person sent", async () => {
  fs.writeFileSync(studio.at("public/projects/acme/launch/demo.mp4"), "x");
  assert.match((await script("clean-media.mjs")).output, /Kept \d+ clip/);
  assert.ok(fs.existsSync(own("warm.mp4")) && !fs.existsSync(studio.at("public/projects/acme/launch/demo.mp4")));
  await script("clean-media.mjs", "--include-own");
  assert.ok(!fs.existsSync(own("warm.mp4")));
});
