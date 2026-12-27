/**
 * The studio for a chat that has a computer of its own, such as Claude on a phone. Nobody installs
 * anything: the chat downloads this repository, runs this file and reads what it says.
 *
 *   node scripts/chat/chat.mjs                 gets ready, and explains how to make a video
 *   node scripts/chat/chat.mjs <tool> <input>  uses one tool; the input is JSON, a file with it, or - for stdin
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { jobLog, listJobs, startJob, waitForJob } from "../lib/jobs.mjs";
import { ROOT, StudioError, quote, runMain, runNpm } from "../lib/studio.mjs";

const PNPM = "pnpm@11.17.0";
const CACHE = process.env.LAUNCH_STUDIO_CACHE ?? path.join(ROOT, ".launch-studio", "chat");
const FOLDER = process.env.LAUNCH_STUDIO_FOLDER ?? path.join(ROOT, "out", "chat");
/** A chat stops waiting for a command after a while, and nobody says when. Videos go on without it. */
const WAIT_SECONDS = Number(process.env.LAUNCH_STUDIO_WAIT_SECONDS ?? 90);
const SHAPE = { "16:9": "wide", "9:16": "vertical" };

const say = (text) => console.log(`${text}\n`);

/** Where the built video code is. The name changes when the code does, so an updated copy builds it again. */
const bundle = () => {
  const facts = ["src/components/storyboard", "src/kit"].flatMap((dir) => fs.readdirSync(path.join(ROOT, dir)).map((file) => `${file} ${fs.statSync(path.join(ROOT, dir, file)).mtimeMs}`));
  return path.join(CACHE, `bundle-${crypto.createHash("sha256").update(facts.join("\n")).digest("hex").slice(0, 12)}`);
};

/** What a new copy of the repository needs. The second time, all of it is there. */
async function getReady() {
  if (!fs.existsSync(path.join(ROOT, "node_modules", ".modules.yaml"))) {
    console.error("Installing the studio. This happens once and takes about a minute.");
    runNpm("npx", ["--yes", PNPM, "install", "--frozen-lockfile", "--ignore-scripts", "--reporter=append-only"], { cwd: ROOT, stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, CI: "true" } });
  }
  if (fs.existsSync(bundle())) return;
  const { buildBundle } = await import("./render.mjs");
  const unfinished = path.join(CACHE, `unfinished-${process.pid}`);
  await buildBundle(unfinished);
  for (const old of fs.readdirSync(CACHE).filter((name) => name.startsWith("bundle-"))) fs.rmSync(path.join(CACHE, old), { recursive: true, force: true });
  fs.renameSync(unfinished, bundle());
}

/** A browser that is already here. These chats often cannot reach the address Remotion downloads its own from. */
export function installedBrowser(places = [process.env.PLAYWRIGHT_BROWSERS_PATH, "/opt/pw-browsers", path.join(os.homedir(), ".cache", "ms-playwright")], browsers = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/chromium"]) {
  const shells = places
    .filter((place) => place && fs.existsSync(place))
    .flatMap((place) => fs.readdirSync(place).filter((name) => name.startsWith("chromium_headless_shell-")).sort().reverse().map((name) => path.join(place, name)))
    .flatMap((folder) => fs.readdirSync(folder, { recursive: true }).filter((file) => /^(chrome-)?headless[_-]shell$/.test(path.basename(file))).map((file) => path.join(folder, file)));
  if (shells.length) return { browserExecutable: shells[0] };
  const chrome = browsers.find((file) => file && fs.existsSync(file));
  return chrome ? { browserExecutable: chrome, chromeMode: "chrome-for-testing" } : {};
}

/** The fonts of a Fontsource package, with the files inside the CSS. Languages with thousands of characters are left out. */
export function fontsourceCss(folder) {
  const styles = [400, 500, 600, 700].map((weight) => path.join(folder, `${weight}.css`)).filter((file) => fs.existsSync(file));
  const faces = styles.flatMap((file) => fs.readFileSync(file, "utf8").match(/@font-face\s*{[^}]*}/g) ?? []);
  return faces
    .map((face) => [face, /url\(\.\/(files\/[\w.-]+?-[a-z]+(?:-ext)?-\d+-normal\.woff2)\)/.exec(face)?.[1]])
    .filter(([, file]) => file && !/-\d+-\d+-normal/.test(file))
    .map(([face, file]) => face.replace(/src:[^;]*;/, `src: url(data:font/woff2;base64,${fs.readFileSync(path.join(folder, file)).toString("base64")}) format("woff2");`))
    .join("\n");
}

/** Google Fonts is closed to most of these chats and npm is open. Fontsource puts the same fonts there. */
function fontFromNpm(family) {
  const name = `@fontsource/${family.toLowerCase().replaceAll(" ", "-")}`;
  if (!/^@fontsource\/[a-z0-9-]+$/.test(name)) return null;
  const folder = path.join(CACHE, "fonts", "node_modules", name);
  try {
    if (!fs.existsSync(folder)) {
      fs.mkdirSync(path.join(CACHE, "fonts"), { recursive: true });
      runNpm("npm", ["install", "--prefix", ".", "--ignore-scripts", "--no-audit", "--no-fund", name], { cwd: path.join(CACHE, "fonts"), stdio: ["ignore", "ignore", "pipe"], timeout: 60_000 });
    }
    return fontsourceCss(folder);
  } catch (error) {
    return /E404/.test(String(error.stderr)) ? null : "";
  }
}

