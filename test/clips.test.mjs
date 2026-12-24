import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { isPublicAddress } from "../scripts/clips/download.mjs";
import { spentToday } from "../scripts/lib/spend.mjs";
import { fakeService, makeStudio } from "./helpers.mjs";

let studio, runway, higgsfield, mp4, png, script, env;
const CLIP = ["clip", "--video", "acme/launch", "--name", "wave", "--prompt", "A calm wave"];
const generated = (file) => studio.at("public/projects/acme/launch/generated", file);
const counted = () => spentToday(studio.root);
const reset = () => {
  fs.rmSync(studio.at("public/projects/acme/launch/generated"), { recursive: true, force: true });
  fs.rmSync(studio.at(".launch-studio"), { recursive: true, force: true });
  fs.rmSync(studio.at("studio.config.json"), { force: true });
  runway.requests.length = 0;
  higgsfield.requests.length = 0;
  Object.assign(script, { price: 12, charged: undefined, cancel: undefined, submit: null, resubmit: null, polls: [], idempotent: new Map() });
};

before(async () => {
  studio = makeStudio();
  fs.mkdirSync(studio.at("public/projects/acme/launch"), { recursive: true });
  const file = studio.at("clip.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=1920x1080:r=30:d=0.3", "-pix_fmt", "yuv420p", file]);
  mp4 = fs.readFileSync(file);
  png = studio.at("first-frame.png");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=red:s=64x64", "-frames:v", "1", png]);

  script = {};
  const entry = (route, extra = {}) => ({
    path: route,
    requestName: "kling3.0_pro",
    state: "available",
    price: { unit: "credits_per_second", credits: script.price, maximumCredits: 17 },
    inputSchema: { properties: { duration: { type: "integer", minimum: 3, maximum: 15 }, ratio: { enum: ["1920:1080", "1080:1920", "1440:1440"] }, audio: { type: "boolean" }, ...extra } },
  });
  runway = await fakeService({
    "GET /v1/organization": () => [200, { tier: {}, creditBalance: 1250, usage: {} }],
    "GET /v1/model_catalog": () => [200, { schemaVersion: 1, models: [{ id: "k", name: "Kling", medium: "video", entries: [entry("/v1/text_to_video"), entry("/v1/image_to_video")] }], ungroupedEntries: [] }],
    "POST /v1/uploads": () => [200, { uploadUrl: `${runway.url}/bucket`, fields: { key: "abc" }, runwayUri: "runway://file" }],
    "POST /bucket": () => [204],
    "POST /v1/text_to_video": () => script.submit?.() ?? [200, { id: "task-1", estimatedCost: { credits: script.charged ?? 60 } }],
    "POST /v1/image_to_video": () => [200, { id: "task-1", estimatedCost: { credits: 60 } }],
    "GET /v1/tasks/task-1": () => script.polls.shift() ?? [200, { status: "SUCCEEDED", output: [`${runway.url}/result.mp4`], cost: { credits: 60 } }],
    "DELETE /v1/tasks/task-1": () => script.cancel ?? [204],
    "GET /result.mp4": () => [200, mp4],
  });
  higgsfield = await fakeService({
    "POST /estimate/alibaba/happy-wan/text-to-video": () => [200, { usd: "1.00" }],
    "POST /estimate/alibaba/happy-wan/image-to-video": () => [200, { usd: "1.00" }],
    "POST /files/generate-upload-url": () => [200, { public_url: "https://cdn.test/in.png", upload_url: `${higgsfield.url}/bucket`, upload_headers: { "Content-Type": "image/png", "x-amz-tagging": "retention=temporary" } }],
    "PUT /bucket": () => [200],
    "POST /alibaba/happy-wan/image-to-video": () => [200, { status: "queued", request_id: "req-9" }],
    "POST /alibaba/happy-wan/text-to-video": ({ headers }) => {
      const key = headers["idempotency-key"];
      const first = !script.idempotent.has(key);
      script.idempotent.set(key, "req-9");
      return (first ? script.submit?.() : script.resubmit?.()) || [200, { status: "queued", request_id: "req-9" }];
    },
    "GET /requests/req-9/status": () => script.polls.shift() ?? [200, { status: "completed", video: { url: `${higgsfield.url}/result.mp4` } }],
    "GET /result.mp4": () => [200, mp4],
  });
  env = { RUNWAYML_API_SECRET: "rw-key", RUNWAY_API_BASE: runway.url, HF_API_KEY_ID: "id", HF_API_KEY_SECRET: "secret", HIGGSFIELD_API_BASE: higgsfield.url };
});
beforeEach(reset);
after(() => {
  runway.close();
  higgsfield.close();
  studio.remove();
});

