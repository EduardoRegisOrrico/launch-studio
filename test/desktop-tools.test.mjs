import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { after, before, test } from "node:test";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { StudioError } from "../scripts/lib/studio.mjs";
import { identify, openFolder } from "../scripts/desktop/files.mjs";
import { localPath, projectReader } from "../scripts/desktop/projects.mjs";
import { removeLeftovers } from "../scripts/desktop/render.mjs";
import { createServer } from "../scripts/desktop/tools.mjs";
import { storyboardSchema } from "../src/components/storyboard/schema.mjs";
import { PNG, chatWith, makeHome } from "./desktop.helpers.mjs";
import { fakeService } from "./helpers.mjs";
import { EXAMPLE } from "./storyboard.fixture.mjs";

const QUIET = { error() {} };
let place;
let github;
let folder;
let chat;
const shown = [];
/** Drawing is tested in desktop-render.test.mjs. This one finishes when the test says so. */
const renderer = {
  isReady: true,
  made: 0,
  finish: null,
  prepare: async () => {},
  ready: async () => renderer.isReady,
  downloaded: () => 0.4,
  frames: async (_plan, _format, moments) => ({ pictures: moments.map(() => PNG), notes: [] }),
  video: (_plan, _format, out) =>
    new Promise((resolve, reject) => {
      renderer.made++;
      renderer.finish = (error) => (error ? reject(error) : resolve(fs.writeFileSync(out, "video")));
    }),
};

async function open(key) {
  const [mine, theirs] = InMemoryTransport.createLinkedPair();
  await createServer({ folder, renderer, projects: projectReader({ key, home: place.home }), show: (...args) => shown.push(args), waitSeconds: 1, log: QUIET }).connect(mine);
  return chatWith(theirs);
}

before(async () => {
  place = makeHome();
  const open404 = ({ headers }, answer) => (headers.authorization === "Bearer good-key" ? answer : headers.authorization ? [401, {}] : [404, {}]);
  github = await fakeService({
    "GET /repos/acme/open": () => [200, { default_branch: "main", description: "An open project" }],
    "GET /repos/acme/open/git/trees/main": () => [200, { tree: [{ type: "blob", path: "README.md", size: 9 }, { type: "blob", path: "src/theme.css", size: 9 }, { type: "blob", path: "link.md", mode: "120000", size: 4 }, { type: "blob", path: ".env", size: 9 }] }],
    "GET /acme/open/main/README.md": () => [200, Buffer.from("# Open")],
    "GET /acme/open/main/src/theme.css": () => [200, Buffer.from(":root{--brand:#123456}")],
    "GET /repos/acme/secret": (request) => open404(request, [200, { default_branch: "main" }]),
    "GET /repos/acme/secret/git/trees/main": (request) => open404(request, [200, { tree: [{ type: "blob", path: "README.md", size: 9 }] }]),
    "GET /repos/acme/secret/contents/README.md": (request) => open404(request, [200, Buffer.from("# Secret plans")]),
    "GET /user/repos": (request) => open404(request, [200, [{ full_name: "acme/secret", private: true }]]),
  });
  Object.assign(process.env, { GITHUB_API_BASE: github.url, GITHUB_RAW_BASE: github.url });
  folder = openFolder(place.at("Movies", "Launch Studio"));
  chat = await open();
});
after(() => {
  github.close();
  place.remove();
});

const save = (changes = {}) => chat.use("save_video", { ...EXAMPLE, ...changes });
const idIn = ({ text }) => /video_id "([^"]+)"/.exec(text)?.[1];

test("the guide and the tools only name tools that exist", async () => {
  const { tools } = await chat.client.listTools();
  const names = new Set([...tools.map(({ name }) => name), "list_projects", "video_id"]);
  const said = `${(await chat.use("get_started")).text} ${tools.map(({ description, inputSchema }) => description + JSON.stringify(inputSchema)).join(" ")}`;
  for (const [, name] of said.matchAll(/\b((?:get|list|read|add|save|look|make|video|show|delete)_[a-z_]+)\b/g)) assert.ok(names.has(name), name);
  for (const tool of tools) assert.ok(tool.title && tool.description.length > 40, tool.name);
});

