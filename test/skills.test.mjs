import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const SKILLS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../skills");
const sheet = (...args) => execFileSync(process.execPath, [path.join(SKILLS, "song-cut/scripts/song-sheet.mjs"), ...args], { encoding: "utf8" });
let dir;

before(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "launch-studio-skills-"));
  // A kick on every beat at 121.3 BPM, the first one at 0.4 s.
  const beat = `mod(max(t-0.4,0),60/121.3)`;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `aevalsrc='if(gte(t,0.4),0.7*sin(2*PI*70*${beat})*exp(-18*${beat}),0)':d=30:s=44100`, path.join(dir, "kicks.wav")]);
});
after(() => fs.rmSync(dir, { recursive: true, force: true }));

test("song-cut measures the tempo with decimals, and the first beat", () => {
  const output = sheet(path.join(dir, "kicks.wav"));
  const tempo = Number(output.match(/Tempo\s+([\d.]+) BPM/)?.[1]);
  const first = Number(output.match(/First beat\s+([\d.]+) s/)?.[1]);
  assert.ok(Math.abs(tempo - 121.3) < 0.1, output);
  assert.ok(Math.abs(first - 0.4) < 0.02, output);
});

test("song-cut says which changes are late", () => {
  const beat = (n) => Math.round((0.4 + (n * 60) / 121.3) * 30);
  const output = sheet(path.join(dir, "kicks.wav"), "--bpm", "121.3", "--one", "0.4", "--events", [beat(4), beat(8) + 2].join(","));
  assert.match(output, /\bok\b/);
  assert.match(output, /LATE/);
});

test("every skill has a name that matches its folder, and links that lead somewhere", () => {
  for (const skill of fs.readdirSync(SKILLS).filter((name) => !name.startsWith("."))) {
    const text = fs.readFileSync(path.join(SKILLS, skill, "SKILL.md"), "utf8");
    assert.match(text, new RegExp(`^---\\r?\\nname: ${skill}\\r?\\ndescription: .{40,1024}\\r?\\n`), skill);
    for (const file of fs.readdirSync(path.join(SKILLS, skill)).filter((name) => name.endsWith(".md"))) {
      for (const [, link] of fs.readFileSync(path.join(SKILLS, skill, file), "utf8").matchAll(/\]\((\.{1,2}\/[^)#\s]+)/g)) {
        assert.ok(fs.existsSync(path.join(SKILLS, skill, link)), `${skill}/${file} links to ${link}`);
      }
    }
  }
});
