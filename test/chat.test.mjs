import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { fontsourceCss, installedBrowser } from "../scripts/chat/chat.mjs";
import { ROOT } from "../scripts/lib/studio.mjs";
import { chatCommand, makeHome, makeVoice } from "./chat.helpers.mjs";
import { fakeService } from "./helpers.mjs";
import { EXAMPLE } from "./storyboard.fixture.mjs";

let place;
let fonts;
let run;
before(async () => {
  place = makeHome();
  fonts = await fakeService({ "GET /css2": () => [200, Buffer.from("/* no fonts in tests */")] });
  run = chatCommand(place, { GOOGLE_FONTS_BASE: fonts.url, LAUNCH_STUDIO_VOICE: makeVoice(place) });
});
after(() => {
  fonts.close();
  place.remove();
});

test("a browser that is already there is used, the newest one for drawing first", () => {
  assert.deepEqual(installedBrowser([place.at("none")], [undefined, place.at("none")]), {});
  place.write("chrome", "");
  const chrome = { browserExecutable: place.at("chrome"), chromeMode: "chrome-for-testing" };
  assert.deepEqual(installedBrowser([place.at("none")], [place.at("chrome")]), chrome);
  for (const file of ["chromium_headless_shell-1100/chrome-linux/headless_shell", "chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell", "chromium_headless_shell-1200/chrome-headless-shell-linux64/LICENSE.headless_shell", "chromium-1300/chrome-linux/chrome"]) place.write(`browsers/${file}`, "");
  assert.deepEqual(installedBrowser([place.at("browsers")], [place.at("chrome")]), { browserExecutable: place.at("browsers/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell") });
});

test("a font from npm is put inside the CSS, without its thousands of extra characters", () => {
  const face = (file) => `@font-face {\n  font-family: 'Two Words';\n  src: url(./files/${file}.woff2) format(woff2);\n  unicode-range: U+0-FF;\n}\n`;
  for (const name of ["two-words-latin-400-normal", "two-words-latin-ext-400-normal", "two-words-12-400-normal"]) place.write(`font/files/${name}.woff2`, name);
  place.write("font/400.css", ["two-words-latin-400-normal", "two-words-latin-ext-400-normal", "two-words-12-400-normal"].map(face).join("\n"));
  const css = fontsourceCss(place.at("font"));
  const inside = [...css.matchAll(/base64,([^)]+)\)/g)].map(([, data]) => Buffer.from(data, "base64").toString());
  assert.deepEqual(inside, ["two-words-latin-400-normal", "two-words-latin-ext-400-normal"]);
  assert.match(css, /unicode-range: U\+0-FF/);
});

test("a chat makes a video with one command per step", { timeout: 300_000 }, async (t) => {
  let id;
  t.after(() => {
    const jobs = path.join(ROOT, ".launch-studio/jobs");
    const mine = fs.existsSync(jobs) ? fs.readdirSync(jobs).filter((name) => name.endsWith(".json") && JSON.parse(fs.readFileSync(path.join(jobs, name), "utf8")).title === id) : [];
    for (const name of mine) for (const file of [name, name.replace(/json$/, "log")]) fs.rmSync(path.join(jobs, file), { force: true });
  });

  const start = await run([]);
  assert.equal(start.code, 0, start.output);
  assert.match(start.output, /# How to make a video/);
  assert.match(start.output, /## save_video\n/);
  assert.doesNotMatch(start.output, /\{command\}|\{files\}/);

  const project = await run(["read_project", JSON.stringify({ project: place.at("code/basket") })]);
  assert.match(project.output, /--primary: #17724a/);
  assert.equal((await run(["save_video", "{broken"])).code, 1);
  assert.equal((await run(["no_such_tool", "{}"])).code, 1);

  const scenes = [{ type: "title", seconds: 3, text: "Shopping for two", say: "You both bought milk again." }, { type: "outro", seconds: 3, headline: "One list" }];
  const saved = await run(["save_video", "-"], { input: JSON.stringify({ ...EXAMPLE, title: `Chat ${path.basename(place.home)}`, screens: [], scenes, voice: { language: "en" } }) });
  assert.equal(saved.code, 0, saved.output);
  assert.match(saved.output, /Scene 1 \(3 s\): 0\.3 "You both bought milk again\."/);
  assert.ok(saved.pictures.length >= 2);
  for (const file of saved.pictures) assert.equal(fs.readFileSync(file).subarray(0, 2).toString("hex"), "ffd8");

  // The chat stops waiting at once, and the video goes on. Asking again does not start a second one.
  id = /video_id "([^"]+)"/.exec(saved.output)[1];
  const input = JSON.stringify({ video_id: id });
  for (let i = 0; i < 2; i++) assert.match((await run(["make_video", input], { env: { LAUNCH_STUDIO_WAIT_SECONDS: "0" } })).output, /still being made/);
  const done = await run(["video_status", input], { env: { LAUNCH_STUDIO_WAIT_SECONDS: "240" } });
  const file = /video is ready: (.+\.mp4)/.exec(done.output)?.[1];
  assert.ok(file, done.output);
  assert.deepEqual(fs.readdirSync(path.dirname(file)).filter((name) => /\.(mp4|part)$/.test(name)), [path.basename(file)]);

  const facts = JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file], { encoding: "utf8" }).stdout);
  assert.deepEqual(facts.streams.map((stream) => stream.codec_name), ["h264", "aac"]);
  assert.deepEqual([facts.streams[0].width, facts.streams[0].height, Math.round(facts.format.duration)], [1920, 1080, 6]);
  const heard = spawnSync("ffmpeg", ["-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  const loudness = Number(heard.slice(heard.lastIndexOf("Summary")).match(/I:\s+(-?[\d.]+) LUFS/)[1]);
  assert.ok(Math.abs(loudness + 17) < 1.5, `${loudness} LUFS`);
  // The test voice hums at 220 Hz, louder than anything in the song there: it is heard while it speaks and not after.
  const hum = (from, seconds) => Number(/mean_volume: (-?[\d.]+)/.exec(spawnSync("ffmpeg", ["-nostats", "-ss", String(from), "-t", String(seconds), "-i", file, "-af", "bandpass=f=220:width_type=h:w=12,volumedetect", "-f", "null", "-"], { encoding: "utf8" }).stderr)[1]);
  assert.ok(hum(0.4, 1.2) > hum(4, 1.2) + 8, `${hum(0.4, 1.2)} dB while it speaks, ${hum(4, 1.2)} dB after`);
});
