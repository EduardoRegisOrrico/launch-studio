/**
 * The studio as an MCP server, over stdio. An agent gets the workflow, the commands and the
 * pictures. It never gets a key: accounts are connected by the person, in a terminal.
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { estimateClip, normalizeRequest } from "../clips/generate.mjs";
import { clipPaths, importClip } from "../clips/library.mjs";
import { LANGUAGES, VOICES } from "../../src/components/storyboard/voices.mjs";
import { accountStatus, resolveClipProvider } from "../lib/accounts.mjs";
import { describe, findFilm, keyOf, listing, readCatalog, referencesFile, referencesPage, saveReferences, searchFilms } from "../lowkey/catalog.mjs";
import { cancelJob, jobLog, listJobs, quickJob, readJob, startJob, waitForJob } from "../lib/jobs.mjs";
import { MODES } from "../lib/modes.mjs";
import { checkSpend, dollars, spentToday } from "../lib/spend.mjs";
import { ROOT, StudioError, VERSION, findVideo, loadStudioEnv, readConfig, relative, widenPath } from "../lib/studio.mjs";
import { checkComputer } from "../setup/doctor.mjs";

widenPath();
loadStudioEnv();
/** Runs a program with a list of arguments. There is no shell, so nothing in them is interpreted. */
const runProgram = promisify(execFile);

const GUIDES = {
  workflow: { file: "skills/launch-video/SKILL.md", about: "every step, from reading the project's files and design to the final files" },
  kinds: { file: "skills/launch-video/MODES.md", about: "the four kinds of video: screen, flat, 3D and live footage, and how to choose" },
  shots: { file: "skills/launch-video/SHOT_RECIPES.md", about: "shot recipes to storyboard with" },
  review: { file: "skills/launch-video/CRITIC_RUBRIC.md", about: "the checklist before a video is done" },
  study: { file: "skills/video-study/SKILL.md", about: "how to measure a reference video the person gives you as a file" },
  script: { file: "skills/video-script/SKILL.md", about: "the opening, narration, captions and on-screen text" },
  sound: { file: "skills/video-sound/SKILL.md", about: "music, effects, the level of the voice, and checking or repairing the mix" },
  idea: { file: "skills/film-idea/SKILL.md", about: "a concept, and a song that fits it, before the storyboard" },
  "song-cut": { file: "skills/song-cut/SKILL.md", about: "cuts that land on the beat" },
  "one-object": { file: "skills/one-object/SKILL.md", about: "one object that goes through every scene" },
  "moving-words": { file: "skills/moving-words/SKILL.md", about: "text that is typed, edited, spoken or counted" },
  kit: { file: "src/kit/index.ts", about: "the components scenes are built from" },
  example: { file: "src/projects/_example/StarterLaunch.tsx", about: "one finished video built with the kit, in 16:9 and 9:16" },
};

const server = new McpServer(
  { name: "launch-studio", version: VERSION },
  {
    instructions: `Launch Studio makes product launch and changelog videos in code (Remotion). The studio folder is ${ROOT}. Scenes are React files there, which you edit with your own file tools. The studio is only the tool: each video is for another project, in another folder. Read workflow_guide first. Then find that project (the folder you are working in, or ask for its path), read its design guide, theme, fonts, logo, components and real copy, and make the video in that design. Before the storyboard, pick 3 or 4 launch films to study with find_references and save them with save_references. Never use the studio's own look or colors you made up. The guides also name commands that are not tools here: run those in a terminal, in the studio folder. Rendering and the free voice cost nothing. Clips, music, sound effects and ElevenLabs voices spend the person's money or credits: for a clip, show the price from estimate_clip and get their yes before generate_clip.`,
  },
);

const text = (value) => ({ type: "text", text: value });

/** Registers a tool whose handler returns text or content blocks. Known problems come back as plain messages. */
function tool(name, { title, description, input = {}, readOnly = false }, handler) {
  server.registerTool(
    name,
    { title, description, inputSchema: input, annotations: { title, readOnlyHint: readOnly, destructiveHint: false } },
    async (args) => {
      try {
        const result = await handler(args);
        return { content: Array.isArray(result) ? result : [text(result)] };
      } catch (error) {
        return { isError: true, content: [text(error instanceof StudioError ? error.message : `Unexpected problem: ${error.message}`)] };
      }
    },
  );
}

