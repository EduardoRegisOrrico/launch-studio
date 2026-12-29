import assert from "node:assert/strict";
import fs from "node:fs";
import { after, before, test } from "node:test";
import { makeStudio } from "./helpers.mjs";

let studio, jobs;
before(async () => {
  studio = makeStudio();
  fs.writeFileSync(studio.at("scripts/work.mjs"), 'const [ms, code] = process.argv.slice(2).map(Number);\nconsole.log("working");\nsetTimeout(() => process.exit(code), ms);\n');
  jobs = await import(studio.at("scripts/lib/jobs.mjs"));
});
after(() => studio.remove());

test("work goes on when nobody waits for it, and says how it ended", async () => {
  const id = jobs.startJob({ kind: "video", title: "A", script: "work.mjs", args: [1500, 0] });
  assert.equal((await jobs.waitForJob(id, 0)).status, "running");
  assert.equal((await jobs.waitForJob(id, 60)).status, "done");
  assert.deepEqual(jobs.jobLog(id), ["working"]);
  const bad = jobs.startJob({ kind: "video", title: "B", script: "work.mjs", args: [0, 1] });
  assert.equal((await jobs.waitForJob(bad, 60)).status, "failed");
  assert.deepEqual(jobs.listJobs().map(({ title }) => title), ["B", "A"]);
});

test("quick work answers right away and leaves nothing behind", async () => {
  const files = () => fs.readdirSync(studio.at(".launch-studio/jobs")).length;
  const before = files();
  assert.equal((await jobs.quickJob({ kind: "still", title: "Frame", script: "work.mjs", args: [0, 0] })).status, "done");
  const bad = await jobs.quickJob({ kind: "still", title: "Frame", script: "work.mjs", args: [0, 1] });
  assert.deepEqual([bad.status, bad.log], ["failed", ["working"]]);
  assert.equal(files(), before);
  // Work that takes too long becomes a job to wait for, instead of a lost call.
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
  assert.throws(() => jobs.cancelJob(id), /not running/);
});

test("work that stopped with the computer is not waited for", async () => {
  const id = jobs.startJob({ kind: "video", title: "C", script: "work.mjs", args: [60_000, 0] });
  while (!jobs.readJob(id).pid) await new Promise((resolve) => setTimeout(resolve, 50));
  process.kill(jobs.readJob(id).pid, "SIGKILL");
  assert.equal((await jobs.waitForJob(id, 10)).status, "interrupted");
});
