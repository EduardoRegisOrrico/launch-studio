#!/usr/bin/env node
/**
 * Automated High-DPI Playwright + CDP UI Demo Capture for Launch Studio.
 *
 * Records crisp 2x-DPI web app interactions via Chrome DevTools Protocol
 * screencast frames + ffmpeg CFR encoding, and outputs a sibling `.capture.json`
 * with cursor waypoints, clicks, zoom cues and activity ranges. `<CapturedDemo />`
 * directs the camera from those, and `tightenCapture()` removes the waiting.
 *
 * Usage:
 *   pnpm capture:demo --script scenario.json --out public/projects/<p>/<slug>/demo.mp4
 *   pnpm capture:demo --init scenario.json
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";

function parseArgs(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok.startsWith("--")) {
      const eq = tok.indexOf("=");
      if (eq !== -1) {
        flags[tok.slice(2, eq)] = tok.slice(eq + 1);
      } else {
        const key = tok.slice(2);
        const next = argv[i + 1];
        if (!next || next.startsWith("--")) {
          flags[key] = true;
        } else {
          flags[key] = next;
          i++;
        }
      }
    } else {
      positional.push(tok);
    }
  }
  return { flags, positional };
}

const { flags } = parseArgs(process.argv.slice(2));

if (flags.help || flags.h || (!flags.script && !flags.init)) {
  console.log(`Launch Studio — Crisp Playwright/CDP UI Demo Capture

Usage:
  pnpm capture:demo --script <scenario.json> --out <public/projects/p/slug/demo.mp4> [options]
  pnpm capture:demo --init <scenario.json>

Options:
  --script <path>         Declarative scenario JSON describing setupSteps & steps
  --out <path>            Output MP4 path (also writes sibling .capture.json)
  --url <url>             Override scenario baseUrl
  --width <px>            CSS viewport width (default: scenario.viewport.width or 1440)
  --height <px>           CSS viewport height (default: scenario.viewport.height or 900)
  --dpr <number>          Device pixel ratio for Retina crispness (default: 2)
  --fps <number>          Target output FPS (default: 30)
  --crf <number>          H.264 quality CRF, lower is crisper (default: 14)
  --storage-state <path>  Optional Playwright storageState JSON for logged-in apps
  --headed                Show browser window while capturing
  --executable <path>     Custom Chromium/Chrome binary path
  --init <path>           Write a starter scenario JSON template and exit
`);
  process.exit(flags.help || flags.h ? 0 : 1);
}

if (flags.init) {
  const target = path.resolve(process.cwd(), String(flags.init));
  const template = {
    baseUrl: "http://localhost:3000",
    viewport: { width: 1440, height: 900, dpr: 2 },
    fps: 30,
    setupSteps: [
      { action: "goto", url: "/", waitUntil: "networkidle" },
      { action: "wait", ms: 400 },
    ],
    steps: [
      { action: "wait", ms: 500 },
      { action: "click", selector: "button[data-demo='primary']", zoom: 1.38, holdMs: 1200, label: "Primary CTA" },
      { action: "wait", ms: 900 },
      { action: "scroll", deltaY: 320, durationMs: 500 },
      { action: "wait", ms: 700 },
    ],
  };
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(template, null, 2) + "\n", "utf8");
  console.log(`Created starter capture scenario: ${target}`);
  process.exit(0);
}

const scriptPath = path.resolve(process.cwd(), String(flags.script));
if (!fs.existsSync(scriptPath)) {
  console.error(`Scenario script not found: ${scriptPath}`);
  process.exit(1);
}

const scenario = JSON.parse(fs.readFileSync(scriptPath, "utf8"));
const outArg = flags.out || scenario.out;
if (!outArg) {
  console.error("Missing --out <path.mp4> (or `out` field in scenario JSON).");
  process.exit(1);
}

const outMp4 = path.resolve(process.cwd(), String(outArg));
const outCaptureJson = outMp4.replace(/\.[^.]+$/, "") + ".capture.json";

const baseUrl = flags.url || scenario.baseUrl || "";
const width = Number(flags.width || scenario.viewport?.width || 1440);
const height = Number(flags.height || scenario.viewport?.height || 900);
const dpr = Number(flags.dpr || scenario.viewport?.dpr || 2);
const fps = Number(flags.fps || scenario.fps || 30);
const crf = Number(flags.crf || scenario.crf || 14);
const headed = Boolean(flags.headed || scenario.headed);
const storageState = flags["storage-state"] || scenario.storageState;

function resolveUrl(u) {
  if (!u) return baseUrl;
  if (/^https?:\/\/|^file:\/\//i.test(u)) return u;
  if (!baseUrl) return u;
  return new URL(u, baseUrl).toString();
}

function findLocalChrome() {
  if (flags.executable) return String(flags.executable);
  const candidates = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Minimum-jerk profile: how a hand actually moves to a target. `src/kit/CursorLayer.tsx`
 * draws the cursor with the same curve, so hover states line up. Change both together.
 */
