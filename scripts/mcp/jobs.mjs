import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROOT, StudioError } from "../lib/studio.mjs";
import { sleep } from "../providers/http.mjs";

/**
 * Renders and clips take minutes, longer than an agent waits for one tool call. They run as
 * jobs in a process of their own, so they finish (and a paid clip is saved) even when the
 * agent's session ends. State and log are files in .launch-studio/jobs/.
 */
const DIR = path.join(ROOT, ".launch-studio", "jobs");
const RUNNER = fileURLToPath(new URL("./run-job.mjs", import.meta.url));

const stateFile = (id) => path.join(DIR, `${id}.json`);
const logFile = (id) => path.join(DIR, `${id}.log`);

/** Written aside and renamed, so a reader never sees half a file. */
export function writeState(file, job) {
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(job, null, 2));
  fs.renameSync(`${file}.tmp`, file);
}

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

export function readJob(id) {
  if (!/^[a-z]+-[0-9a-f]{8}$/.test(id) || !fs.existsSync(stateFile(id))) throw new StudioError(`No job called "${id}".`);
  const job = JSON.parse(fs.readFileSync(stateFile(id), "utf8"));
  if (job.status === "running" && job.pid && !alive(job.pid)) job.status = "interrupted";
  return job;
}

export const listJobs = () =>
  (fs.existsSync(DIR) ? fs.readdirSync(DIR) : [])
    .filter((name) => name.endsWith(".json"))
    .map((name) => readJob(name.slice(0, -5)))
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));

/** `heavy` jobs render video and use the whole computer, so only one runs at a time. */
export function startJob({ kind, title, script, args, heavy = false }) {
  const busy = heavy && listJobs().find((job) => job.heavy && job.status === "running");
  if (busy) throw new StudioError(`"${busy.title}" is still rendering (job ${busy.id}). Wait for it with job_status, then try again.`);
  fs.mkdirSync(DIR, { recursive: true });
  const id = `${kind}-${randomBytes(4).toString("hex")}`;
  const job = { id, kind, title, heavy, status: "running", startedAt: new Date().toISOString(), command: [path.resolve(ROOT, "scripts", script), ...args.map(String)] };
  writeState(stateFile(id), job);
  const child = spawn(process.execPath, [RUNNER, stateFile(id), logFile(id)], { cwd: ROOT, detached: true, stdio: "ignore" });
  child.unref();
  return id;
}

/** The end of the job's log, without progress bars drawing over themselves. */
export function jobLog(id, lines = 40) {
  if (!fs.existsSync(logFile(id))) return "";
  const text = fs.readFileSync(logFile(id), "utf8").replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");
  const kept = text.split("\n").map((line) => line.split("\r").at(-1).trimEnd()).filter(Boolean);
  return kept.filter((line, i) => !/^(Rendered|Encoded|Bundling) .*\d/.test(line) || !/^(Rendered|Encoded|Bundling) .*\d/.test(kept[i + 1] ?? "")).slice(-lines).join("\n");
}

export async function waitForJob(id, seconds) {
  const until = Date.now() + seconds * 1000;
  for (;;) {
    const job = readJob(id);
    if (job.status !== "running" || Date.now() >= until) return job;
    await sleep(500);
  }
}

/**
 * For work that is usually quick: waits for it, and leaves nothing behind when it ends in time.
 * Agents drop a tool call after about a minute, and a busy computer or a first render can take longer.
 */
export async function quickJob(options, seconds = Number(process.env.LAUNCH_STUDIO_QUICK_SECONDS ?? 45)) {
  const id = startJob(options);
  const { status } = await waitForJob(id, seconds);
  if (status === "running") return { id, status };
  const log = jobLog(id);
  for (const file of [stateFile(id), logFile(id)]) fs.rmSync(file, { force: true });
  return { id, status, log };
}

export function cancelJob(id) {
  const job = readJob(id);
  if (job.status !== "running") throw new StudioError(`Job ${id} is not running (${job.status}).`);
  writeState(stateFile(id), { ...job, status: "cancelled", endedAt: new Date().toISOString() });
  // The runner leads its own process group, so this also stops the renderer it started.
  if (job.pid) process.kill(-job.pid, "SIGTERM");
  return job;
}