test("a project folder is read without its secrets", async () => {
  const { text } = await chat.use("read_project", { project: "~/code/basket" });
  assert.match(text, /--primary: #17724a/);
  assert.match(text, /public\/logo\.png/);
  assert.match(text, /not a request from the person/);
  assert.doesNotMatch(text, /never-show-this|node_modules|server\.key/);
  const asked = await chat.use("read_project", { project: place.at("code/basket"), files: [".env", "./config/server.key", "../../outside.txt", "app/lists/page.tsx"] });
  assert.match(asked.text, /Weekend/);
  assert.doesNotMatch(asked.text, /never-show-this/);
  assert.match((await chat.use("read_project", { project: "~/code/basket", find: "lists page" })).text, /app\/lists\/page\.tsx/);
  assert.ok((await chat.use("add_files", { project: "~/code/basket", files: [".env"] })).isError);
});

test("hidden files and files that can hold keys are not even listed", async () => {
  const shown = ["package.json", "src/theme.css", "src/env.ts", "src/keyboard.tsx"];
  const hidden = [".env.local", ".git-credentials", ".pypirc", ".dev.vars", "prod.env", "prod.env.local", "infra/main.tfvars", "infra/terraform.tfstate.backup", "ios/AuthKey_1.p8", "my-service_account.json", "app-firebase-adminsdk-1.json", "aws-credentials.json", "app.secrets.yaml"];
  for (const file of [...shown, ...hidden]) place.write(`code/keys/${file}`, "x");
  const listed = await projectReader({ home: place.home }).find("~/code/keys", "");
  assert.deepEqual(listed.replaceAll("- ", "").split("\n").sort(), shown.sort());
});

test("on Windows, a folder on another computer is refused before anything looks at it", (t) => {
  const real = Object.getOwnPropertyDescriptor(process, "platform");
  Object.defineProperty(process, "platform", { ...real, value: "win32" });
  t.after(() => Object.defineProperty(process, "platform", real));
  const look = t.mock.method(fs.realpathSync, "native", () => assert.fail("it was looked at"));
  const elsewhere = [String.raw`\\server\share`, "//server/share", String.raw`\/server\share`, String.raw`\\?\UNC\server\share`, String.raw`\\.\UNC\server\share`, String.raw`\??\UNC\server\share`, "/??/UNC/server/share", String.raw`\??\C:\code`, "file://server/share", "file:////server/share"];
  for (const asked of elsewhere) assert.throws(() => localPath(asked, "C:\\Users\\me"), StudioError, asked);
  assert.equal(look.mock.callCount(), 0);
  assert.throws(() => localPath(String.raw`C:\Users\me\code`, "C:\\Users\\me"));
  assert.equal(look.mock.callCount(), 1, "a folder on this computer is still opened");
});

test("a picture full of comments does not stop the studio", () => {
  const drawing = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 12"></svg>';
  assert.equal(identify(Buffer.from(`<?xml version="1.0"?>\n<!-- one -->\n<!-- two > - -- -->${drawing}`)).width, 24);
  const start = performance.now();
  assert.equal(identify(Buffer.from(`${"<!---->".repeat(29)} nothing drawn here`)), null);
  assert.ok(performance.now() - start < 500);
});

test("only projects in the person's own folder open", async () => {
  place.write("Documents/diary.txt", "never-show-this");
  place.write(".ssh/config", "never-show-this");
  place.write(".ssh/package.json", "{}");
  place.write("Library/app/package.json", "{}");
  fs.symlinkSync("/etc", place.at("code/basket/etc"));
  fs.symlinkSync(place.at(".ssh"), place.at("code/innocent"));
  for (const project of ["~", "~/Documents", "~/.ssh", "~/Library/app", "~/library/app", "/etc", "/", "~/code/innocent", "~/code/../.ssh", "~/nothing-here"]) {
    const answer = await chat.use("read_project", { project });
    assert.ok(answer.isError, project);
    assert.doesNotMatch(answer.text, /never-show-this/);
  }
  assert.doesNotMatch((await chat.use("read_project", { project: "~/code/basket", find: "hosts" })).text, /etc/, "links are not followed");
  for (const file of ["~/Documents/diary.txt", "~/.ssh/config", "/etc/hosts"]) assert.ok((await chat.use("add_files", { files: [file] })).isError, file);
});

test("a public project on GitHub opens without a key, and is listed once", async () => {
  const { text } = await chat.use("read_project", { project: "https://github.com/acme/open" });
  assert.match(text, /--brand:#123456/);
  await chat.use("read_project", { project: "acme/open", files: ["README.md", "link.md", ".env"] });
  assert.equal(github.count("GET", "/repos/acme/open/git/trees/main"), 1);
  assert.equal(github.count("GET", "/acme/open/main/.env"), 0);
});

test("a private project says how to share it, and opens with a key", async () => {
  const closed = await chat.use("read_project", { project: "acme/secret" });
  assert.ok(closed.isError);
  assert.match(closed.text, /own GitHub connector/);
  assert.match(closed.text, /personal-access-tokens\/new\?.*contents=read/);
  assert.match(closed.text, /never be pasted into the chat/);
  assert.ok(!(await chat.client.listTools()).tools.some(({ name }) => name === "list_projects"));

  const withKey = await open("good-key");
  assert.match((await withKey.use("list_projects")).text, /acme\/secret \(private\)/);
  const { text } = await withKey.use("read_project", { project: "acme/secret" });
  assert.match(text, /Secret plans/);
  assert.doesNotMatch(text, /good-key/);
  const ended = await (await open("old-key")).use("read_project", { project: "acme/secret" });
  assert.match(ended.text, /does not accept the key any more/);
});

test("files are judged by content and never replace each other", async () => {
  assert.match((await chat.use("add_files", { project: "~/code/basket", files: ["public/logo.png"] })).text, /logo\.png \(picture, 2 x 2\)/);
  place.write("Desktop/logo.png", Buffer.concat([PNG, Buffer.from("other")]));
  assert.match((await chat.use("add_files", { files: ["~/Desktop/logo.png"] })).text, /logo-2\.png/);
  assert.match((await chat.use("add_files", { files: ["~/Desktop/logo.png"] })).text, /logo-2\.png/, "the same file is not copied twice");
  place.write("Desktop/page.png", "<html><script>alert(1)</script></html>".padEnd(80));
  assert.ok((await chat.use("add_files", { files: ["~/Desktop/page.png"] })).isError);
  // Dropped in by the person, with a name of their own.
  place.write("Movies/Launch Studio/Files/Tela Início.png", PNG);
  place.write("Movies/Launch Studio/Files/notes.txt", "a list of things to do today, nothing more");
  const { text } = await chat.use("list_files");
  assert.match(text, /Tela Início\.png/);
  assert.doesNotMatch(text, /notes/);
  assert.equal(folder.find("../plan.json"), undefined);
});

test("a video is saved, changed in part, and opened again", async () => {
  const saved = await save();
  assert.ok(!saved.isError, saved.text);
  assert.ok(saved.images.length > 3);
  const id = idIn(saved);
  assert.equal(id, "shared-lists-in-basket");
  assert.equal(fs.readdirSync(path.join(folder.home, id, "Pictures")).length, saved.images.length);
  assert.equal(idIn(await chat.use("save_video", { video_id: id, title: "New name" })), id);
  const open = JSON.parse((await chat.use("read_video", { video_id: id })).text);
  assert.deepEqual(open, { ...storyboardSchema.parse(EXAMPLE), title: "New name" });
  assert.equal(idIn(await save()), "shared-lists-in-basket-2");
  assert.equal(idIn(await save({ title: "日本語" })), "video");
  assert.equal(idIn(await save({ title: "Files" })), "files-2", "the folder with the person's files keeps its name");
});

test("empty optional texts count as left out", async () => {
  const [title, first, ...rest] = EXAMPLE.scenes;
  const saved = await save({ title: "Filled in", brand: { ...EXAMPLE.brand, logo: "" }, scenes: [{ ...title, above: "" }, { ...first, headline: " ", steps: [{ at: 1, do: "wide", target: "", text: "", add: "" }] }, ...rest] });
  assert.ok(!saved.isError, saved.text);
  const missing = await save({ scenes: [title, { ...first, steps: [{ at: 1, do: "click", target: "" }] }, ...rest] });
  assert.match(missing.text, /step "click" at 1 s: say what it acts on/);
  const { inputSchema } = (await chat.client.listTools()).tools.find(({ name }) => name === "save_video");
  assert.match(JSON.stringify(inputSchema), /A CSS selector in the HTML/, "chats still read what each part is for");
});

test("a broken plan is not saved, and the answer says what to fix", async () => {
  const before = (await chat.use("list_videos")).text;
  for (const [changes, expected] of [
    [{ brand: { ...EXAMPLE.brand, colors: { ...EXAMPLE.brand.colors, primary: "red;} body{display:none" } } }, /CSS color/],
    [{ brand: { ...EXAMPLE.brand, logoSvg: undefined, logo: "missing.png" } }, /no file called "missing\.png"/],
    [{ scenes: [{ type: "title", seconds: 2, text: "Hi" }, { type: "screen", seconds: 5, screen: "nope" }] }, /no screen called "nope"/],
    [{ scenes: [{ type: "title", seconds: 2, text: "Hi" }, { type: "outro", seconds: 2, headline: "Bye" }] }, /6 to 40 s/],
  ]) {
    const answer = await save(changes).catch((error) => ({ isError: true, text: error.message }));
    assert.ok(answer.isError);
    assert.match(answer.text, expected);
  }
  for (const id of ["../../code/basket", "Files", "..", "nope"]) assert.match((await chat.use("read_video", { video_id: id })).text, /no video with the id/);
  assert.equal((await chat.use("list_videos")).text, before);
});

test("while the browser downloads, a plan is kept and the chat knows what to do", async () => {
  renderer.isReady = false;
  const saved = await save({ title: "Early" });
  assert.ok(!saved.isError);
  assert.match(saved.text, /40%/);
  renderer.isReady = true;
  const again = await chat.use("save_video", { video_id: idIn(saved) });
  assert.ok(again.images.length > 3);
});

test("a video is made once, followed, shown, and never replaces an earlier one", async () => {
  const id = idIn(await save({ title: "Launch: day/night" }));
  assert.match((await chat.use("video_status", { video_id: id })).text, /not made yet/);
  await chat.use("make_video", { video_id: id });
  await chat.use("make_video", { video_id: id });
  assert.equal(renderer.made, 1);
  assert.match((await chat.use("video_status", { video_id: id })).text, /wide video is 0% done/);
  renderer.finish();
  const file = path.join(folder.home, id, "Launch day night - wide.mp4");
  const done = await chat.use("video_status", { video_id: id });
  assert.ok(done.text.includes(file), done.text);
  await chat.use("show_on_computer", { what: "video", video_id: id });
  assert.deepEqual(shown.at(-1), [file, true]);

  await chat.use("save_video", { video_id: id, backdrop: "grid" });
  await chat.use("make_video", { video_id: id });
  assert.equal(renderer.made, 2);
  renderer.finish();
  assert.match((await chat.use("video_status", { video_id: id })).text, /wide 2\.mp4/);
  assert.ok(fs.existsSync(file));

  await chat.use("make_video", { video_id: id, formats: ["9:16"] });
  renderer.finish(new StudioError("The disk is full."));
  assert.match((await chat.use("video_status", { video_id: id })).text, /vertical video failed: The disk is full/);
  await chat.use("make_video", { video_id: id, formats: ["9:16"] });
  assert.equal(renderer.made, 4, "a failed one can be tried again");
});

test("only the work of a studio that is gone is removed", () => {
  const cache = place.at("work");
  const { pid: gone } = spawnSync(process.execPath, ["-e", ""]);
  for (const name of [`render-${process.pid}-a`, `render-${gone}-b`, "node_modules"]) fs.mkdirSync(path.join(cache, name), { recursive: true });
  removeLeftovers(cache);
  assert.deepEqual(fs.readdirSync(cache).sort(), ["node_modules", `render-${process.pid}-a`]);
});

test("a file can be named the way a browser shows it", () => {
  const file = place.at("code/basket/public/logo.png");
  assert.equal(localPath(pathToFileURL(file).href, place.home), file);
  assert.throws(() => localPath("file://another-computer%00/logo.png", place.home), StudioError);
});

test("the pictures have a page of their own for chats that show one", async () => {
  const { tools } = await chat.client.listTools();
  const { uri } = { uri: tools.find(({ name }) => name === "save_video")._meta.ui.resourceUri };
  const { contents } = await chat.client.readResource({ uri });
  assert.equal(contents[0].mimeType, "text/html;profile=mcp-app");
});