const onRunway = (...args) => studio.run([...CLIP, "--provider", "runway", ...args], { env });
const onHiggsfield = (...args) => studio.run([...CLIP, "--provider", "higgsfield", ...args], { env });

test("shows the price and generates nothing without approval", async () => {
  const { code, output } = await onRunway();
  assert.equal(code, 0);
  // 5 seconds at the model's highest rate, 17 credits
  assert.match(output, /up to \$0\.85[\s\S]*Nothing was generated[\s\S]*--approve-usd 0\.85/);
  assert.equal(runway.count("POST", "/v1/text_to_video"), 0);
});

test("generates on Runway in the model's own size, muted, and records it", async () => {
  script.polls = [[200, { status: "PENDING" }], [200, { status: "RUNNING", progress: 0.5 }]];
  const { code, output } = await onRunway("--approve-usd", "1", "--aspect", "9:16", "--param", "cfgScale=0.4");
  assert.equal(code, 0, output);
  const sent = runway.find("POST", "/v1/text_to_video");
  assert.deepEqual(sent.body, { model: "kling3.0_pro", promptText: "A calm wave", duration: 5, ratio: "1080:1920", audio: false, cfgScale: 0.4 });
  assert.equal(sent.headers.authorization, "Bearer rw-key");
  assert.equal(sent.headers["x-runway-version"], "2024-11-06");
  assert.match(output, /1920x1080, 30 fps[\s\S]*Cost: \$0\.60/);
  const meta = JSON.parse(fs.readFileSync(generated("wave.meta.json"), "utf8"));
  assert.equal(meta.provider, "runway");
  assert.equal(meta.usd, 0.6);
  assert.deepEqual(fs.readdirSync(generated("")).sort(), ["wave.meta.json", "wave.mp4"]);
  assert.equal(counted(), 0.6);
});

test("sends a local image to each provider, and never leaks the key to storage", async () => {
  assert.equal((await onRunway("--approve-usd", "1", "--image", png)).code, 0);
  assert.equal(runway.find("POST", "/v1/image_to_video").body.promptImage, "runway://file");
  assert.equal(runway.find("POST", "/bucket").headers.authorization, undefined);
  fs.rmSync(generated(""), { recursive: true });
  const second = await onHiggsfield("--approve-usd", "1", "--image", png);
  assert.equal(second.code, 0, second.output);
  assert.equal(higgsfield.find("POST", "/alibaba/happy-wan/image-to-video").body.image_url, "https://cdn.test/in.png");
  assert.equal(higgsfield.find("PUT", "/bucket").headers.authorization, undefined);
});

test("stops at the approval and at both limits", async () => {
  assert.match((await onRunway("--approve-usd", "0.5")).output, /more than the \$0\.50 approved/);
  fs.writeFileSync(studio.at("studio.config.json"), JSON.stringify({ clips: { maxUsdPerClip: 0.7 } }));
  assert.match((await onRunway("--approve-usd", "5")).output, /limit of \$0\.70 per clip/);
  fs.writeFileSync(studio.at("studio.config.json"), JSON.stringify({ clips: { maxUsdPerDay: 1.2 } }));
  assert.equal((await onRunway("--approve-usd", "5")).code, 0);
  const next = await studio.run(["clip", "--video", "acme/launch", "--name", "second", "--prompt", "x", "--provider", "runway", "--approve-usd", "5"], { env });
  assert.match(next.output, /limit of \$1\.20 per day/);
  assert.equal(runway.count("POST", "/v1/text_to_video"), 1);
});

test("cancels when Runway's own price is over the approval", async () => {
  script.charged = 300;
  const { code, output } = await onRunway("--approve-usd", "1");
  assert.equal(code, 1);
  assert.match(output, /priced this clip at \$3\.00/);
  assert.equal(runway.count("DELETE", "/v1/tasks/task-1"), 1);
});

