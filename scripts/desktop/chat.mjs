/**
 * The studio for a chat that has a computer of its own in the cloud, such as Claude on a phone. Nobody
 * installs anything: the chat downloads this repository, runs this file and reads what it says.
 *
 *   node scripts/desktop/chat.mjs                 gets ready, and explains how to make a video
 *   node scripts/desktop/chat.mjs <tool> <input>  uses one tool; the input is JSON, a file with it, or - for stdin
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT, StudioError, VERSION, quote, runMain } from "../lib/studio.mjs";
import { jobLog, listJobs, startJob, waitForJob } from "../mcp/jobs.mjs";

const PNPM = "pnpm@11.17.0";
const CACHE = process.env.LAUNCH_STUDIO_CACHE ?? path.join(ROOT, ".launch-studio", "chat");
const BUNDLE = path.join(CACHE, "bundle");
const FOLDER = process.env.LAUNCH_STUDIO_FOLDER ?? path.join(ROOT, "out", "chat");
/** A chat stops waiting for a command after a while, and nobody says when. Videos go on without it. */
const WAIT_SECONDS = Number(process.env.LAUNCH_STUDIO_WAIT_SECONDS ?? 90);
/** There is no screen to open a folder on. */
const NOT_HERE = new Set(["show_on_computer"]);

const read = (file) => fs.readFileSync(new URL(file, import.meta.url), "utf8");
const say = (text) => console.log(`${text}\n`);

/** What a new copy of the repository needs. The second time, all of it is there. */
async function getReady() {
  if (!fs.existsSync(path.join(ROOT, "node_modules", ".modules.yaml"))) {
    console.error("Installing the studio. This happens once and takes about a minute.");
    execFileSync("npx", ["--yes", PNPM, "install", "--frozen-lockfile", "--ignore-scripts", "--reporter=append-only"], { cwd: ROOT, stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, CI: "true" } });
  }
  if (fs.existsSync(BUNDLE)) return;
  const { buildBundle } = await import("./render.mjs");
  const unfinished = `${BUNDLE}-${process.pid}`;
  await buildBundle(unfinished);
  fs.renameSync(unfinished, BUNDLE);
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
      execFileSync("npm", ["install", "--prefix", path.join(CACHE, "fonts"), "--ignore-scripts", "--no-audit", "--no-fund", name], { stdio: ["ignore", "ignore", "pipe"], timeout: 60_000 });
    }
    return fontsourceCss(folder);
  } catch (error) {
    return /E404/.test(String(error.stderr)) ? null : "";
  }
}

/** The same studio the desktop apps use, inside this process. */
async function openStudio(waitSeconds) {
  const [{ Client }, { InMemoryTransport }, { openFolder }, { projectReader }, { createRenderer }, { createServer }] = await Promise.all([
    import("@modelcontextprotocol/sdk/client/index.js"),
    import("@modelcontextprotocol/sdk/inMemory.js"),
    import("./files.mjs"),
    import("./projects.mjs"),
    import("./render.mjs"),
    import("./tools.mjs"),
  ]);
  const folder = openFolder(FOLDER);
  const renderer = createRenderer({ folder, cacheDir: CACHE, browser: installedBrowser(), builtBundle: BUNDLE, fontElsewhere: fontFromNpm });
  // Nothing here is the person's own computer, so a project can be anywhere on it.
  const server = createServer({ folder, renderer, projects: projectReader({ within: path.parse(ROOT).root }), waitSeconds });
  const client = new Client({ name: "chat", version: VERSION });
  const [ours, theirs] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(theirs), client.connect(ours)]);
  return {
    folder,
    tools: async () => (await client.listTools()).tools.filter(({ name }) => !NOT_HERE.has(name)),
    use: (name, input) => client.callTool({ name, arguments: input }, undefined, { timeout: 1_800_000 }),
    close: () => renderer.close(),
  };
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
function show({ content, isError }) {
  const look = path.join(FOLDER, "Look");
  const pictures = content.filter(({ type }) => type === "image");
  if (pictures.length) {
    fs.rmSync(look, { recursive: true, force: true });
    fs.mkdirSync(look, { recursive: true });
  }
  for (const part of content) {
    if (part.type === "text") say(part.text);
    else if (part.type === "image") {
      const file = path.join(look, `${String(pictures.indexOf(part) + 1).padStart(2, "0")}.jpg`);
      fs.writeFileSync(file, Buffer.from(part.data, "base64"));
      say(`Picture: ${file}`);
    }
  }
  if (isError) process.exitCode = 1;
}

async function explain() {
  const studio = await openStudio(0);
  try {
    say(read("./chat.md").replaceAll("{command}", `node ${quote(path.resolve(process.argv[1]))}`).replaceAll("{files}", studio.folder.files));
    say(read("./guide.md"));
    say("# The tools");
    for (const { name, description, inputSchema: { $schema, ...input } } of await studio.tools()) say(`## ${name}\n${description}\nInput: ${JSON.stringify(input)}`);
  } finally {
    await studio.close();
  }
}

const videoJob = (id) => listJobs().find(({ kind, title }) => kind === "video" && title === id);

/** Says how a video is doing, after waiting for it for a while. */
async function follow(job, formats) {
  const { status } = await waitForJob(job.id, WAIT_SECONDS);
  const news = jobLog(job.id, formats);
  if (status === "interrupted") throw new StudioError("This computer stopped before the video was ready. Use make_video again.");
  if (status === "failed") throw new StudioError(news || "The video failed. Use make_video again.");
  say(status === "done" ? `${news}\n\nGive the person the file now.` : `${news}\n\nIt is still being made. Use video_status to wait for it.`);
}

async function makeVideo({ video_id: id, formats = ["16:9"] }) {
  const running = listJobs().find(({ kind, status }) => kind === "video" && status === "running");
  if (running && running.title !== id) throw new StudioError(`Another video is still being made. Wait for it with video_status and video_id "${running.title}".`);
  const job = running ?? { id: startJob({ kind: "video", title: String(id), script: "desktop/chat.mjs", args: ["render", JSON.stringify({ video_id: id, formats })] }) };
  await follow(job, formats.length);
}

/** Runs as a job. What it prints last is how the video is doing. */
async function render(input) {
  const studio = await openStudio(3);
  try {
    let answer = await studio.use("make_video", input);
    const text = () => answer.content.map((part) => part.text).join("\n");
    while (!answer.isError) {
      answer = await studio.use("video_status", { video_id: input.video_id });
      console.log(text());
      if (!/is waiting for|% done/.test(text())) break;
    }
    if (answer.isError) console.log(text());
    if (answer.isError || /video failed/.test(text())) process.exitCode = 1;
  } finally {
    await studio.close();
  }
}

async function main([name, given]) {
  await getReady();
  if (!name) return explain();
  const input = readInput(given);
  if (name === "render") return render(input);
  if (name === "make_video") return makeVideo(input);
  if (name === "video_status" && videoJob(input.video_id)) return follow(videoJob(input.video_id), 2);
  const studio = await openStudio(600);
  try {
    if (!(await studio.tools()).some((tool) => tool.name === name)) throw new StudioError(`There is no tool called "${name}".`);
    show(await studio.use(name, input));
  } finally {
    await studio.close();
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(new URL(import.meta.url))) {
  await runMain(() => main(process.argv.slice(2)));
  process.exit();
}
