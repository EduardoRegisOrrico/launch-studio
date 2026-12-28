#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const hoursFlag = args.findIndex((arg) => arg === "--older-than-hours");
const olderThanHours =
  hoursFlag === -1 ? 0 : Math.max(0, Number(args[hoursFlag + 1]) || 0);
const cutoffMs = Date.now() - olderThanHours * 60 * 60 * 1000;

const TARGETS = ["public/projects", "public/scratch", "out"];
/** AI clips cost credits, and the person's own clips take them time to send again. Both stay unless asked for. */
const KEPT = { generated: "--include-generated", own: "--include-own" };

function walk(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".mp4")) files.push(full);
  }
  return files;
}

const removed = [];
const kept = [];
for (const rel of TARGETS) {
  for (const file of walk(path.join(ROOT, rel))) {
    const flag = KEPT[path.basename(path.dirname(file))];
    if (flag && !args.includes(flag)) {
      kept.push(file);
      continue;
    }
    const stat = fs.statSync(file);
    if (olderThanHours > 0 && stat.mtimeMs > cutoffMs) continue;
    fs.unlinkSync(file);
    removed.push({
      path: path.relative(ROOT, file),
      bytes: stat.size,
    });
  }
}

if (kept.length) {
  console.log(`Kept ${kept.length} clip(s) in generated/ and own/. To delete them too: pnpm media:clean ${Object.values(KEPT).join(" ")}`);
}

if (!removed.length) {
  console.log(
    olderThanHours > 0
      ? `No MP4s older than ${olderThanHours}h under public/projects, public/scratch, or out/.`
      : "No MP4s found under public/projects, public/scratch, or out/.",
  );
  process.exit(0);
}

const total = removed.reduce((sum, file) => sum + file.bytes, 0);
for (const file of removed) {
  console.log(`deleted ${file.path} (${(file.bytes / (1024 * 1024)).toFixed(1)} MB)`);
}
console.log(`Removed ${removed.length} MP4 file(s), ${(total / (1024 * 1024)).toFixed(1)} MB.`);