test("the limits also apply to Runway's own price, whatever was approved", async () => {
  script.charged = 500;
  const { code, output } = await onRunway("--approve-usd", "50");
  assert.equal(code, 1);
  assert.match(output, /\$5\.00, more than the \$2\.00 allowed/);
  assert.equal(runway.count("DELETE", "/v1/tasks/task-1"), 1);
});

test("a clip that could not be cancelled is counted, and can be collected", async () => {
  script.charged = 300;
  script.cancel = [500, { error: "busy" }];
  const { code, output } = await onRunway("--approve-usd", "1");
  assert.equal(code, 1);
  assert.match(output, /\$3\.00[\s\S]*could not be cancelled/);
  assert.equal(counted(), 3);
  script.polls = [[200, { status: "SUCCEEDED", output: [`${runway.url}/result.mp4`], cost: { credits: 300 } }]];
  const again = await onRunway();
  assert.equal(again.code, 0, again.output);
  assert.equal(runway.count("POST", "/v1/text_to_video"), 1);
  assert.equal(counted(), 3);
});

test("clips started together share one daily limit", async () => {
  fs.writeFileSync(studio.at("studio.config.json"), JSON.stringify({ clips: { maxUsdPerDay: 1.4 } }));
  const start = (name) => studio.run(["clip", "--video", "acme/launch", "--name", name, "--prompt", "x", "--provider", "runway", "--approve-usd", "1"], { env });
  const results = await Promise.all(["one", "two", "three"].map(start));
  assert.equal(results.filter(({ code }) => code === 0).length, 1, results.map(({ output }) => output).join("\n"));
  assert.equal(runway.count("POST", "/v1/text_to_video"), 1);
});

test("a refused order is not counted, a lost answer is", async () => {
  script.submit = () => [400, { error: "no" }];
  await onRunway("--approve-usd", "1");
  assert.equal(counted(), 0);
  script.submit = () => "hang up";
  await onRunway("--approve-usd", "1");
  assert.equal(counted(), 0.85);
  reset();
  script.submit = () => [408, { error: "timeout" }];
  await onRunway("--approve-usd", "1");
  assert.equal(counted(), 0.85);
});

test("a refused second try does not forget the first one", async () => {
  script.submit = () => "hang up";
  assert.equal((await onHiggsfield("--approve-usd", "1")).code, 1);
  for (const status of [401, 409, 429]) {
    script.resubmit = () => [status, { error: "no" }];
    const { code, output } = await onHiggsfield("--approve-usd", "1");
    assert.equal(code, 1);
    assert.match(output, /may already exist and be charged/);
    assert.equal(counted(), 1);
    assert.ok(fs.existsSync(generated("wave.pending.json")));
  }
  script.resubmit = null;
  const again = await onHiggsfield("--approve-usd", "1");
  assert.equal(again.code, 0, again.output);
  assert.equal(script.idempotent.size, 1);
  assert.equal(counted(), 1);
});

test("asking for a price does not send the picture", async () => {
  const { code, output } = await onHiggsfield("--image", png);
  assert.equal(code, 0, output);
  assert.equal(higgsfield.count("POST", "/files/generate-upload-url"), 0);
  assert.equal(higgsfield.count("PUT", "/bucket"), 0);
});

test("a link to this computer or its network is refused", async () => {
  const add = (from) => studio.run(["clip-add", "--from", from, "--video", "acme/launch", "--name", "link", "--provider", "p", "--model", "m", "--prompt", "p"]);
  const answers = await Promise.all([`${runway.url}/result.mp4`, "https://127.0.0.1/a.mp4", "https://[::1]/a.mp4", "https://localhost/a.mp4", "https://169.254.169.254/latest"].map(add));
  assert.match(answers[0].output, /must start with https/);
  for (const { code, output } of answers.slice(1)) {
    assert.equal(code, 1);
    assert.match(output, /on this computer or its network/);
  }
  for (const address of ["8.8.8.8", "2606:4700::1111"]) assert.ok(isPublicAddress(address), address);
  for (const address of ["10.1.2.3", "172.20.0.1", "192.168.0.9", "100.64.0.1", "::ffff:127.0.0.1", "fd00::1", "fe80::1", "64:ff9b::7f00:1"]) assert.ok(!isPublicAddress(address), address);
});

