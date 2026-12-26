import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { fontsourceCss, installedBrowser } from "../scripts/desktop/chat.mjs";
import { ROOT } from "../scripts/lib/studio.mjs";
import { makeHome } from "./desktop.helpers.mjs";
import { fakeService } from "./helpers.mjs";
import { EXAMPLE } from "./storyboard.fixture.mjs";

let place;
let fonts;
before(async () => {
  place = makeHome();
  fonts = await fakeService({ "GET /css2": () => [200, Buffer.from("/* no fonts in tests */")] });
});
after(() => {
  fonts.close();
  place.remove();
});

/** Runs the command the way a chat does: once for every step. */
const run = (args, { input, env = {} } = {}) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(ROOT, "scripts/desktop/chat.mjs"), ...args], {
      cwd: place.home,
      env: { ...process.env, LAUNCH_STUDIO_CACHE: place.at("cache"), LAUNCH_STUDIO_FOLDER: place.at("made"), GOOGLE_FONTS_BASE: fonts.url, ...env },
    });
    let output = "";
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => (output += chunk));
    child.stdin.end(input);
    child.on("close", (code) => resolve({ code, output }));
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

test("a chat without extensions makes a video with one command per step", { timeout: 300_000 }, async (t) => {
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
  assert.doesNotMatch(start.output, /## show_on_computer|\{command\}|\{files\}/);

  const project = await run(["read_project", JSON.stringify({ project: place.at("code/basket") })]);
  assert.match(project.output, /--primary: #17724a/);
  assert.equal((await run(["save_video", "{broken"])).code, 1);
  assert.equal((await run(["show_on_computer", "{}"])).code, 1);

  const scenes = [{ type: "title", seconds: 3, text: "Shopping for two" }, { type: "outro", seconds: 3, headline: "One list" }];
  const saved = await run(["save_video", "-"], { input: JSON.stringify({ ...EXAMPLE, title: `Chat ${path.basename(place.home)}`, screens: [], scenes }) });
  assert.equal(saved.code, 0, saved.output);
  const pictures = [...saved.output.matchAll(/^Picture: (.+)$/gm)].map(([, file]) => file);
  assert.ok(pictures.length >= 2);
  for (const file of pictures) assert.equal(fs.readFileSync(file).subarray(0, 2).toString("hex"), "ffd8");

  // The chat stops waiting at once, and the video goes on.
  id = /video_id "([^"]+)"/.exec(saved.output)[1];
  const input = JSON.stringify({ video_id: id });
  const asked = await run(["make_video", input], { env: { LAUNCH_STUDIO_WAIT_SECONDS: "0" } });
  assert.match(asked.output, /still being made/);
  const done = await run(["video_status", input], { env: { LAUNCH_STUDIO_WAIT_SECONDS: "240" } });
  const file = /video is ready: (.+\.mp4)/.exec(done.output)?.[1];
  assert.ok(file, done.output);
  assert.match(spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,width", "-of", "csv=p=0", file], { encoding: "utf8" }).stdout, /h264,1920\s+aac/);
});
