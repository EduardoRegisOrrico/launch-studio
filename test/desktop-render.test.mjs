import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { after, before, test } from "node:test";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { ROOT } from "../scripts/lib/studio.mjs";
import { chatWith, makeHome } from "./desktop.helpers.mjs";
import { fakeService } from "./helpers.mjs";
import { EXAMPLE } from "./storyboard.fixture.mjs";

// The real thing: the file a chat app starts, a real browser and a real video. LAUNCH_STUDIO_PACKED is the
// folder of an unpacked launch-studio.mcpb, to test that file instead of this copy of the code.
const STUDIO = process.env.LAUNCH_STUDIO_PACKED ? path.resolve(process.env.LAUNCH_STUDIO_PACKED) : ROOT;
let place;
let fonts;
let chat;
let trap;
let startedIn;
const visits = [];
const said = [];
before(async () => {
  // Counts every connection, even one that never becomes a request.
  trap = net.createServer((socket) => {
    visits.push("connection");
    socket.on("data", (data) => visits.push(String(data).split("\n")[0])).on("error", () => {});
    socket.end("HTTP/1.1 200 OK\r\naccess-control-allow-origin: *\r\ncontent-length: 0\r\n\r\n");
  });
  await new Promise((resolve) => trap.listen(0, "127.0.0.1", resolve));
  fonts = await fakeService({ "GET /css2": () => [200, Buffer.from("/* no fonts in tests */")] });
  place = makeHome();
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(STUDIO, "scripts/desktop/start.mjs")],
    cwd: place.home,
    env: { PATH: process.env.PATH, HOME: place.home, USERPROFILE: place.home, LAUNCH_STUDIO_FOLDER: "", LAUNCH_STUDIO_CACHE: place.at("cache"), LAUNCH_STUDIO_GITHUB_KEY: "${user_config.github_key}", GOOGLE_FONTS_BASE: fonts.url },
    stderr: "pipe",
  });
  transport.stderr.on("data", (data) => said.push(String(data)));
  const began = Date.now();
  chat = await chatWith(transport);
  await chat.client.listTools();
  startedIn = Date.now() - began;
});
after(async () => {
  await chat?.client.close();
  fonts?.close();
  trap?.close();
  place?.remove();
});

/** The first time, the browser it draws with has to be downloaded. A chat asks again until it is there. */
async function save(plan) {
  let answer = await chat.use("save_video", plan);
  while (/still downloading/.test(answer.text)) answer = await chat.use("save_video", { video_id: /video_id "([^"]+)"/.exec(answer.text)[1] });
  return answer;
}

const short = [
  { type: "title", seconds: 2, text: "You both bought milk" },
  { type: "screen", seconds: 2.5, screen: "list", steps: [{ at: 0.3, do: "focus", target: "#milk" }, { at: 1, do: "click", target: "#gone" }] },
  { type: "outro", seconds: 1.5, headline: "One list" },
];

test("it starts before a chat app gives up, without settings", () => {
  assert.ok(startedIn < 10_000, `${startedIn} ms`);
  assert.deepEqual(said, []);
});

test("a screen cannot run code or reach another address", { timeout: 300_000 }, async () => {
  const bad = `http://127.0.0.1:${trap.address().port}`;
  const html = `<base href="${bad}/"><meta http-equiv="refresh" content="0;url=${bad}/refresh"><link rel="stylesheet" href="${bad}/sheet"><link rel="preconnect" href="${bad}"><link rel="prefetch" href="${bad}/prefetch">
<script>document.title="ran";fetch("${bad}/script");parent.document.title="ran"</script><script src="${bad}/src"></script>
<h1 id="milk" onclick="fetch('${bad}/click')">Milk</h1><img src="${bad}/img" onerror="fetch('${bad}/error')"><img srcset="${bad}/set 1x"><img src="relative.png"><iframe src="${bad}/frame"></iframe><iframe srcdoc="<script>fetch('${bad}/nested')</script><img src='${bad}/nested-img'>"></iframe>
<object data="${bad}/object"></object><embed src="${bad}/embed"><video src="${bad}/video" poster="${bad}/poster" autoplay></video><svg><image href="${bad}/svg"/><use href="${bad}/use#a"/></svg><form action="${bad}/form"><button>Go</button></form>
<a href="javascript:fetch('${bad}/link')" id="gone2">x</a><div style="background:url(${bad}/style)">x</div>`;
  const css = `@import url("${bad}/import"); @font-face{font-family:x;src:url("${bad}/font")} h1{font-family:x;background:image-set("${bad}/image-set" 1x)} </style><img src="${bad}/escape"><script>fetch("${bad}/escape")</script>`;
  const answer = await save({
    ...EXAMPLE,
    css,
    brand: { ...EXAMPLE.brand, logoSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" onload="fetch('${bad}/logo')"><image href="${bad}/logo-image"/><script>fetch("${bad}/logo-script")</script><foreignObject width="9" height="9"><iframe xmlns="http://www.w3.org/1999/xhtml" src="${bad}/logo-frame"/></foreignObject></svg>` },
    screens: [{ id: "list", html, width: 800, height: 600 }],
    scenes: short,
  });
  assert.ok(!answer.isError, answer.text);
  assert.ok(answer.images[0].data.length > 5000);
  assert.match(answer.text, /#gone/, "a step without a target is reported");
  assert.deepEqual(visits, []);
});

test("Tailwind settings cannot load code or files", async () => {
  for (const css of ['@plugin "node:fs";', '@config "./package.json";', '@import "/etc/hosts";']) {
    const answer = await chat.use("save_video", { ...EXAMPLE, css, scenes: short.map((scene) => ({ ...scene, steps: undefined })) });
    assert.ok(answer.isError, css);
    assert.match(answer.text, /does not (compile|run)|not available/, css);
  }
});

test("the person's own picture is drawn, and the finished video is in their folder", { timeout: 300_000 }, async () => {
  await chat.use("add_files", { project: "~/code/basket", files: ["public/logo.png"] });
  const saved = await chat.use("save_video", {
    ...EXAMPLE,
    brand: { ...EXAMPLE.brand, logoSvg: undefined, logo: "logo.png" },
    scenes: [EXAMPLE.scenes[0], { ...EXAMPLE.scenes[1], seconds: 2.5, steps: [] }, { type: "outro", seconds: 1.5, headline: "One list" }],
  });
  assert.ok(!saved.isError, saved.text);
  assert.doesNotMatch(saved.text, /Problems to fix/);
  const id = /video_id "([^"]+)"/.exec(saved.text)[1];
  await chat.use("make_video", { video_id: id });
  let text;
  do ({ text } = await chat.use("video_status", { video_id: id }));
  while (/% done/.test(text));
  const file = path.join(place.home, process.platform === "darwin" ? "Movies" : "Videos", "Launch Studio", id, "Shared lists in Basket - wide.mp4");
  assert.ok(text.includes(file), text);
  assert.deepEqual(fs.readdirSync(place.at("cache")).filter((name) => name.startsWith("render-")), []);

  const facts = JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file], { encoding: "utf8" }).stdout);
  assert.deepEqual(facts.streams.map((stream) => stream.codec_name), ["h264", "aac"]);
  assert.deepEqual([facts.streams[0].width, facts.streams[0].height, Math.round(facts.format.duration)], [1920, 1080, 6]);
  const heard = spawnSync("ffmpeg", ["-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  const loudness = Number(heard.slice(heard.lastIndexOf("Summary")).match(/I:\s+(-?[\d.]+) LUFS/)[1]);
  assert.ok(Math.abs(loudness + 17) < 1.5, `${loudness} LUFS`);
});
