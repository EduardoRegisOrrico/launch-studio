import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { after, before, test } from "node:test";
import { identify, openFolder } from "../scripts/chat/files.mjs";
import { localPath, projectReader } from "../scripts/chat/projects.mjs";
import { ROOT, StudioError } from "../scripts/lib/studio.mjs";
import { storyboardSchema } from "../src/components/storyboard/schema.mjs";
import { PNG, chatWith, makeHome, makeVoice } from "./chat.helpers.mjs";
import { fakeService } from "./helpers.mjs";
import { EXAMPLE } from "./storyboard.fixture.mjs";

let place;
let github;
let folder;
let tools;
let chat;
const drawn = [];
const made = [];
/** Drawing is tested in chat-render.test.mjs, and making a video in chat.test.mjs. */
const renderer = {
  async frames(film, _format, moments) {
    drawn.push(film);
    return { pictures: moments.map(() => PNG), notes: [] };
  },
};

before(async () => {
  place = makeHome();
  process.env.LAUNCH_STUDIO_VOICE = makeVoice(place);
  const [{ createTools }, { createNarrator }] = await Promise.all([import("../scripts/chat/tools.mjs"), import("../scripts/chat/narration.mjs")]);
  github = await fakeService({
    "GET /repos/acme/open": () => [200, { default_branch: "main", description: "An open project" }],
    "GET /repos/acme/open/git/trees/main": () => [200, { tree: [{ type: "blob", path: "README.md", size: 9 }, { type: "blob", path: "src/theme.css", size: 9 }, { type: "blob", path: "link.md", mode: "120000", size: 4 }, { type: "blob", path: ".env", size: 9 }] }],
    "GET /acme/open/main/README.md": () => [200, Buffer.from("# Open")],
    "GET /acme/open/main/src/theme.css": () => [200, Buffer.from(":root{--brand:#123456}")],
  });
  Object.assign(process.env, { GITHUB_API_BASE: github.url, GITHUB_RAW_BASE: github.url });
  folder = openFolder(place.at("made"));
  tools = createTools({
    folder,
    renderer,
    projects: projectReader({ home: place.home }),
    film: createNarrator({ folder, cacheDir: place.at("cache") }),
    make: async (id, formats) => (made.push([id, formats]), "It is still being made."),
    status: async () => undefined,
  });
  chat = chatWith(tools);
});
after(() => {
  github.close();
  place.remove();
});

const save = (changes = {}) => chat.use("save_video", { ...EXAMPLE, ...changes });
const idIn = ({ text }) => /video_id "([^"]+)"/.exec(text)?.[1];

test("the guide and the tools only name tools that exist", () => {
  const names = new Set([...tools.list().map(({ name }) => name), "video_id"]);
  const said = `${fs.readFileSync(path.join(ROOT, "scripts/chat/guide.md"), "utf8")} ${tools.list().map(({ description, input }) => description + JSON.stringify(input)).join(" ")}`;
  for (const [, name] of said.matchAll(/\b((?:get|list|read|add|save|look|make|video|show|delete|try)_[a-z_]+)\b/g)) assert.ok(names.has(name), name);
  for (const { name, description } of tools.list()) assert.ok(description.length > 25, name);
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
  const look = t.mock.method(fs.realpathSync, "native", (file) => file);
  const elsewhere = [String.raw`\\server\share`, "//server/share", String.raw`\/server\share`, String.raw`\\?\UNC\server\share`, String.raw`\\.\UNC\server\share`, String.raw`\??\UNC\server\share`, "/??/UNC/server/share", String.raw`\??\C:\code`, "file://server/share", "file:////server/share"];
  for (const asked of elsewhere) assert.throws(() => localPath(asked, "C:\\Users\\me"), StudioError, asked);
  assert.equal(look.mock.callCount(), 0);
  assert.equal(localPath(String.raw`C:\Users\me\code`, "C:\\Users\\me"), String.raw`C:\Users\me\code`, "a folder on this computer is still opened");
});

test("a picture full of comments does not stop the studio", () => {
  const drawing = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 12"></svg>';
  assert.equal(identify(Buffer.from(`<?xml version="1.0"?>\n<!-- one -->\n<!-- two > - -- -->${drawing}`)).width, 24);
  const start = performance.now();
  assert.equal(identify(Buffer.from(`${"<!---->".repeat(29)} nothing drawn here`)), null);
  assert.ok(performance.now() - start < 500);
});

