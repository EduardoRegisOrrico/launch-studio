import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROOT, StudioError } from "./studio.mjs";

/**
 * A video takes minutes, longer than a chat waits for one command. It is made as a job in a process
 * of its own, so it finishes when the chat stopped waiting. State and log are files in
 * .launch-studio/jobs/.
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

export function startJob({ kind, title, script, args }) {
  fs.mkdirSync(DIR, { recursive: true });
  const id = `${kind}-${randomBytes(4).toString("hex")}`;
  writeState(stateFile(id), { id, kind, title, status: "running", startedAt: new Date().toISOString(), command: [path.resolve(ROOT, "scripts", script), ...args.map(String)] });
  spawn(process.execPath, [RUNNER, stateFile(id), logFile(id)], { cwd: ROOT, detached: true, windowsHide: true, stdio: "ignore" }).unref();
  return id;
}

export const jobLog = (id) => (fs.existsSync(logFile(id)) ? fs.readFileSync(logFile(id), "utf8").split("\n").filter(Boolean) : []);

export async function waitForJob(id, seconds) {
  const until = Date.now() + seconds * 1000;
  for (;;) {
    const job = readJob(id);
    if (job.status !== "running" || Date.now() >= until) return job;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}
