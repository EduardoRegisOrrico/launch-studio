#!/usr/bin/env node
/**
 * Renders production deliverables for a registered Remotion composition:
 *  1. Full-size master MP4 (social / X / YouTube)
 *  2. Web-optimized changelog MP4 (muted H.264, faststart, 1280 px on the long side)
 *  3. Poster frame PNG (for <video poster="..." />)
 *
 * The master is rendered from lossless PNG frames in BT.709, so brand colors and small
 * UI text survive. Its audio is mastered with scripts/mastering.json: rendered to WAV,
 * gained to the target loudness, peaks caught by a lookahead limiter, muxed back as one
 * AAC encode.
 *
 * With --transparent it writes the film without its background instead, to lay over something else:
 *  1. .mov (ProRes 4444) for a video editor, with sound
 *  2. .webm (VP9) for Chrome, Edge and Firefox
 *  3. -safari.mov (HEVC) for Safari, only on a Mac
 *
 * Usage:
 *   pnpm export <CompositionId> [outDir] [posterFrame] [--transparent]
 * Example:
 *   pnpm export MyApp-SummerLaunch out/my-app 95
 */
import { execFile, execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { ROOT, localBin } from "./lib/studio.mjs";
import { exportTransparent } from "./lib/transparent.mjs";

const transparent = process.argv.includes("--transparent");
const [compositionId, outDirArg = "out", posterFrame = "45"] = process.argv.slice(2).filter((arg) => arg !== "--transparent");

if (!compositionId || compositionId.startsWith("--")) {
  console.error("Usage: pnpm export <CompositionId> [outDir=out] [posterFrame=45] [--transparent]");
  process.exit(1);
}

const outDir = path.resolve(process.cwd(), outDirArg);
fs.mkdirSync(outDir, { recursive: true });

const safeName = compositionId.toLowerCase();
if (transparent) {
  const { files, problem } = exportTransparent(compositionId, path.join(outDir, `${safeName}-transparent`));
  console.log("\nDone:");
  for (const { file, use } of files) console.log(`  ${file} (${(fs.statSync(file).size / (1024 * 1024)).toFixed(2)} MB): ${use}`);
  if (problem) console.error(`\n${problem}`);
  process.exit(problem ? 1 : 0);
}
const masterMp4 = path.join(outDir, `${safeName}.mp4`);
const changelogMp4 = path.join(outDir, `${safeName}-changelog.mp4`);
const posterPng = path.join(outDir, `${safeName}-poster.png`);

const remotion = (...args) => execFileSync(localBin("remotion"), args, { cwd: ROOT, stdio: "inherit" });
const remotionQuiet = (...args) => promisify(execFile)(localBin("remotion"), args, { cwd: ROOT, maxBuffer: 1 << 26 });

/** ffmpeg's EBU R128 report for a media file's audio (printed on stderr). */
const ebur128 = (file) => {
  const res = spawnSync("ffmpeg", ["-nostats", "-i", file, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"], {
    encoding: "utf8",
  });
  if (res.status !== 0) throw new Error(`ffmpeg ebur128 failed on ${file}:\n${res.stderr}`);
  return res.stderr;
};
/** Integrated loudness (LUFS) and true peak (dBTP) from the report's summary. */
const parseLoudness = (report) => {
  const summary = report.slice(report.lastIndexOf("Summary:"));
  return {
    lufs: Number(/I:\s*(-?[\d.]+) LUFS/.exec(summary)?.[1]),
    truePeak: Number(/Peak:\s*(-?[\d.]+) dBFS/.exec(summary)?.[1]),
  };
};
/** Below this the track is silence (ebur128 reports -70 for a video without sound). */
const SILENCE_LUFS = -60;

const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "launch-studio-export-"));
try {
  console.log("\n[1/4] Bundling once for every render");
  const bundle = path.join(workDir, "bundle");
  remotion("bundle", "src/index.ts", `--out-dir=${bundle}`, "--log=error");

  console.log(`\n[2/4] Rendering master -> ${masterMp4}`);
  remotion(
    "render", bundle, compositionId, masterMp4,
    "--image-format=png", "--color-space=bt709", "--crf=16", "--x264-preset=slow",
  );

  console.log(`\n[3/4] Poster (#${posterFrame}) and audio master`);
  const wav = path.join(workDir, "premaster.wav");
  await Promise.all([
    remotionQuiet("still", bundle, compositionId, posterPng, `--frame=${posterFrame}`, "--log=error"),
    remotionQuiet("render", bundle, compositionId, wav, "--codec=wav", "--log=error"),
  ]);

  const masteringPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "mastering.json");
  const settings = JSON.parse(fs.readFileSync(masteringPath, "utf8"));
  const { lufs, ceiling, attack = 2, release = 40 } = settings[compositionId] ?? settings._default;
  const before = parseLoudness(ebur128(wav));
  if (!(before.lufs > SILENCE_LUFS)) {
    console.log("  No sound in this composition, mastering skipped.");
  } else {
    const mastered = path.join(workDir, "mastered.mp4");
    const gain = lufs - before.lufs;
    execFileSync(
      "ffmpeg",
      [
        "-v", "error", "-y",
        "-i", masterMp4,
        "-i", wav,
        "-map", "0:v", "-map", "1:a",
        "-af", `volume=${gain.toFixed(2)}dB,alimiter=limit=${(10 ** (ceiling / 20)).toFixed(4)}:attack=${attack}:release=${release}:level=false:latency=1`,
        "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart",
        mastered,
      ],
      { stdio: "inherit" },
    );
    fs.copyFileSync(mastered, masterMp4);
    const after = parseLoudness(ebur128(masterMp4));
    console.log(
      `  pre-master ${before.lufs} LUFS → gain ${gain >= 0 ? "+" : ""}${gain.toFixed(1)} dB → master ${after.lufs} LUFS, true peak ${after.truePeak} dBTP`,
    );
  }

  console.log(`\n[4/4] Creating web/changelog-optimized MP4 -> ${changelogMp4}`);
  execFileSync(
    "ffmpeg",
    [
      "-v", "error", "-y",
      "-i", masterMp4,
      "-sws_flags", "lanczos",
      "-vf",
      // long side 1280: 1280×720 for 16:9, 720×1280 for 9:16
      "scale='if(gte(iw,ih),1280,-2)':'if(gte(iw,ih),-2,1280)'",
      "-c:v", "libx264", "-preset", "slow", "-crf", "22", "-pix_fmt", "yuv420p",
      "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
      "-movflags", "+faststart", "-an",
      changelogMp4,
    ],
    { stdio: "inherit" },
  );
} finally {
  fs.rmSync(workDir, { recursive: true, force: true });
}

const describe = (file) => {
  const probe = spawnSync(
    "ffprobe",
    ["-v", "error", "-select_streams", "v", "-show_entries", "stream=width,height,color_space", "-of", "csv=p=0", file],
    { encoding: "utf8" },
  );
  const [width, height, color] = probe.stdout.trim().split(",");
  const size = `${(fs.statSync(file).size / (1024 * 1024)).toFixed(2)} MB`;
  return `${file} (${width}×${height}${file.endsWith(".mp4") ? `, ${color}` : ""}, ${size})`;
};

console.log("\nDone:");
console.log(`  Master:     ${describe(masterMp4)}`);
console.log(`  Changelog:  ${describe(changelogMp4)}`);
console.log(`  Poster PNG: ${describe(posterPng)}`);
