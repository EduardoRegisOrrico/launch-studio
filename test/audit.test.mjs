import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import { after, before, test } from "node:test";
import { makeStudio } from "./helpers.mjs";

let studio;
const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);
const audit = (file) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [studio.at("scripts/audit.mjs"), file, "--out", studio.at("audit", file)], { cwd: studio.root, encoding: "utf8" });
  return { code: status, output: stdout + stderr, report: () => JSON.parse(fs.readFileSync(studio.at("audit", file, "report.json"), "utf8")) };
};

before(() => {
  studio = makeStudio();
  ffmpeg("-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=4", "-g", "60", "-pix_fmt", "yuv420p", studio.at("whole.mp4"));
  // Without re-encoding, the cut has to keep the frames since the last keyframe and hide them.
  ffmpeg("-ss", "1", "-i", studio.at("whole.mp4"), "-c", "copy", studio.at("trimmed.mp4"));
});

after(() => studio.remove());

test("audits a trimmed file by the frames it shows, not by the ones it holds", () => {
  const packets = Number(execFileSync("ffprobe", ["-v", "error", "-count_packets", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", studio.at("trimmed.mp4")]).toString());
  assert.equal(packets, 120);
  const { code, output, report } = audit("trimmed.mp4");
  assert.equal(code, 0, output);
  assert.equal(report().frames, 90);
  assert.equal(report().durationSec, 3);
  assert.equal(audit("whole.mp4").report().frames, 120);
});
