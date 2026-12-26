/**
 * Turns a saved plan into pictures and finished videos, on this computer. Everything runs inside
 * this process: chat apps start it in a way that cannot start another Node.
 */
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import { FPS } from "../../src/components/storyboard/schema.mjs";
import { SOUNDS } from "../../src/components/storyboard/sounds.mjs";
import { ROOT, StudioError } from "../lib/studio.mjs";

const MASTERING = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/mastering.json"), "utf8"))._default;
/** The packed version brings the video code ready to use. In a copy of the repository it is built on first use. */
const PACKED = path.join(ROOT, "bundle");
const FONTS_BASE = () => process.env.GOOGLE_FONTS_BASE ?? "https://fonts.googleapis.com";

/** Remotion takes a moment to load, and a chat app only waits a few seconds for a tool to start. */
let remotion;
const loadRemotion = () => (remotion ??= import("@remotion/renderer"));

/** Builds the video code. Only the sounds it plays go into its public folder, never what else is in this studio's. */
export async function buildBundle(outDir) {
  const { bundle } = await import("@remotion/bundler");
  const publicDir = fs.mkdtempSync(path.join(os.tmpdir(), "launch-studio-sounds-"));
  try {
    const library = JSON.parse(fs.readFileSync(path.join(ROOT, "src/kit/sfx-library.json"), "utf8"));
    const takes = Object.values(SOUNDS).flatMap((sound) => library[sound].takes.map(({ file }) => `sfx/library/${file}`));
    for (const file of ["projects/example/starter-song.mp3", "sfx/chime-success.wav", ...takes]) fs.cpSync(path.join(ROOT, "public", file), path.join(publicDir, file));
    fs.rmSync(outDir, { recursive: true, force: true });
    await bundle({ entryPoint: path.join(ROOT, "src/components/storyboard/index.ts"), outDir, publicDir, rootDir: ROOT, enableCaching: false });
  } finally {
    fs.rmSync(publicDir, { recursive: true, force: true });
  }
}

