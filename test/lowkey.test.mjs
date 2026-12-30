import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import { makeStudio } from "./helpers.mjs";

const run = promisify(execFile);
let studio;
let noNetwork;
/** Every command here runs with a fetch that fails, so a test that reaches for the internet is a failed test. */
const lowkey = (...args) =>
  run(process.execPath, ["--import", noNetwork, studio.at("scripts/lowkey/cli.mjs"), ...args], { cwd: studio.root }).then(
    ({ stdout }) => ({ code: 0, text: stdout }),
    ({ code, stdout, stderr }) => ({ code, text: stdout + stderr }),
  );
const filmsIn = (text) => [...text.matchAll(/^(\S+\/\S+) {2}/gm)].map(([, key]) => key);

before(async () => {
  studio = makeStudio();
  noNetwork = `data:text/javascript,${encodeURIComponent('globalThis.fetch = () => { throw new Error("used the internet"); };')}`;
  await run(process.execPath, [studio.at("scripts/new-video.mjs"), "acme", "launch", "20"], { cwd: studio.root });
});
after(() => studio.remove());

test("the catalog is complete and has nothing from somebody's computer", () => {
  const text = studio.read("references/lowkey/catalog.json");
  const { videos, videoCount, tags } = JSON.parse(text);
  assert.equal(videos.length, videoCount);
  assert.ok(videos.length > 100 && tags.length > 10);
  for (const film of videos) assert.ok(film.title && film.url.startsWith("https://lowkey.so/") && film.breakdown && film.chapters.length, film.path);
  assert.doesNotMatch(text, /\/Users\/|\/home\/|file:\/\//);
});

test("search puts the films that fit first", async () => {
  const review = filmsIn((await lowkey("search", "developer tool code review")).text).slice(0, 3);
  for (const film of ["linear/diffs", "coderabbit/series-c"]) assert.ok(review.includes(film), review.join(", "));
  assert.match(filmsIn((await lowkey("search", "calendar scheduling")).text)[0], /^amie\//);
  assert.equal(filmsIn((await lowkey("search", "product", "ui", "--limit", "3")).text).length, 3);
  const tagged = await lowkey("search", "--tag", "3d", "--limit", "5");
  assert.equal(tagged.text.match(/Tags: .*\b3d\b/g).length, 5);
});

test("search says so when nothing fits, instead of offering the most viewed films", async () => {
  assert.match((await lowkey("search", "a zzyzx for the qwertyuiop")).text, /^No film matches/);
  const { code, text } = await lowkey("search", "x", "--tag", "no-such-tag");
  assert.equal(code, 1);
  assert.match(text, /No tag called "no-such-tag"\. Tags: ai, /);
});

test("show finds a film by name or link", async () => {
  for (const name of ["linear/diffs", "https://lowkey.so/linear/diffs?t=7", "Linear Diffs"]) {
    const { text } = await lowkey("show", name);
    assert.match(text, /^## Linear: Linear Diffs/, name);
    assert.match(text, /Chapters:\n\n- 0:00 /);
  }
  const missing = await lowkey("show", "nobody/nothing");
  assert.equal(missing.code, 1);
  assert.match(missing.text, /No film called/);
});

test("refs fills in the references of a new video, and never writes over somebody's notes", async () => {
  const file = "src/projects/acme/launch/REFERENCES.md";
  assert.match(studio.read(file), /pnpm ref:lowkey refs .* --video acme\/launch/);
  const saved = await lowkey("refs", "linear/diffs", "attio/ask-attio", "mobbin/mcp", "--video", "acme/launch");
  assert.equal(saved.code, 0, saved.text);
  const page = studio.read(file);
  assert.deepEqual([...page.matchAll(/^\| .* \| https:\/\/lowkey\.so\/(\S+) \|/gm)].map(([, key]) => key), ["linear/diffs", "attio/ask-attio", "mobbin/mcp"]);

  const again = await lowkey("refs", "3d hardware", "--video", "acme/launch");
  assert.equal(again.code, 1);
  assert.match(again.text, /already has references/);
  assert.equal(studio.read(file), page);
  assert.equal((await lowkey("refs", "3d hardware", "--video", "acme/launch", "--force")).code, 0);
  assert.notEqual(studio.read(file), page);

  assert.match((await lowkey("refs", "linear/diffs", "--video", "acme/nothing")).text, /No video called/);
  await lowkey("refs", "developer tool", "--out", "notes/films.md");
  assert.equal(studio.read("notes/films.md").match(/^## /gm).length, 4);
});

test("pictures of films stay out of Git", () => {
  assert.match(fs.readFileSync(studio.at(".gitignore"), "utf8"), /^references\/lowkey\/\.cache\/$/m);
});