/** Runs one of the studio's scripts and returns what it printed. */
async function script(file, args) {
  try {
    const { stdout, stderr } = await runProgram(process.execPath, [path.join(ROOT, "scripts", file), ...args.map(String)], { cwd: ROOT, maxBuffer: 1 << 26 });
    return [stdout, stderr].map((part) => part.trim()).filter(Boolean).join("\n");
  } catch (error) {
    throw new StudioError([error.stdout, error.stderr].map((part) => part?.trim()).filter(Boolean).join("\n") || error.message);
  }
}

/** The end of a log, without progress bars drawing over themselves. */
function readable(log, lines = 40) {
  const progress = /^(Rendered|Encoded|Bundling) .*\d/;
  const kept = log.map((line) => line.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").split("\r").at(-1).trimEnd()).filter(Boolean);
  return kept.filter((line, i) => !progress.test(line) || !progress.test(kept[i + 1] ?? "")).slice(-lines).join("\n");
}

/** Reads the video list from the registry's text, because the file itself is TypeScript. */
function listVideos() {
  const source = fs.readFileSync(path.join(ROOT, "src/registry.ts"), "utf8");
  return [...source.matchAll(/\n {4}id: "([^"]+)",[\s\S]*?width: (\d+),\s*height: (\d+),/g)].map(([, id, width, height]) => ({ id, size: `${width}x${height}` }));
}

function assertVideoId(id) {
  const videos = listVideos();
  if (!videos.some((video) => video.id === id)) throw new StudioError(`No video called "${id}". There are: ${videos.map((video) => video.id).join(", ")}.`);
}

/** A picture small enough to look at without filling the agent's context. */
async function picture(file) {
  const { stdout } = await runProgram("ffmpeg", ["-v", "error", "-i", file, "-vf", "scale='min(1280,iw)':-2", "-frames:v", "1", "-q:v", "4", "-f", "image2pipe", "-c:v", "mjpeg", "-"], { encoding: "buffer", maxBuffer: 1 << 26 });
  return { type: "image", data: stdout.toString("base64"), mimeType: "image/jpeg" };
}

/** The real path of a picture in the studio's own folders. An agent cannot reach the person's other pictures. */
function studioPicture(asked) {
  const file = path.resolve(ROOT, asked);
  if (!/\.(png|jpe?g|webp)$/i.test(file) || !fs.existsSync(file)) throw new StudioError(`No picture at ${asked}.`);
  const real = fs.realpathSync(file);
  if (!["out", "public", "src"].some((dir) => real.startsWith(path.join(fs.realpathSync(ROOT), dir) + path.sep))) throw new StudioError("Only pictures in the studio's out/, public/ or src/ can be used. Copy it there first.");
  return real;
}

const slug = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "lowercase letters, numbers and hyphens");
const video = z.string().describe("The video, as project/slug. Example: my-app/summer-launch");
const videoId = z.string().describe("The composition id from studio_status. Example: MyApp-SummerLaunch");

// ---------------------------------------------------------------- Start

tool(
  "studio_status",
  { title: "Studio status", description: "The studio folder, its videos and brands, which accounts are connected, spending limits, and running jobs. Call it first.", readOnly: true },
  async () => {
    const { clips, language } = readConfig();
    const status = {
      folder: ROOT,
      version: VERSION,
      missing: checkComputer().filter(({ ok, later }) => !ok && !later).map(({ name, fix }) => `${name}: ${fix}`),
      language,
      videos: listVideos(),
      brands: fs.readdirSync(path.join(ROOT, "src/brands")).filter((file) => file.endsWith(".ts")).map((file) => file.slice(0, -3)),
      accounts: (await accountStatus()).map(({ id, makes, connected }) => ({ id, makes, connected })),
      connectAccounts: "The person connects accounts in a terminal, in the studio folder: pnpm launch setup. Never ask for a key in the chat.",
      clips: { provider: clips.provider, models: clips.models, maxUsdPerClip: clips.maxUsdPerClip, maxUsdPerDay: clips.maxUsdPerDay, spentTodayUsd: Number(spentToday().toFixed(2)) },
      runningJobs: listJobs().filter((job) => job.status === "running").map(({ id, title }) => ({ id, title })),
    };
    return JSON.stringify(status, null, 2);
  },
);

