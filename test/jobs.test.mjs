import assert from "node:assert/strict";
import fs from "node:fs";
import { after, before, test } from "node:test";
import { makeStudio } from "./helpers.mjs";

let studio, jobs;
const jobFiles = () => (fs.existsSync(studio.at(".launch-studio/jobs")) ? fs.readdirSync(studio.at(".launch-studio/jobs")) : []);

before(async () => {
  studio = makeStudio();
  fs.writeFileSync(studio.at("scripts/work.mjs"), 'const [ms, code] = process.argv.slice(2).map(Number);\nconsole.log("working");\nsetTimeout(() => process.exit(code), ms);\n');
  jobs = await import(studio.at("scripts/mcp/jobs.mjs"));
});
after(() => studio.remove());

test("quick work answers right away and leaves nothing behind", async () => {
  const good = await jobs.quickJob({ kind: "still", title: "Frame", script: "work.mjs", args: [0, 0] });
  assert.equal(good.status, "done");
  const bad = await jobs.quickJob({ kind: "still", title: "Frame", script: "work.mjs", args: [0, 1] });
  assert.equal(bad.status, "failed");
  assert.equal(bad.log, "working");
  assert.deepEqual(jobFiles(), []);
});

test("work that takes too long becomes a job to wait for, instead of a lost call", async () => {
  const slow = await jobs.quickJob({ kind: "still", title: "Frame", script: "work.mjs", args: [1500, 0] }, 0);
  assert.equal(slow.status, "running");
  assert.equal((await jobs.waitForJob(slow.id, 60)).status, "done");
});

test("only one render runs at a time, and it can be stopped", async () => {
  const id = jobs.startJob({ kind: "export", title: "Export of A", script: "work.mjs", args: [60_000, 0], heavy: true });
  assert.throws(() => jobs.startJob({ kind: "export", title: "Export of B", script: "work.mjs", args: [0, 0], heavy: true }), /"Export of A" is still rendering/);
  while (!jobs.readJob(id).pid) await new Promise((resolve) => setTimeout(resolve, 50));
  jobs.cancelJob(id);
  assert.equal(jobs.readJob(id).status, "cancelled");
});