test("only a folder that is a project opens, and links in it lead nowhere", async () => {
  place.write("Documents/diary.txt", "never-show-this");
  place.write("elsewhere/hosts.html", "never-show-this");
  fs.symlinkSync(place.at("elsewhere"), place.at("code/basket/linked"), "junction");
  for (const project of ["~", "~/Documents", "~/nothing-here", "~/Documents/diary.txt"]) {
    const answer = await chat.use("read_project", { project });
    assert.ok(answer.isError, project);
    assert.doesNotMatch(answer.text, /never-show-this/);
  }
  assert.doesNotMatch((await chat.use("read_project", { project: "~/code/basket", find: "hosts" })).text, /linked/);
  assert.ok((await chat.use("add_files", { files: ["~/Documents/diary.txt"] })).isError, "a text is not a picture, a font or a sound");
});

test("a public project on GitHub opens by its address, and is listed once", async () => {
  const { text } = await chat.use("read_project", { project: "https://github.com/acme/open" });
  assert.match(text, /--brand:#123456/);
  await chat.use("read_project", { project: "acme/open", files: ["README.md", "link.md", ".env"] });
  assert.equal(github.count("GET", "/repos/acme/open/git/trees/main"), 1);
  assert.equal(github.count("GET", "/acme/open/main/.env"), 0);
});

test("a private project says how to share it, without a key", async () => {
  const closed = await chat.use("read_project", { project: "acme/secret" });
  assert.ok(closed.isError);
  assert.match(closed.text, /own GitHub connector/);
  assert.match(closed.text, /Never ask for a key/);
});

test("files are judged by content and never replace each other", async () => {
  assert.match((await chat.use("add_files", { project: "~/code/basket", files: ["public/logo.png"] })).text, /logo\.png \(picture, 2 x 2\)/);
  place.write("Desktop/logo.png", Buffer.concat([PNG, Buffer.from("other")]));
  assert.match((await chat.use("add_files", { files: ["~/Desktop/logo.png"] })).text, /logo-2\.png/);
  assert.match((await chat.use("add_files", { files: ["~/Desktop/logo.png"] })).text, /logo-2\.png/, "the same file is not copied twice");
  place.write("Desktop/page.png", "<html><script>alert(1)</script></html>".padEnd(80));
  assert.ok((await chat.use("add_files", { files: ["~/Desktop/page.png"] })).isError);
  // Copied in by the chat, with the name the person gave it.
  place.write("made/Files/Tela Início.png", PNG);
  place.write("made/Files/notes.txt", "a list of things to do today, nothing more");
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
  assert.equal(idIn(await chat.use("save_video", { video_id: id, title: "New name" })), id);
  const open = JSON.parse((await chat.use("read_video", { video_id: id })).text);
  assert.deepEqual(open, JSON.parse(JSON.stringify({ ...storyboardSchema.parse(EXAMPLE), title: "New name" })));
  assert.equal(idIn(await save()), "shared-lists-in-basket-2");
  assert.equal(idIn(await save({ title: "日本語" })), "video");
  assert.equal(idIn(await save({ title: "Files" })), "files-2", "the folder with the person's files keeps its name");
  assert.match((await chat.use("video_status", { video_id: id })).text, /not made yet/);
  await chat.use("make_video", { video_id: id, formats: ["9:16", "9:16"] });
  assert.deepEqual(made.at(-1), [id, ["9:16"]]);
});

test("empty optional texts count as left out", async () => {
  const [title, first, ...rest] = EXAMPLE.scenes;
  const saved = await save({ title: "Filled in", brand: { ...EXAMPLE.brand, logo: "" }, scenes: [{ ...title, above: "", say: "" }, { ...first, headline: " ", steps: [{ at: 1, do: "wide", target: "", text: "", add: "" }] }, ...rest] });
  assert.ok(!saved.isError, saved.text);
  const missing = await save({ scenes: [title, { ...first, steps: [{ at: 1, do: "click", target: "" }] }, ...rest] });
  assert.match(missing.text, /step "click" at 1 s: say what it acts on/);
  const { input } = tools.list().find(({ name }) => name === "save_video");
  assert.match(JSON.stringify(input), /A CSS selector in the HTML/, "chats still read what each part is for");
});

test("a broken plan is not saved, and the answer says what to fix", async () => {
  const before = (await chat.use("list_videos")).text;
  for (const [changes, expected] of [
    [{ brand: { ...EXAMPLE.brand, colors: { ...EXAMPLE.brand.colors, primary: "red;} body{display:none" } } }, /CSS color/],
    [{ brand: { ...EXAMPLE.brand, logoSvg: undefined, logo: "missing.png" } }, /no file called "missing\.png"/],
    [{ scenes: [{ type: "title", seconds: 2, text: "Hi" }, { type: "screen", seconds: 5, screen: "nope" }] }, /no screen called "nope"/],
    [{ scenes: [{ type: "title", seconds: 2, text: "Hi" }, { type: "outro", seconds: 2, headline: "Bye" }] }, /6 to 40 s/],
    [{ scenes: EXAMPLE.scenes.map((scene) => ({ ...scene, say: "Hello." })) }, /there is no voice/],
    [{ voice: { language: "en", file: "missing.mp3" } }, /voice\.file: there is no file called "missing\.mp3"/],
    [{ voice: { language: "klingon" } }, /voice\.language/],
  ]) {
    const answer = await save(changes);
    assert.ok(answer.isError, String(expected));
    assert.match(answer.text, expected);
  }
  for (const id of ["../../code/basket", "Files", "..", "nope"]) assert.match((await chat.use("read_video", { video_id: id })).text, /no video with the id/);
  assert.equal((await chat.use("list_videos")).text, before);
});

test("a scene that speaks gets the time its words need, and the answer says when each part is heard", async () => {
  const long = "Share the list once with everyone at home. Then all of you add to it, and nobody buys the same thing twice.";
  const saved = await save({ title: "With a voice", voice: { language: "en" }, scenes: EXAMPLE.scenes.map((scene, i) => ({ ...scene, ...(i === 0 ? { say: "You both bought milk." } : i === 1 ? { captions: [], say: long } : {}) })) });
  assert.ok(!saved.isError, saved.text);
  const { storyboard, narration } = drawn.at(-1);
  const [title, share] = narration.lines;
  assert.deepEqual([title.scene, share.scene], [0, 1]);
  assert.equal(title.captioned, false, "the title already shows these words");
  assert.equal(share.captioned, true);
  assert.equal(share.phrases.map(({ text }) => text).join(" "), long);
  assert.ok(share.at + share.seconds <= storyboard.scenes[1].seconds, "the voice ends before the cut");
  assert.equal(storyboard.scenes[1].seconds % 0.5, 0, "the cut is still on the beat");
  assert.match(saved.text, /Scene 2 \([\d.]+ s, longer than the 4\.5 s you gave it\): 0\.3 "Share the list once/);
  assert.equal(folder.read(idIn(saved)).scenes[1].seconds, 4.5, "the plan keeps what the chat asked for");
  assert.equal(fs.readFileSync(share.file).subarray(0, 4).toString(), "RIFF");
});

test("one recording is cut into its scenes, and a wrong one is reported", async () => {
  const { speak } = await import("../scripts/voice/speech.mjs");
  const { wav } = await import("../scripts/audio/synth.mjs");
  const say = ["You both bought milk again.", "Share one list with everyone at home."];
  const read = say.map((text) => speak(text, { speaker: "M1", language: "en" }).samples);
  const quiet = new Float32Array(44_100 * 0.8);
  const file = Float32Array.from([quiet, read[0], quiet, read[1], quiet].flatMap((part) => [...part]));
  place.write("made/Files/me.wav", wav([file], 44_100));
  const scenes = EXAMPLE.scenes.map((scene, i) => ({ ...scene, ...(say[i] ? { say: say[i] } : {}), ...(scene.captions ? { captions: [] } : {}) }));
  const saved = await save({ title: "My own voice", voice: { language: "en", file: "me.wav" }, scenes });
  assert.ok(!saved.isError, saved.text);
  assert.doesNotMatch(saved.text, /Problems to fix/);
  drawn.at(-1).narration.lines.forEach(({ seconds }, i) => assert.ok(Math.abs(seconds - read[i].length / 44_100) < 0.35, `${seconds} s for a line of ${read[i].length / 44_100} s`));

  const wrong = await save({ title: "Other words", voice: { language: "en", file: "me.wav" }, scenes: scenes.map((scene, i) => (say[i] ? { ...scene, say: i ? "Zebras jump quickly over fuzzy vexing quartz." : "Wholly different things happen elsewhere." } : scene)) });
  assert.match(wrong.text, /me\.wav does not seem to say exactly/);
});

test("the free voices can be heard before choosing", async () => {
  const { text } = await chat.use("try_voices", { text: "Two people, one list.", language: "en", speakers: ["F4", "M1"] });
  const files = [...text.matchAll(/^- \w\d, .+?: (.+\.mp3)$/gm)].map(([, file]) => file);
  assert.equal(files.length, 2, text);
  for (const file of files) assert.ok(fs.statSync(file).size > 5000);
  assert.deepEqual(fs.readdirSync(path.dirname(files[0])).filter((name) => name.endsWith(".wav")), []);
});

test("a file can be named the way a browser shows it", () => {
  const file = place.at("code/basket/public/logo.png");
  assert.equal(localPath(pathToFileURL(file).href, place.home), file);
  assert.throws(() => localPath("file://another-computer%00/logo.png", place.home), StudioError);
});