tool(
  "workflow_guide",
  {
    title: "Workflow guide",
    description: `How to make a good video here. Read "workflow" before anything else. Topics: ${Object.entries(GUIDES).map(([id, { about }]) => `${id} (${about})`).join(", ")}.`,
    input: { topic: z.enum(Object.keys(GUIDES)).default("workflow") },
    readOnly: true,
  },
  async ({ topic }) => `Studio folder: ${ROOT}\nFile: ${GUIDES[topic].file}\n\n${fs.readFileSync(path.join(ROOT, GUIDES[topic].file), "utf8")}`,
);

// ---------------------------------------------------------------- Make and look

tool(
  "create_brand",
  {
    title: "Create a brand",
    description: "Creates src/brands/<slug>.ts for the project the video is for. Read that project's design files first: theme, CSS variables, fonts, logo. Only primaryColor is real in the new file, so then replace every other color and the fonts with the project's, and put its logo in public/brands/<slug>/.",
    input: {
      slug,
      name: z.string().min(1),
      primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).describe("From the project's files, not a guess"),
      mode: z.enum(["light", "dark"]).default("light").describe("The theme the product opens in"),
      designFiles: z.array(z.string().trim().min(1)).min(1).describe("The files you read the design from, relative to the project. Example: app/globals.css. If there is no code, the site or brand files the person gave you"),
    },
  },
  ({ slug: id, name, primaryColor, mode, designFiles }) => script("new-brand.mjs", [id, name, primaryColor, mode, "--from", designFiles.join(",")]),
);

tool(
  "create_video",
  {
    title: "Create a video",
    description: `Creates a video with placeholder words and registers it. Create the brand first (same slug as the project). Then edit the files it returns. Kinds: ${Object.entries(MODES).map(([id, { about }]) => `${id} (${about})`).join("; ")}. Let the person choose, with workflow_guide "kinds".`,
    input: { project: slug, slug, kind: z.enum(Object.keys(MODES)).default("screen"), seconds: z.number().min(5).max(180).optional().describe("Only for screen, 25 when left out. The others are 16 s, cut to their song"), vertical: z.boolean().default(false).describe("Also register a 1080x1920 version for Reels, Shorts and TikTok") },
  },
  ({ project, slug: id, kind, seconds, vertical }) => script("new-video.mjs", [project, id, ...(seconds ? [seconds] : []), "--mode", kind, ...(vertical ? ["--vertical"] : [])]),
);

tool(
  "find_references",
  {
    title: "Find launch films to study",
    description: "Searches the studio's catalog of launch films from Lowkey: hook, first demo, chapters and a written breakdown of each. Do it for every video, before the storyboard, without waiting to be asked. Search two or three ways (the product, the announcement, the look), read the best ones with film, then save 3 or 4 with save_references. Works offline.",
    input: {
      about: z.string().default("").describe("English words for the product, the announcement or the look. Example: developer tool code review"),
      tag: z.string().optional().describe("Only films with this tag, like product-ui, 3d or kinetic-typography. An unknown tag lists them all"),
      limit: z.number().int().min(1).max(30).default(8),
      film: z.string().optional().describe("Instead of a search, everything about one film, as company/film. Example: linear/diffs"),
    },
    readOnly: true,
  },
  async ({ about, tag, limit, film }) => (film ? describe(findFilm(readCatalog(), film)) : listing(searchFilms(readCatalog(), about, { tag, limit }))),
);

tool(
  "save_references",
  {
    title: "Save the films to study",
    description: "Writes the chosen films in the video's REFERENCES.md. Create the video first. Then fill in \"Worth borrowing\" and \"Leave out\" in that file yourself. It does not replace references that are already there.",
    input: { video, films: z.array(z.string()).min(1).max(8).describe("From find_references, as company/film. 3 or 4 is enough") },
  },
  async ({ video: target, films }) => {
    const catalog = readCatalog();
    const chosen = films.map((name) => findFilm(catalog, name));
    const file = referencesFile(target);
    saveReferences(file, referencesPage(catalog, chosen));
    return `Saved ${chosen.map(keyOf).join(", ")} in ${relative(file)}. Now fill in "Worth borrowing" and "Leave out" there.`;
  },
);