test("extra parameters cannot change what was priced", async () => {
  for (const param of ["duration=15", "model=other", "ratio=1440:1440"]) {
    const { code, output } = await onRunway("--approve-usd", "1", "--param", param);
    assert.equal(code, 1);
    assert.match(output, /cannot be an extra parameter/);
  }
  const { output } = await onHiggsfield("--param", "duration=15");
  assert.match(output, /Use seconds instead/);
  assert.equal(runway.requests.length + higgsfield.requests.length, 0);
});

test("a cut connection while waiting does not lose or repeat the clip", async () => {
  script.polls = ["hang up", [503, { error: "busy" }]];
  assert.equal((await onRunway("--approve-usd", "1")).code, 0);
  reset();
  script.polls = [[401, { error: "expired" }]];
  assert.equal((await onRunway("--approve-usd", "1")).code, 1);
  assert.ok(fs.existsSync(generated("wave.pending.json")));
  const again = await onRunway();
  assert.equal(again.code, 0, again.output);
  assert.match(again.output, /Nothing new is charged/);
  assert.equal(runway.count("POST", "/v1/text_to_video"), 1);
});

test("Runway: an answer lost while ordering is never ordered again", async () => {
  script.submit = () => "hang up";
  assert.equal((await onRunway("--approve-usd", "1")).code, 1);
  const again = await onRunway("--approve-usd", "1");
  assert.match(again.output, /may already exist and be charged/);
  assert.equal(runway.count("POST", "/v1/text_to_video"), 1);
});

test("Higgsfield: a lost answer is asked again with the same key", async () => {
  script.submit = () => "hang up";
  assert.equal((await onHiggsfield("--approve-usd", "1")).code, 1);
  const again = await onHiggsfield("--approve-usd", "1");
  assert.equal(again.code, 0, again.output);
  assert.equal(script.idempotent.size, 1);
  const sent = higgsfield.find("POST", "/alibaba/happy-wan/text-to-video");
  assert.deepEqual(sent.body, { prompt: "A calm wave", duration: 5, aspect_ratio: "16:9", generate_audio: false });
  assert.equal(sent.headers.authorization, "Key id:secret");
});

test("explains refusals and failures, and lets the person try again", async () => {
  script.submit = () => [400, { error: "Prompt not allowed" }];
  assert.match((await onRunway("--approve-usd", "1")).output, /Runway answered 400: Prompt not allowed/);
  assert.ok(!fs.existsSync(generated("wave.pending.json")));
  script.submit = null;
  script.polls = [[200, { status: "nsfw" }]];
  assert.match((await onHiggsfield("--approve-usd", "1")).output, /blocked by content moderation\. Not charged/);
  assert.match((await onRunway("--seconds", "40")).output, /3 to 15 seconds, not 40/);
  assert.match((await onRunway("--model", "nope")).output, /Available: kling3\.0_pro/);
  assert.match((await onRunway("--aspect", "5:1")).output, /no 5:1 size/);
});

test("keeps an existing clip, and asks which provider when both are connected", async () => {
  await onRunway("--approve-usd", "1");
  assert.match((await onRunway("--approve-usd", "1")).output, /already exists/);
  assert.match((await studio.run(CLIP, { env })).output, /Both runway and higgsfield are connected/);
  assert.match((await studio.run(CLIP)).output, /No video account is connected/);
});

test("clip-add and clean keep paid clips", async () => {
  const from = path.join(studio.root, "clip.mp4");
  const add = await studio.run(["clip-add", "--from", from, "--video", "acme/launch", "--name", "hand", "--provider", "runway", "--model", "m", "--prompt", "p"]);
  assert.match(add.output, /Saved public\/projects\/acme\/launch\/generated\/hand\.mp4/);
  fs.copyFileSync(from, studio.at("public/projects/acme/launch/recording.mp4"));
  await studio.run(["clean"]);
  assert.ok(fs.existsSync(generated("hand.mp4")));
  assert.ok(!fs.existsSync(studio.at("public/projects/acme/launch/recording.mp4")));
});