/** Compiles the classes a screen uses, with the project's own theme. Nothing is loaded from disk except Tailwind itself. */
async function tailwindFor({ html, css = "" }, shared, extraClasses) {
  const { compile } = await import("tailwindcss");
  const stylesheet = createRequire(import.meta.url).resolve("tailwindcss/index.css");
  // A project's own stylesheet often starts with these. They are added here, once.
  const own = `${shared}\n${css}`.replace(/@import\s+["']tailwindcss[^;]*;|@tailwind\s+\w+;/g, "");
  try {
    const compiler = await compile(`@import "tailwindcss";\n${own}`, {
      loadStylesheet: async (id, base) => {
        if (id !== "tailwindcss") throw new Error(`@import "${id}" is not available here. Paste its rules instead.`);
        return { path: stylesheet, base, content: fs.readFileSync(stylesheet, "utf8") };
      },
      loadModule: async (id) => {
        throw new Error(`"${id}" is code, and code does not run here. Write its values in @theme instead.`);
      },
    });
    return compiler.build([...new Set(`${html} ${extraClasses}`.split(/[\s"'`<>=]+/).filter(Boolean))]);
  } catch (error) {
    throw new StudioError(`The CSS does not compile with Tailwind: ${error.message}`);
  }
}

async function compileTailwind({ screens, scenes, css }) {
  const added = scenes.flatMap((scene) => scene.steps?.map((step) => step.add ?? "") ?? []).join(" ");
  return Object.fromEntries(await Promise.all(screens.filter((screen) => screen.tailwind && screen.html).map(async (screen) => [screen.id, await tailwindFor(screen, css, added)])));
}

const fontCache = new Map();
/**
 * The @font-face rules of a Google font. Fonts have different weights, so it asks for fewer until one works.
 * `elsewhere` finds the font when Google cannot be reached.
 */
async function googleFont(family, elsewhere) {
  if (fontCache.has(family)) return fontCache.get(family);
  let answered = false;
  for (const weights of [":wght@400;500;600;700", ":wght@400;700", ""]) {
    try {
      const response = await fetch(`${FONTS_BASE()}/css2?family=${encodeURIComponent(family)}${weights}&display=block`, {
        headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" },
        signal: AbortSignal.timeout(8000),
      });
      if (response.status === 400 || response.status === 404) {
        answered = true;
        continue;
      }
      if (!response.ok) break; // something on the way said no, not Google
      const css = await response.text();
      fontCache.set(family, css);
      return css;
    } catch {
      break;
    }
  }
  // Null means there is no such font, and nothing means that place cannot be reached either.
  const found = answered ? null : await elsewhere?.(family);
  if (found) {
    fontCache.set(family, found);
    return found;
  }
  if (found === null) throw new StudioError(`"${family}" is not on Google Fonts. Copy the project's own font file with add_files and list it in brand.fontFiles, or pick the closest Google font and tell the person.`);
  return ""; // No internet: the composition says so and uses a standard font
}

/** Does one thing at a time, in the order they were asked for. */
const inTurn = () => {
  let last = Promise.resolve();
  return (work) => (last = last.then(work, work));
};

const WORK = /^render-(\d+)-/;
/** Work left by a studio that was closed in the middle of a video. One that is still running keeps its own. */
export function removeLeftovers(cacheDir) {
  const isRunning = (pid) => {
    try {
      return process.kill(pid, 0);
    } catch (error) {
      return error.code === "EPERM";
    }
  };
  for (const name of fs.readdirSync(cacheDir)) {
    const pid = WORK.exec(name)?.[1];
    if (pid && !isRunning(Number(pid))) removeFolder(path.join(cacheDir, name));
  }
}
/** Windows can hold a file for a moment after it was used. A folder that stays is removed at the next start. */
function removeFolder(dir) {
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  } catch {}
}

/**
 * `browser` is one that is already installed, as Remotion's openBrowser takes it. Without it, Remotion downloads its own.
 * `builtBundle` is the video code, ready to use.
 */
export function createRenderer({ folder, cacheDir, browser: installed = {}, builtBundle = PACKED, fontElsewhere, log = console }) {
  const browsers = new Set();
  let closed = false;

  // ---- What has to be there before the first picture
  let setup;
  let downloaded = 0;
  const prepare = () => {
    setup ??= (async () => {
      const { ensureBrowser } = await loadRemotion();
      await ensureBrowser({ ...installed, logLevel: "error", onBrowserDownload: () => ({ version: null, onProgress: ({ percent }) => (downloaded = percent) }) });
      if (fs.existsSync(builtBundle)) return builtBundle;
      const built = path.join(cacheDir, "bundle");
      await buildBundle(built);
      return built;
    })().catch((error) => {
      setup = undefined;
      log.error(`Setup failed: ${error.stack}`);
      throw new StudioError("Launch Studio could not download the browser it draws with. Check the internet connection and try again.");
    });
    return setup;
  };
  /** Waits a while for the setup. False when it needs longer, so that no chat app gives up on the answer. */
  const ready = async (seconds) => {
    let timer;
    const late = new Promise((resolve) => (timer = setTimeout(resolve, seconds * 1000, false)));
    try {
      return await Promise.race([prepare().then(() => true), late]);
    } finally {
      clearTimeout(timer);
    }
  };

  // ---- The page that is drawn reads the person's files here, at an address nobody else knows
  const pass = crypto.randomBytes(18).toString("base64url");
  let server;
  const filesUrl = async () => {
    server ??= new Promise((resolve, reject) => {
      const made = http.createServer((req, res) => {
        const [, given, name] = req.url.split("/");
        const file = given === pass && name && folder.find(decodeURIComponent(name));
        if (!file) return res.writeHead(404).end();
        // A picture is never treated as a page, even when it is an SVG with code in it.
        res.writeHead(200, { "content-type": file.type, "access-control-allow-origin": "*", "cross-origin-resource-policy": "cross-origin", "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'" });
        fs.createReadStream(file.path).on("error", () => res.destroy()).pipe(res);
      });
      made.on("error", reject).listen(0, "127.0.0.1", () => resolve(made));
      made.unref();
    });
    return `http://127.0.0.1:${(await server).address().port}/${pass}/`;
  };

  /** Opens the video in a browser, does the work, and closes it again. */
  async function withVideo(storyboard, format, work) {
    const [serveUrl, base, { openBrowser, selectComposition }] = await Promise.all([prepare(), filesUrl(), loadRemotion()]);
    const { brand, screens } = storyboard;
    const own = new Set(brand.fontFiles.map(({ family }) => family));
    const google = await Promise.all([...new Set([brand.headingFont, brand.bodyFont])].filter((family) => !own.has(family)).map((family) => googleFont(family, fontElsewhere)));
    const faces = brand.fontFiles.map(({ family, file, weight }) => `@font-face{font-family:"${family}";src:url("${base}${encodeURIComponent(file)}");font-weight:${weight};font-display:block}`);
    const inputProps = {
      storyboard,
      format,
      fontCss: [...google, ...faces].join("\n"),
      filesUrl: base,
      pictures: Object.fromEntries(screens.filter(({ image }) => image).map(({ image }) => [image, { width: folder.find(image)?.width || 1280, height: folder.find(image)?.height || 800 }])),
      tailwindCss: await compileTailwind(storyboard),
    };
    const notes = new Set();
    const onBrowserLog = ({ text }) => {
      if (text.startsWith("[storyboard] ")) notes.add(text.slice(13).split("\n")[0]);
    };
    const chromiumOptions = { darkMode: brand.mode === "dark" };
    const browser = await openBrowser("chrome", { ...installed, chromiumOptions, logLevel: "error" });
    browsers.add(browser);
    try {
      const shared = { serveUrl, inputProps, chromiumOptions, puppeteerInstance: browser, onBrowserLog, logLevel: "error" };
      const composition = await selectComposition({ ...shared, id: "Storyboard" });
      return { result: await work({ ...shared, composition }), notes: [...notes] };
    } finally {
      browsers.delete(browser);
      await browser.close({ silent: true }).catch(() => {});
    }
  }

  const ffmpeg = async (args) => {
    const { RenderInternals } = await loadRemotion();
    return RenderInternals.callFf({ bin: "ffmpeg", args: ["-hide_banner", "-nostats", "-y", ...args], indent: false, logLevel: "error", binariesDirectory: null, cancelSignal: undefined });
  };

  /** Brings the sound to the studio's loudness and joins it with the picture, which is copied as it is. */
  async function master(raw, out) {
    const target = `loudnorm=I=${MASTERING.lufs}:TP=${MASTERING.ceiling}:LRA=11`;
    const { stderr } = await ffmpeg(["-i", raw, "-vn", "-af", `${target}:print_format=json`, "-f", "null", "-"]);
    const heard = JSON.parse(stderr.slice(stderr.lastIndexOf("{"), stderr.lastIndexOf("}") + 1));
    if (!(Number(heard.input_i) > -60)) return fs.renameSync(raw, out); // silence stays silent
    await ffmpeg(["-i", raw, "-map", "0:v", "-map", "0:a", "-af", `${target}:measured_I=${heard.input_i}:measured_TP=${heard.input_tp}:measured_LRA=${heard.input_lra}:measured_thresh=${heard.input_thresh}:offset=${heard.target_offset}:linear=true,aresample=48000`, "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", out]);
  }

  const previewTurn = inTurn();
  const videoTurn = inTurn();

  return {
    prepare,
    ready,
    downloaded: () => downloaded,

    /** Draws the given moments (in seconds), one JPEG each. */
    frames: (storyboard, format, moments, width) =>
      previewTurn(async () => {
        const { renderStill } = await loadRemotion();
        const { result, notes } = await withVideo(storyboard, format, async (shared) => {
          const { durationInFrames, width: full } = shared.composition;
          const pictures = [];
          const left = moments.map((at, i) => [Math.max(0, Math.min(Math.round(at * FPS), durationInFrames - 1)), i]);
          const draw = async () => {
            for (let next = left.shift(); next; next = left.shift()) {
              const { buffer } = await renderStill({ ...shared, frame: next[0], output: null, imageFormat: "jpeg", jpegQuality: 80, scale: Math.min(1, width / full) });
              pictures[next[1]] = buffer;
            }
          };
          await Promise.all([draw(), draw(), draw()]);
          return pictures;
        });
        return { pictures: result, notes };
      }),

    /** Renders the finished video to `out`. The file appears there only when it is complete. */
    video: (storyboard, format, out, onProgress) =>
      videoTurn(async () => {
        const { renderMedia } = await loadRemotion();
        const work = fs.mkdtempSync(path.join(cacheDir, `render-${process.pid}-`));
        const raw = path.join(work, "raw.mp4");
        const mastered = path.join(work, "mastered.mp4");
        try {
          await withVideo(storyboard, format, (shared) =>
            renderMedia({ ...shared, codec: "h264", outputLocation: raw, imageFormat: "jpeg", jpegQuality: 94, colorSpace: "bt709", crf: 18, audioCodec: "aac", audioBitrate: "320k", enforceAudioTrack: true, onProgress: ({ progress }) => onProgress?.(progress * 0.97) }),
          );
          await master(raw, mastered);
          fs.copyFileSync(mastered, `${out}.part`);
          fs.renameSync(`${out}.part`, out);
        } catch (error) {
          if (closed) throw new StudioError("The app was closed before the video was ready.");
          throw error;
        } finally {
          removeFolder(work);
        }
      }),

    async close() {
      closed = true;
      await Promise.all([...browsers].map((browser) => browser.close({ silent: true }).catch(() => {})));
      if (server) (await server).close();
    },
  };
}

/** The moments worth looking at: the first frame, then each scene once it has settled and after what happens in it. */
export function previewMoments(shots, most = 12) {
  const moments = [{ at: 0, scene: 1, why: "first frame, used as the thumbnail" }];
  for (const { index, scene, start, seconds } of shots) {
    const acts = (scene.steps ?? []).filter((step) => step.do !== "wide").map((step) => step.at);
    const last = Math.max(0, ...acts);
    const settled = Math.min(seconds - 0.4, Math.max(last + 1.1, seconds * 0.7));
    const middle = acts.filter((at) => at + 1.1 < settled - 1).at(-1);
    if (middle !== undefined) moments.push({ at: start + middle + 1.1, scene: index + 1 });
    moments.push({ at: start + settled, scene: index + 1 });
  }
  if (moments.length <= most) return moments;
  // Too many to look at: keep the last look at every scene.
  return moments.filter((moment, i) => i === 0 || moments[i + 1]?.scene !== moment.scene).slice(0, most);
}