tool(
  "check_code",
  { title: "Check the code", description: "Type-checks the studio. Run it after editing scenes and before rendering.", readOnly: true },
  async () => {
    const job = await quickJob({ kind: "check", title: "Code check", script: path.join(ROOT, "node_modules/typescript/bin/tsc"), args: ["--noEmit"] });
    if (job.status === "running") return `Still checking. Wait for job ${job.id} with job_status: "done" means no problems.`;
    if (job.status !== "done") throw new StudioError(readable(job.log, 200).slice(0, 8000));
    return "No problems.";
  },
);

tool(
  "render_still",
  {
    title: "Render one frame",
    description: "Renders one frame of a video and shows it. Use it often while building. Frames are 30 per second.",
    input: { id: videoId, frame: z.number().int().min(0), scale: z.number().min(0.25).max(1).default(0.5) },
  },
  async ({ id, frame, scale }) => {
    assertVideoId(id);
    const file = path.join(ROOT, "out", "stills", `${id.toLowerCase()}-f${frame}.png`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.rmSync(file, { force: true }); // so an old frame is never taken for the new one
    const args = ["still", "src/index.ts", id, file, `--frame=${frame}`, `--scale=${scale}`, "--log=error"];
    const job = await quickJob({ kind: "still", title: `Frame ${frame} of ${id}`, script: path.join(ROOT, "node_modules/@remotion/cli/remotion-cli.js"), args });
    if (job.status === "running") return `Still rendering (the first frame also downloads a browser). Wait for job ${job.id} with job_status, then open ${relative(file)} with view_image.`;
    if (job.status !== "done") throw new StudioError(`The frame did not render:\n${readable(job.log).slice(-3000)}`);
    return [text(relative(file)), await picture(file)];
  },
);

tool(
  "audit_video",
  {
    title: "Review a whole video",
    description: "Starts a quick render that becomes contact sheets, close-ups of the busiest moments, and a list of measured problems. Returns a job: wait with job_status, then open the pictures with view_image.",
    input: { id: videoId, frames: z.string().regex(/^\d+-\d+$/).optional().describe("Only this range, like 300-450"), loop: z.boolean().default(false).describe("The video plays in a circle: also check the seam") },
  },
  async ({ id, frames, loop }) => {
    assertVideoId(id);
    const job = startJob({ kind: "audit", title: `Review of ${id}`, script: "audit.mjs", args: [id, ...(frames ? ["--frames", frames] : []), ...(loop ? ["--loop"] : [])], heavy: true });
    return `Started job ${job}. Call job_status with waitSeconds.`;
  },
);

tool(
  "export_video",
  {
    title: "Export the final files",
    description: "Starts the final render: full-size MP4, a light muted MP4 for a changelog page, and a poster picture, in out/<project>/. Takes minutes. Returns a job for job_status. Review the video first.",
    input: { id: videoId, folder: slug.describe("Folder inside out/, usually the project"), posterFrame: z.number().int().min(0).default(45), transparent: z.boolean().default(false).describe("Instead, the film without its background, to lay over another video or a page") },
  },
  async ({ id, folder, posterFrame, transparent }) => {
    assertVideoId(id);
    const job = startJob({ kind: "export", title: `Export of ${id}`, script: "export-variants.mjs", args: [id, path.join("out", folder), posterFrame, ...(transparent ? ["--transparent"] : [])], heavy: true });
    return `Started job ${job}. Call job_status with waitSeconds.`;
  },
);

tool(
  "job_status",
  {
    title: "Job status",
    description: "How a job is going and the end of its log. waitSeconds makes the call return as soon as the job ends, or after that long.",
    input: { job: z.string(), waitSeconds: z.number().min(0).max(50).default(30) },
    readOnly: true,
  },
  async ({ job, waitSeconds }) => {
    const { status, title } = await waitForJob(job, waitSeconds);
    return `${title}: ${status}\n\n${readable(jobLog(job))}`;
  },
);

tool("cancel_job", { title: "Cancel a job", description: "Stops a running job. A clip already sent to a provider is still made and charged; run generate_clip with the same values later to collect it.", input: { job: z.string() } }, async ({ job }) => {
  cancelJob(job);
  return `Stopped "${readJob(job).title}".`;
});

tool(
  "view_image",
  {
    title: "Look at a picture",
    description: "Shows a picture from the studio's out/, public/ or src/ folder, such as the sheets from audit_video.",
    input: { path: z.string().describe("Path inside the studio folder") },
    readOnly: true,
  },
  async ({ path: asked }) => [await picture(studioPicture(asked))],
);

// ---------------------------------------------------------------- Clips

const clipRequest = {
  prompt: z.string().min(1).describe("What happens in the shot, how the camera moves, the light. No text or logos: those are added in the scene."),
  image: z.string().optional().describe("Start from this picture: a path inside the studio folder, or an https link. generate_clip sends the file to the provider"),
  seconds: z.number().min(1).max(60).default(5),
  aspect: z.enum(["16:9", "9:16", "1:1"]).default("16:9"),
  provider: z.enum(["runway", "higgsfield"]).optional().describe("Leave out to use the person's default"),
  model: z.string().optional().describe("Leave out to use the person's default"),
  sound: z.boolean().default(false).describe("Clips normally play muted under the video's own sound"),
  params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional().describe("Extra fields for this model, sent as they are"),
};

/** A local picture must be one of the studio's, because it goes to the provider. */
const withStudioImage = (input) => (input.image && !/^https:\/\//.test(input.image) ? { ...input, image: studioPicture(input.image) } : input);

tool(
  "list_clip_models",
  { title: "List clip models", description: "The video models the person's account can use, with prices.", input: { provider: z.enum(["runway", "higgsfield"]).optional() }, readOnly: true },
  async ({ provider }) => JSON.stringify(await resolveClipProvider(provider).models(), null, 2),
);

tool("estimate_clip", { title: "Price a clip", description: "The most a clip would cost. Generates nothing and is free. Tell the person this price before generate_clip.", input: clipRequest, readOnly: true }, async (input) => {
  const { provider, model, seconds, aspect, usd } = await estimateClip(withStudioImage(input));
  const { maxUsdPerClip, maxUsdPerDay } = readConfig().clips;
  return `${provider} ${model}, ${seconds}s, ${aspect}: up to ${dollars(usd)}.\nLimits set by the person: ${dollars(maxUsdPerClip)} per clip, ${dollars(maxUsdPerDay)} per day (${dollars(spentToday())} used today).`;
});

tool(
  "generate_clip",
  {
    title: "Generate a clip (costs money)",
    description:
      "Generates a clip with the person's Runway or Higgsfield key and saves it in the video's folder. It costs real money, so only call it after the person agreed to the price from estimate_clip. Returns a job for job_status. If it is interrupted, call it again with the same values: it collects the same clip and does not pay twice.",
    input: { ...clipRequest, video, name: slug.describe("Name for the clip's file"), approvedUsd: z.number().positive().describe("The dollar amount the person agreed to") },
  },
  async ({ video: target, name, approvedUsd, ...input }) => {
    // Refuse what can be refused now, so the agent does not have to read it from a job's log.
    const { request, account } = normalizeRequest(withStudioImage(input));
    const paths = clipPaths(target, name);
    if (!fs.existsSync(paths.pending)) {
      if (fs.existsSync(paths.file)) throw new StudioError(`There is already a clip called "${name}". Pick another name.`);
      checkSpend({ usd: 0, approvedUsd });
    }
    const args = ["--video", target, "--name", name, `--prompt=${request.prompt}`, "--provider", account.id, `--model=${request.model}`, "--seconds", request.seconds, "--aspect", request.aspect];
    if (request.image) args.push(`--image=${request.image}`);
    if (request.sound) args.push("--sound");
    for (const [key, value] of Object.entries(request.params)) args.push(`--param=${key}=${value}`);
    const job = startJob({ kind: "clip", title: `Clip ${name} for ${target}`, script: "clips/generate.mjs", args: [...args, "--approve-usd", approvedUsd] });
    return `Started job ${job}. Clips take from one to several minutes: call job_status with waitSeconds.`;
  },
);

tool(
  "add_clip",
  {
    title: "Add a clip made elsewhere",
    description: "Downloads a clip made with another tool (a Runway, Higgsfield or ElevenLabs connector, or a file) into the video's folder and records how it was made. Provider links expire, so do this right after the clip is ready.",
    input: { video, name: slug, from: z.string().describe("https link or absolute file path"), provider: z.string(), model: z.string(), prompt: z.string() },
  },
  ({ video: target, name, from, ...origin }) => importClip({ from, video: target, name, origin }),
);

// ---------------------------------------------------------------- Sound

const soundFile = (target, name) => {
  const { project, slug: id } = findVideo(target);
  return `public/projects/${project}/${id}/${name}.mp3`;
};
const COSTS = "Uses the person's ElevenLabs credits. The same request again is free.";

tool("list_voices", { title: "List voices", description: "The free voices made on this computer, and those of the person's ElevenLabs account when it is connected.", input: { filter: z.string().optional().describe("A word of the description, like calm") }, readOnly: true }, ({ filter }) =>
  script("voice/cli.mjs", ["voices", ...(filter ? [`--filter=${filter}`] : [])]),
);

tool(
  "generate_voice",
  {
    title: "Generate narration",
    description: "Speaks a line and saves the audio plus the time of every word, for captions. The free voice costs nothing and is made on this computer. A voice from ElevenLabs uses the person's credits, and the same request again is free. Agree on the script and the voice with the person first.",
    input: {
      video,
      name: slug.describe("Example: vo-01"),
      text: z.string().min(1),
      voice: z.string().optional().describe(`A free voice (${Object.keys(VOICES).join(", ")}) or an ElevenLabs id, from list_voices. Left out, it is the person's own ElevenLabs default when they set one, and otherwise a free voice`),
      language: z.enum(LANGUAGES).optional().describe("What the text is written in. Only for the free voice"),
      speed: z.number().min(0.7).max(1.3).optional(),
    },
  },
  async ({ video: target, name, text: line, voice, language, speed }) => {
    const args = ["voice", "--out", soundFile(target, name), `--text=${line}`, ...(voice ? [`--voice=${voice}`] : []), ...(language ? ["--lang", language] : []), ...(speed ? ["--speed", speed] : [])];
    const job = await quickJob({ kind: "voice", title: `Narration ${name} for ${target}`, script: "voice/cli.mjs", args });
    if (job.status === "running") return `Still speaking (the first time, the free voice downloads about 150 MB). Wait for job ${job.id} with job_status.`;
    if (job.status !== "done") throw new StudioError(readable(job.log));
    return readable(job.log);
  },
);

tool(
  "generate_music",
  {
    title: "Generate music",
    description: `Makes an instrumental track and finds its beats, so scene changes can land on them. ${COSTS}`,
    input: { video, name: slug.default("bg"), prompt: z.string().min(1), seconds: z.number().min(5).max(180).default(30) },
  },
  async ({ video: target, name, prompt, seconds }) => {
    const file = soundFile(target, name);
    const made = await script("elevenlabs/cli.mjs", ["music", "--out", file, `--prompt=${prompt}`, "--seconds", seconds]);
    return `${made}\n\n${await script("audio/beats.mjs", [file])}`;
  },
);

tool(
  "generate_sound",
  {
    title: "Generate a sound effect",
    description: `Makes one sound effect. Look in the free library first: its 157 sounds are listed in src/kit/sfx-library.json and by "pnpm audio:sounds <words>". ${COSTS}`,
    input: { video, name: slug, prompt: z.string().min(1), seconds: z.number().min(0.5).max(22).optional() },
  },
  ({ video: target, name, prompt, seconds }) => script("elevenlabs/cli.mjs", ["sfx", "--out", soundFile(target, name), `--prompt=${prompt}`, ...(seconds ? ["--duration", seconds] : [])]),
);

// ---------------------------------------------------------------- Prompt

server.registerPrompt(
  "launch-video",
  { title: "Make a launch video", description: "Start a launch or changelog video", argsSchema: { about: z.string().describe("The product or feature, and where the video will be posted") } },
  ({ about }) => ({
    messages: [{ role: "user", content: text(`Make a launch video with Launch Studio about: ${about}\n\nCall studio_status and workflow_guide (topic "workflow") first, then follow that workflow. Before the storyboard, read the files of the project this is for, tell me what design you found and in which files, and use that design. Pick 3 or 4 films with find_references and tell me what you borrow from each. If you don't know where the project is, ask me. Show me the storyboard before you build it, and the price before anything that costs money.`) }],
  }),
);

await server.connect(new StdioServerTransport());
