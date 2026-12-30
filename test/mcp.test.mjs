import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { makeStudio } from "./helpers.mjs";

const bin = fileURLToPath(new URL("../bin/launch-studio.mjs", import.meta.url));
const client = new Client({ name: "test", version: "1.0.0" });
const call = async (name, args = {}, to = client) => {
  const result = await to.callTool({ name, arguments: args });
  return { error: Boolean(result.isError), text: result.content.find((part) => part.type === "text")?.text ?? "", image: result.content.find((part) => part.type === "image") };
};

before(async () => {
  // Started from another folder with a short PATH, the way a desktop app starts it.
  // The keys are blank on purpose: no test may use the person's real accounts.
  const env = { PATH: "/usr/bin:/bin", HOME: process.env.HOME, RUNWAYML_API_SECRET: "test-secret-do-not-show", RUNWAY_API_BASE: "http://127.0.0.1:9" };
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [bin, "mcp"], cwd: "/", env }));
});
after(() => client.close());

test("tells an agent how to start", async () => {
  assert.match(client.getInstructions(), /workflow_guide first/);
  const { tools } = await client.listTools();
  for (const name of ["studio_status", "workflow_guide", "create_video", "find_references", "save_references", "render_still", "export_video", "job_status", "estimate_clip", "generate_clip", "generate_voice"]) {
    assert.ok(tools.some((tool) => tool.name === name), name);
  }
  const { prompts } = await client.listPrompts();
  assert.deepEqual(prompts.map(({ name }) => name), ["launch-video"]);
});

test("asks for the design of the project the video is for", async () => {
  assert.match(client.getInstructions(), /each video is for another project/);
  const { text } = await call("workflow_guide");
  assert.match(text, /Read the project's design/);
  // Without the files it was read from, a brand would be a guess.
  const brand = { slug: "never-made", name: "Never Made", primaryColor: "#123456" };
  const { error, text: problem } = await call("create_brand", brand).catch((reason) => ({ error: true, text: reason.message }));
  assert.equal(error, true);
  assert.match(problem, /designFiles/);
  assert.equal((await call("create_brand", { ...brand, designFiles: [] }).catch(() => ({ error: true }))).error, true);
});

test("reports the studio without showing keys", async () => {
  const { text } = await call("studio_status");
  const status = JSON.parse(text);
  assert.ok(status.videos.some(({ id }) => id === "Example-StarterLaunch"));
  assert.equal(status.accounts.find(({ id }) => id === "runway").connected, true);
  assert.deepEqual(status.missing, []);
  assert.ok(!text.includes("test-secret"));
});

test("serves the guide", async () => {
  const { text } = await call("workflow_guide", { topic: "review" });
  assert.match(text, /Lens 1/);
  // Every skill in the studio has a topic, so agents without skills can read it too.
  const topics = { "launch-video": "workflow", "video-study": "study", "video-script": "script", "video-sound": "sound", "film-idea": "idea", "song-cut": "song-cut", "one-object": "one-object", "moving-words": "moving-words" };
  assert.deepEqual(fs.readdirSync(new URL("../skills", import.meta.url)).filter((name) => !name.startsWith(".")).sort(), Object.keys(topics).sort());
  for (const [skill, topic] of Object.entries(topics)) {
    assert.match((await call("workflow_guide", { topic })).text, new RegExp(`\\nname: ${skill}\\n`));
  }
});

test("makes a brand and a video of the kind that was asked for", async () => {
  const studio = makeStudio();
  const own = new Client({ name: "test", version: "1.0.0" });
  try {
    await own.connect(new StdioClientTransport({ command: process.execPath, args: [studio.at("bin/launch-studio.mjs"), "mcp"], cwd: "/", env: { PATH: process.env.PATH, HOME: studio.home } }));
    const brand = await call("create_brand", { slug: "my-app", name: "My App", primaryColor: "#123456", designFiles: ["app/globals.css"] }, own);
    assert.equal(brand.error, false, brand.text);
    assert.match(studio.read("src/brands/my-app.ts"), /#123456/);

    const video = await call("create_video", { project: "my-app", slug: "big-release", kind: "flat", vertical: true }, own);
    assert.equal(video.error, false, video.text);
    assert.ok(fs.existsSync(studio.at("src/projects/my-app/big-release/words.ts")));
    assert.match((await call("create_video", { project: "my-app", slug: "big-release", kind: "flat" }, own)).text, /already exists/);
    assert.equal((await call("create_video", { project: "my-app", slug: "tour", seconds: 20 }, own)).error, false);
    const { videos } = JSON.parse((await call("studio_status", {}, own)).text);
    for (const id of ["MyApp-BigRelease", "MyApp-BigReleaseVertical", "MyApp-Tour"]) assert.ok(videos.some((each) => each.id === id), id);

    // Films to study, from the catalog to the video's own file
    assert.match((await call("find_references", { about: "developer tool code review" }, own)).text, /^linear\/diffs /m);
    assert.match((await call("find_references", { film: "linear/diffs" }, own)).text, /Chapters:/);
    const references = await call("save_references", { video: "my-app/tour", films: ["linear/diffs", "attio/ask-attio"] }, own);
    assert.equal(references.error, false, references.text);
    assert.match(studio.read("src/projects/my-app/tour/REFERENCES.md"), /\| https:\/\/lowkey\.so\/attio\/ask-attio \|/);
    assert.equal((await call("save_references", { video: "my-app/tour", films: ["mobbin/mcp"] }, own)).error, true);

    // A free voice by default: nobody's credits are used without an id from their account.
    assert.match((await call("list_voices", { filter: "calm" }, own)).text, /M5 {2}man, warm and calm/);
    assert.match((await call("generate_voice", { video: "my-app/nothing", name: "vo-01", text: "Hello." }, own)).text, /No video called/);
  } finally {
    await own.close();
    studio.remove();
  }
});

test("refuses unknown videos, escapes and unapproved clips", async () => {
  assert.match((await call("render_still", { id: "--props=x", frame: 0 })).text, /No video called/);
  assert.equal((await call("view_image", { path: "../../../etc/hosts" })).error, true);
  assert.match((await call("view_image", { path: "node_modules/x.png" })).text, /No picture/);
  const clip = { prompt: "a wave", video: "nobody/nothing", name: "wave", approvedUsd: 1 };
  assert.match((await call("generate_clip", clip)).text, /No video called nobody\/nothing/);
  assert.equal((await call("generate_clip", { ...clip, approvedUsd: 0 })).error, true);
  const outside = path.join(os.tmpdir(), `launch-studio-private-${process.pid}.png`);
  fs.writeFileSync(outside, "a private picture");
  for (const name of ["estimate_clip", "generate_clip"]) {
    assert.match((await call(name, { ...clip, image: outside })).text, /Copy it there first/);
  }
  fs.rmSync(outside);
  assert.match((await call("job_status", { job: "../../x" })).text, /No job called/);
});

test("says when a provider cannot be reached", async () => {
  const { error, text } = await call("estimate_clip", { prompt: "a wave" });
  assert.equal(error, true);
  assert.match(text, /Could not reach Runway/);
});
