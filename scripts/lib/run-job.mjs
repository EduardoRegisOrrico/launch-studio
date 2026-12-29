/** Runs one job from jobs.mjs and writes down how it ended. Arguments: <state.json> <log file> */
import { spawn } from "node:child_process";
import fs from "node:fs";
import { writeState } from "./jobs.mjs";

const [stateFile, logFile] = process.argv.slice(2);
const read = () => JSON.parse(fs.readFileSync(stateFile, "utf8"));
const update = (changes) => writeState(stateFile, { ...read(), ...changes });

if (read().status !== "running") process.exit(); // cancelled before it began
update({ pid: process.pid });
const log = fs.openSync(logFile, "a");
const child = spawn(process.execPath, read().command, { windowsHide: true, stdio: ["ignore", log, log] });

child.on("error", (error) => {
  fs.writeSync(log, `${error.message}\n`);
  update({ status: "failed", endedAt: new Date().toISOString() });
});
child.on("exit", (code) => {
  if (read().status === "running") update({ status: code === 0 ? "done" : "failed", endedAt: new Date().toISOString() });
});