const reach = (t) => t * t * t * (10 + t * (6 * t - 15));

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "launch-studio-cap-"));
const framesDir = path.join(tmpDir, "frames");
fs.mkdirSync(framesDir, { recursive: true });

let browser;
try {
  const executablePath = findLocalChrome();
  browser = await chromium.launch({
    headless: !headed,
    ...(executablePath ? { executablePath } : { channel: "chrome" }),
    args: [
      "--disable-blink-features=AutomationControlled",
      "--font-render-hinting=none",
      "--force-color-profile=srgb",
      `--force-device-scale-factor=${dpr}`,
    ],
  });

  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    ...(storageState ? { storageState: path.resolve(process.cwd(), String(storageState)) } : {}),
  });

  const page = await context.newPage();

  // Hide native OS cursor inside page so Remotion's crisp vector <CursorLayer /> owns the pointer
  await page.addInitScript(() => {
    const style = document.createElement("style");
    style.textContent = "*, *::before, *::after { cursor: none !important; }";
    document.addEventListener("DOMContentLoaded", () => document.head.appendChild(style));
  });

  let cursorX = Math.round(width * 0.5);
  let cursorY = Math.round(height * 0.5);
  let recordStartMs = 0;
  let recording = false;

  const cursorWaypoints = [];
  const clicks = [];
  const zooms = [];
  const activity = [];

  const nowRelMs = () => (recording ? Math.max(0, Date.now() - recordStartMs) : 0);
  const msToFrame = (ms) => Math.round((ms / 1000) * fps);

  async function resolvePoint(step) {
    if (typeof step.x === "number" && typeof step.y === "number") {
      return { x: step.x, y: step.y };
    }
    if (step.selector) {
      const loc = page.locator(step.selector).first();
      await loc.waitFor({ state: "visible", timeout: step.timeoutMs ?? 10000 });
      const box = await loc.boundingBox();
      if (!box) throw new Error(`Could not find bounding box for selector: ${step.selector}`);
      const ox = typeof step.offsetX === "number" ? step.offsetX : 0.5;
      const oy = typeof step.offsetY === "number" ? step.offsetY : 0.5;
      return {
        x: Math.round(box.x + box.width * ox),
        y: Math.round(box.y + box.height * oy),
      };
    }
    return { x: cursorX, y: cursorY };
  }

  async function smoothMoveTo(targetX, targetY, durationMs = 420) {
    const startX = cursorX;
    const startY = cursorY;
    const startT = nowRelMs();
    if (recording && cursorWaypoints.length === 0) {
      cursorWaypoints.push({ frame: msToFrame(startT), x: startX, y: startY });
    }
    // Position comes from the clock, not a step count, so slow steps can't stretch the move.
    const began = performance.now();
    for (let p = 0; p < 1; ) {
      p = Math.min(1, (performance.now() - began) / durationMs);
      await page.mouse.move(
        startX + (targetX - startX) * reach(p),
        startY + (targetY - startY) * reach(p),
      );
      if (p < 1) await sleep(12);
    }
    cursorX = targetX;
    cursorY = targetY;
  }

  async function runStep(step) {
    switch (step.action) {
      case "goto": {
        const url = resolveUrl(step.url);
        await page.goto(url, {
          waitUntil: step.waitUntil || "networkidle",
          timeout: step.timeoutMs ?? 30000,
        });
        break;
      }
      case "wait": {
        await sleep(step.ms ?? 500);
        break;
      }
      case "hover":
      case "move": {
        const pt = await resolvePoint(step);
        const tStart = nowRelMs();
        if (recording) {
          cursorWaypoints.push({ frame: msToFrame(tStart), x: cursorX, y: cursorY });
        }
        await smoothMoveTo(pt.x, pt.y, step.durationMs ?? 420);
        if (recording) {
          cursorWaypoints.push({ frame: msToFrame(nowRelMs()), x: pt.x, y: pt.y });
        }
        break;
      }
      case "click": {
        const pt = await resolvePoint(step);
        if (recording) {
          cursorWaypoints.push({ frame: msToFrame(nowRelMs()), x: cursorX, y: cursorY });
        }
        await smoothMoveTo(pt.x, pt.y, step.moveMs ?? 420);
        const clickMs = nowRelMs();
        await page.mouse.click(pt.x, pt.y);
        if (recording) {
          const clickFrame = msToFrame(clickMs);
          const sec = Number((clickMs / 1000).toFixed(3));
          cursorWaypoints.push({ frame: clickFrame, x: pt.x, y: pt.y, click: true });
          clicks.push({ sec, x: pt.x, y: pt.y, ...(step.label ? { label: step.label } : {}) });
          if (step.zoom !== false) {
            zooms.push({
              sec,
              fx: Number((pt.x / width).toFixed(4)),
              fy: Number((pt.y / height).toFixed(4)),
              ...(typeof step.zoom === "number" ? { zoom: step.zoom } : {}),
              ...(step.holdMs != null ? { holdSec: step.holdMs / 1000 } : {}),
            });
          }
        }
        if (step.afterMs) await sleep(step.afterMs);
        break;
      }
      case "type": {
        if (step.selector && step.clickFirst !== false) {
          await runStep({
            action: "click",
            selector: step.selector,
            zoom: step.zoom ?? false,
            moveMs: step.moveMs ?? 360,
          });
        }
        await page.keyboard.type(String(step.text ?? ""), { delay: step.delayMs ?? 42 });
        break;
      }
      case "press": {
        await page.keyboard.press(String(step.key || "Enter"));
        break;
      }
      case "scroll": {
        const deltaY = Number(step.deltaY ?? 400);
        const deltaX = Number(step.deltaX ?? 0);
        const durationMs = Number(step.durationMs ?? 500);
        const steps = Math.max(4, Number(step.steps ?? 14));
        if (step.selector) {
          const pt = await resolvePoint(step);
          await smoothMoveTo(pt.x, pt.y, 260);
        }
        for (let i = 0; i < steps; i++) {
          await page.mouse.wheel(deltaX / steps, deltaY / steps);
          await sleep(durationMs / steps);
        }
        break;
      }
      case "zoom": {
        const pt =
          step.selector || typeof step.x === "number"
            ? await resolvePoint(step)
            : {
                x: Math.round((step.fx ?? 0.5) * width),
                y: Math.round((step.fy ?? 0.5) * height),
              };
        if (recording) {
          const ms = nowRelMs();
          zooms.push({
            sec: Number((ms / 1000).toFixed(3)),
            fx: Number((pt.x / width).toFixed(4)),
            fy: Number((pt.y / height).toFixed(4)),
            zoom: Number(step.scale ?? 1.35),
            holdSec: (step.holdMs ?? 1400) / 1000,
          });
        }
        if (step.waitMs) await sleep(step.waitMs);
        break;
      }
      case "evaluate": {
        await page.evaluate(step.fn);
        break;
      }
      default:
        throw new Error(`Unknown capture step action: ${step.action}`);
    }
  }

  // 1. Setup steps (before recording)
  const setupSteps = scenario.setupSteps ?? (baseUrl ? [{ action: "goto", url: baseUrl }] : []);
  console.log(`Preparing page (${width}x${height} @ ${dpr}x DPR)...`);
  for (const step of setupSteps) {
    await runStep(step);
  }

  // 2. Start high-DPI CDP screencast capture
  const cdp = await context.newCDPSession(page);
  const capturedFrames = [];
  let frameCounter = 0;

  const saveFrame = (base64Data, tsMs) => {
    const file = path.join(framesDir, `f-${String(frameCounter++).padStart(6, "0")}.png`);
    fs.writeFileSync(file, Buffer.from(base64Data, "base64"));
    capturedFrames.push({ file, tsMs });
  };

  // Seed frame 0 cleanly so video starts immediately with crisp Retina pixels
  recordStartMs = Date.now();
  recording = true;
  const initialShot = await cdp.send("Page.captureScreenshot", { format: "png" });
  saveFrame(initialShot.data, 0);

  const pendingAcks = [];
  cdp.on("Page.screencastFrame", (event) => {
    if (!recording) return;
    // Chrome's own paint time: arrival time lags behind it by the PNG encode + transfer.
    const paintedMs = event.metadata.timestamp ? event.metadata.timestamp * 1000 : Date.now();
    saveFrame(event.data, Math.max(0, paintedMs - recordStartMs));
    pendingAcks.push(
      cdp.send("Page.screencastFrameAck", { sessionId: event.sessionId }).catch(() => {}),
    );
  });

  await cdp.send("Page.startScreencast", {
    format: "png",
    maxWidth: Math.round(width * dpr),
    maxHeight: Math.round(height * dpr),
    everyNthFrame: 1,
  });

  console.log(`Recording ${(scenario.steps ?? []).length} steps at ${fps}fps...`);
  for (const step of scenario.steps ?? []) {
    const from = nowRelMs() / 1000;
    await runStep(step);
    // `keep: true` marks a wait worth watching, such as an answer streaming in.
    if (step.action !== "wait" || step.keep) {
      activity.push({
        from: Number(from.toFixed(3)),
        to: Number((nowRelMs() / 1000).toFixed(3)),
      });
    }
  }

  // Grab a crisp final frame so trailing state is always rendered cleanly
  const endShot = await cdp.send("Page.captureScreenshot", { format: "png" });
  const totalMs = Math.max(200, Date.now() - recordStartMs);
  saveFrame(endShot.data, totalMs);

  recording = false;
  await cdp.send("Page.stopScreencast").catch(() => {});
  await Promise.allSettled(pendingAcks);
  await browser.close();
  browser = null;

  // 3. Resample to constant fps: output frame N shows whatever was on screen at N / fps.
  // The length therefore always equals the real session, however many frames Chrome sent.
  capturedFrames.sort((p, q) => p.tsMs - q.tsMs);
  const durationFrames = Math.max(1, Math.round((totalMs / 1000) * fps));
  const concatFile = path.join(tmpDir, "frames.ffconcat");
  const lines = ["ffconcat version 1.0"];
  const quote = (file) => `file '${file.replace(/'/g, "'\\''")}'`;
  let shown = 0;
  for (let n = 0; n < durationFrames; n++) {
    const until = ((n + 0.5) / fps) * 1000;
    while (shown < capturedFrames.length - 1 && capturedFrames[shown + 1].tsMs <= until) shown++;
    lines.push(quote(capturedFrames[shown].file), `duration ${(1 / fps).toFixed(6)}`);
  }
  // The concat demuxer ignores the last duration unless the file is repeated.
  lines.push(quote(capturedFrames[shown].file));
  fs.writeFileSync(concatFile, lines.join("\n") + "\n", "utf8");

  fs.mkdirSync(path.dirname(outMp4), { recursive: true });
  execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      concatFile,
      "-vf",
      `fps=${fps},scale=trunc(iw/2)*2:trunc(ih/2)*2:out_color_matrix=bt709:out_range=tv`,
      "-frames:v",
      String(durationFrames),
      "-colorspace",
      "bt709",
      "-color_primaries",
      "bt709",
      "-color_trc",
      "bt709",
      "-color_range",
      "tv",
      "-c:v",
      "libx264",
      "-preset",
      "slow",
      "-crf",
      String(crf),
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      outMp4,
    ],
    { stdio: "inherit" },
  );

  // Deduplicate waypoints on identical frames (keeping clicks)
  const cleanWaypoints = [];
  for (const wp of cursorWaypoints) {
    const prev = cleanWaypoints.at(-1);
    if (prev && prev.frame === wp.frame && !wp.click) continue;
    cleanWaypoints.push(wp);
  }
  const durationSec = Number((totalMs / 1000).toFixed(3));
  if (cleanWaypoints.length > 0 && cleanWaypoints.at(-1).frame < durationFrames) {
    const last = cleanWaypoints.at(-1);
    cleanWaypoints.push({ frame: durationFrames, x: last.x, y: last.y });
  }

  // Store staticFile()-friendly path if under public/
  const publicRoot = path.resolve(process.cwd(), "public");
  const relativePublic = outMp4.startsWith(publicRoot + path.sep)
    ? path.relative(publicRoot, outMp4).split(path.sep).join("/")
    : path.relative(process.cwd(), outMp4).split(path.sep).join("/");

  const manifest = {
    source: relativePublic,
    fps,
    durationSec,
    viewport: {
      width,
      height,
      dpr,
      outputWidth: Math.round(width * dpr),
      outputHeight: Math.round(height * dpr),
    },
    clicks,
    zooms,
    cursorWaypoints: cleanWaypoints,
    activity,
  };

  fs.writeFileSync(outCaptureJson, JSON.stringify(manifest, null, 2) + "\n", "utf8");

  const mb = (fs.statSync(outMp4).size / (1024 * 1024)).toFixed(2);
  console.log(`\nCapture complete!`);
  console.log(`  Video:    ${path.relative(process.cwd(), outMp4)} (${mb} MB, ${manifest.viewport.outputWidth}x${manifest.viewport.outputHeight} @ ${fps}fps, ${durationSec}s / ${durationFrames}f)`);
  console.log(`  Manifest: ${path.relative(process.cwd(), outCaptureJson)} (${clicks.length} clicks, ${zooms.length} zoom cues)`);
} finally {
  if (browser) await browser.close().catch(() => {});
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