/** Everything a tool needs. It loads after getReady, because a new copy has no packages yet. */
async function openStudio() {
  const [{ openFolder }, { projectReader }, { createRenderer }, { createNarrator }, { createTools }] = await Promise.all([import("./files.mjs"), import("./projects.mjs"), import("./render.mjs"), import("./narration.mjs"), import("./tools.mjs")]);
  const folder = openFolder(FOLDER);
  const renderer = createRenderer({ folder, bundle: bundle(), browser: installedBrowser(), fontElsewhere: fontFromNpm });
  const film = createNarrator({ folder, cacheDir: CACHE });
  return { folder, renderer, film, tools: createTools({ folder, renderer, film, projects: projectReader(), make, status }) };
}

function readInput(given) {
  if (!given) return {};
  try {
    return JSON.parse(given === "-" ? fs.readFileSync(0, "utf8") : given.trimStart().startsWith("{") ? given : fs.readFileSync(given, "utf8"));
  } catch (error) {
    throw new StudioError(`The input is not JSON: ${error.message}`);
  }
}

/** Prints an answer. Pictures become files, which a chat opens with its own tool. */
function show(blocks) {
  const look = path.join(FOLDER, "Look");
  if (blocks.some(({ type }) => type === "image")) {
    fs.rmSync(look, { recursive: true, force: true });
    fs.mkdirSync(look, { recursive: true });
  }
  let count = 0;
  for (const part of blocks) {
    if (part.type === "text") say(part.text);
    else {
      const file = path.join(look, `${String(++count).padStart(2, "0")}.jpg`);
      fs.writeFileSync(file, part.data);
      say(`Picture: ${file}`);
    }
  }
}

async function explain() {
  const { folder, tools } = await openStudio();
  const guide = fs.readFileSync(new URL("./guide.md", import.meta.url), "utf8");
  say(guide.replaceAll("{command}", `node ${quote(path.resolve(process.argv[1]))}`).replaceAll("{files}", folder.files));
  say("# The tools");
  for (const { name, description, input: { $schema, additionalProperties, ...input } } of tools.list()) say(`## ${name}\n${description}\nInput: ${JSON.stringify(input)}`);
}

// ---------------------------------------------------------------- Videos, which take longer than a command

const videoJob = (id) => listJobs().find(({ kind, title }) => kind === "video" && title === id);

/** Says how a video is doing, after waiting for it for a while. */
async function follow(id) {
  const { status: state } = await waitForJob(id, WAIT_SECONDS);
  const lines = jobLog(id).filter((line) => /^The (wide|vertical) video/.test(line));
  const ready = lines.filter((line) => / is ready: /.test(line));
  if (state === "interrupted") throw new StudioError("This computer stopped before the video was ready. Use make_video again.");
  if (state === "failed") throw new StudioError(lines.at(-1) ?? "The video failed. Use make_video again.");
  if (state === "done") return `${ready.join("\n")}\n\nGive the person the file now.`;
  return `${[...ready, ...lines.slice(-1).filter((line) => !ready.includes(line))].join("\n")}\n\nIt is still being made. Use video_status to wait for it.`.trimStart();
}

function make(id, formats) {
  const running = listJobs().find(({ kind, status: state }) => kind === "video" && state === "running");
  if (running && running.title !== id) throw new StudioError(`Another video is still being made. Wait for it with video_status and video_id "${running.title}".`);
  return follow(running?.id ?? startJob({ kind: "video", title: id, script: "chat/chat.mjs", args: ["render", id, ...formats] }));
}

const status = (id) => {
  const job = videoJob(id);
  return job && follow(job.id);
};

/** The job itself. `follow` reads what it prints. */
async function render([id, ...formats]) {
  const { folder, renderer, film } = await openStudio();
  const plan = folder.read(id);
  const made = await film(plan);
  for (const shape of formats) {
    const file = folder.nextVideo(id, plan.title, shape);
    let told = -1;
    try {
      await renderer.video(made, shape, file, (progress) => {
        const percent = Math.floor(progress * 20) * 5;
        if (percent > told) console.log(`The ${SHAPE[shape]} video is ${(told = percent)}% done.`);
      });
    } catch (error) {
      console.log(`The ${SHAPE[shape]} video failed: ${error.message.split("\n")[0]}`);
      throw error;
    }
    console.log(`The ${SHAPE[shape]} video is ready: ${file}`);
  }
}

async function main([name, ...given]) {
  await getReady();
  if (!name) return explain();
  if (name === "render") return render(given);
  const input = readInput(given[0]);
  show(await (await openStudio()).tools.use(name, input));
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(new URL(import.meta.url))) {
  await runMain(() => main(process.argv.slice(2)));
  process.exit();
}
