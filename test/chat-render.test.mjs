import assert from "node:assert/strict";
import net from "node:net";
import { after, before, test } from "node:test";
import { openFolder } from "../scripts/chat/files.mjs";
import { projectReader } from "../scripts/chat/projects.mjs";
import { buildBundle, createRenderer } from "../scripts/chat/render.mjs";
import { createTools } from "../scripts/chat/tools.mjs";
import { chatWith, makeHome } from "./chat.helpers.mjs";
import { fakeService } from "./helpers.mjs";
import { EXAMPLE } from "./storyboard.fixture.mjs";

// The real thing: the built video code in a real browser.
let place;
let fonts;
let chat;
let trap;
const visits = [];
before(async () => {
  // Counts every connection, even one that never becomes a request.
  trap = net.createServer((socket) => {
    visits.push("connection");
    socket.on("data", (data) => visits.push(String(data).split("\n")[0])).on("error", () => {});
    socket.end("HTTP/1.1 200 OK\r\naccess-control-allow-origin: *\r\ncontent-length: 0\r\n\r\n");
  });
  await new Promise((resolve) => trap.listen(0, "127.0.0.1", resolve));
  fonts = await fakeService({ "GET /css2": () => [200, Buffer.from("/* no fonts in tests */")] });
  process.env.GOOGLE_FONTS_BASE = fonts.url;
  place = makeHome();
  await buildBundle(place.at("bundle"));
  const folder = openFolder(place.at("made"));
  const film = async (storyboard) => ({ storyboard, narration: { lines: [], musicGain: 1 }, notes: [] });
  chat = chatWith(createTools({ folder, projects: projectReader({ home: place.home }), renderer: createRenderer({ folder, bundle: place.at("bundle") }), film }));
});
after(() => {
  fonts?.close();
  trap?.close();
  place?.remove();
});

const short = [
  { type: "title", seconds: 2, text: "You both bought milk" },
  { type: "screen", seconds: 2.5, screen: "list", steps: [{ at: 0.3, do: "focus", target: "#milk" }, { at: 1, do: "click", target: "#gone" }] },
  { type: "outro", seconds: 1.5, headline: "One list" },
];

test("a screen cannot run code or reach another address", { timeout: 300_000 }, async () => {
  const bad = `http://127.0.0.1:${trap.address().port}`;
  const html = `<base href="${bad}/"><meta http-equiv="refresh" content="0;url=${bad}/refresh"><link rel="stylesheet" href="${bad}/sheet"><link rel="preconnect" href="${bad}"><link rel="prefetch" href="${bad}/prefetch">
<script>document.title="ran";fetch("${bad}/script");parent.document.title="ran"</script><script src="${bad}/src"></script>
<h1 id="milk" onclick="fetch('${bad}/click')">Milk</h1><img src="${bad}/img" onerror="fetch('${bad}/error')"><img srcset="${bad}/set 1x"><img src="relative.png"><iframe src="${bad}/frame"></iframe><iframe srcdoc="<script>fetch('${bad}/nested')</script><img src='${bad}/nested-img'>"></iframe>
<object data="${bad}/object"></object><embed src="${bad}/embed"><video src="${bad}/video" poster="${bad}/poster" autoplay></video><svg><image href="${bad}/svg"/><use href="${bad}/use#a"/></svg><form action="${bad}/form"><button>Go</button></form>
<a href="javascript:fetch('${bad}/link')" id="gone2">x</a><div style="background:url(${bad}/style)">x</div>`;
  const css = `@import url("${bad}/import"); @font-face{font-family:x;src:url("${bad}/font")} h1{font-family:x;background:image-set("${bad}/image-set" 1x)} </style><img src="${bad}/escape"><script>fetch("${bad}/escape")</script>`;
  const answer = await chat.use("save_video", {
    ...EXAMPLE,
    css,
    brand: { ...EXAMPLE.brand, logoSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" onload="fetch('${bad}/logo')"><image href="${bad}/logo-image"/><script>fetch("${bad}/logo-script")</script><foreignObject width="9" height="9"><iframe xmlns="http://www.w3.org/1999/xhtml" src="${bad}/logo-frame"/></foreignObject></svg>` },
    screens: [{ id: "list", html, width: 800, height: 600 }],
    scenes: short,
  });
  assert.ok(!answer.isError, answer.text);
  assert.ok(answer.images[0].data.length > 4000);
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

test("the person's own picture is drawn, in both shapes", { timeout: 300_000 }, async () => {
  await chat.use("add_files", { project: "~/code/basket", files: ["public/logo.png"] });
  const saved = await chat.use("save_video", { ...EXAMPLE, brand: { ...EXAMPLE.brand, logoSvg: undefined, logo: "logo.png" }, scenes: [EXAMPLE.scenes[0], { ...EXAMPLE.scenes[1], seconds: 2.5, steps: [] }, { type: "outro", seconds: 1.5, headline: "One list" }] });
  assert.ok(!saved.isError, saved.text);
  assert.doesNotMatch(saved.text, /Problems to fix/);
  const tall = await chat.use("look_at", { video_id: /video_id "([^"]+)"/.exec(saved.text)[1], seconds: [0], format: "9:16" });
  const at = tall.images[0].data.indexOf(Buffer.from("ffc0", "hex")); // where a JPEG says its size
  assert.ok(tall.images[0].data.readUInt16BE(at + 5) > tall.images[0].data.readUInt16BE(at + 7));
});
