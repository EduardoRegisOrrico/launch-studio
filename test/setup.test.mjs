import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { fakeService, makeStudio } from "./helpers.mjs";

let studio, elevenlabs, env;
const KEY = "sk_test_0123456789abcdef";

before(async () => {
  studio = makeStudio();
  elevenlabs = await fakeService({
    "GET /v1/user/subscription": ({ headers }) =>
      headers["xi-api-key"] === KEY ? [200, { tier: "creator", character_limit: 1000, character_count: 100 }] : [401, { detail: { message: "Invalid API key" } }],
  });
  env = { ELEVENLABS_API_BASE: elevenlabs.url };
});
after(() => {
  elevenlabs.close();
  studio.remove();
});

const home = (...parts) => path.join(studio.home, ...parts);
const writeHome = (file, text) => {
  fs.mkdirSync(path.dirname(home(file)), { recursive: true });
  fs.writeFileSync(home(file), text);
};

test("an account key is tested, then saved for its owner only, and the rest of .env stays", async () => {
  fs.writeFileSync(studio.at(".env"), "# mine\nOTHER=1\nELEVENLABS_API_KEY=\n");

  const refused = await studio.run(["accounts", "add", "elevenlabs", "--stdin"], { env, input: "sk_wrong\n" });
  assert.equal(refused.code, 1);
  assert.match(refused.output, /refused this key, so it was not saved/);
  assert.equal(studio.read(".env"), "# mine\nOTHER=1\nELEVENLABS_API_KEY=\n");

  const added = await studio.run(["accounts", "add", "elevenlabs", "--stdin"], { env, input: `${KEY}\n` });
  assert.equal(added.code, 0, added.output);
  assert.match(added.output, /900 credits left/);
  assert.ok(!added.output.includes(KEY));
  assert.equal(studio.read(".env"), `# mine\nOTHER=1\nELEVENLABS_API_KEY=${KEY}\n`);
  assert.equal(fs.statSync(studio.at(".env")).mode & 0o777, 0o600);

  const listed = await studio.run(["accounts", "--online"], { env });
  assert.match(listed.output, /ElevenLabs .*ok: creator plan/);
  assert.match(listed.output, /Runway .*no key/);
  assert.ok(!listed.output.includes(KEY));

  const removed = await studio.run(["accounts", "remove", "elevenlabs"], { env });
  assert.equal(removed.code, 0, removed.output);
  assert.equal(studio.read(".env"), "# mine\nOTHER=1\n");
});

test("an agent cannot type a key for the person", async () => {
  const { code, output } = await studio.run(["accounts", "add", "runway"]);
  assert.equal(code, 1);
  assert.match(output, /typed by the account's owner/);
});

test("connecting an agent keeps its other settings, makes a backup, and is safe to repeat", async () => {
  const before = JSON.stringify({ theme: "dark", mcpServers: { other: { command: "x" } } });
  writeHome(".cursor/mcp.json", before);

  const shown = await studio.run(["connect", "cursor", "--print"]);
  assert.match(shown.output, /launch-studio/);
  assert.equal(fs.readFileSync(home(".cursor/mcp.json"), "utf8"), before);

  const asked = await studio.run(["connect", "cursor"]);
  assert.match(asked.output, /Nothing was changed/);
  assert.equal(fs.readFileSync(home(".cursor/mcp.json"), "utf8"), before);

  const done = await studio.run(["connect", "cursor", "--with", "runway,higgsfield", "--yes"]);
  assert.equal(done.code, 0, done.output);
  const settings = JSON.parse(fs.readFileSync(home(".cursor/mcp.json"), "utf8"));
  assert.equal(settings.theme, "dark");
  assert.deepEqual(settings.mcpServers.other, { command: "x" });
  assert.deepEqual(settings.mcpServers["launch-studio"].args, [studio.at("bin/launch-studio.mjs"), "mcp"]);
  assert.deepEqual(settings.mcpServers.runway, { url: "https://mcp.runwayml.com/mcp" });
  assert.deepEqual(settings.mcpServers.higgsfield, { url: "https://mcp.higgsfield.ai/mcp" });
  assert.equal(fs.readFileSync(home(".cursor/mcp.json.before-launch-studio"), "utf8"), before);

  const again = await studio.run(["connect", "cursor", "--with", "runway", "--yes"]);
  assert.match(again.output, /launch-studio is already in Cursor/);
  assert.match(again.output, /runway is already in Cursor/);
});

test("each agent gets the format it reads", async () => {
  await studio.run(["connect", "gemini", "--with", "runway", "--yes"]);
  const gemini = JSON.parse(fs.readFileSync(home(".gemini/settings.json"), "utf8")).mcpServers;
  assert.equal(gemini.runway.httpUrl, "https://mcp.runwayml.com/mcp");
  assert.ok(gemini["launch-studio"].command);

  await studio.run(["connect", "opencode", "--yes"]);
  const mcp = JSON.parse(fs.readFileSync(home(".config/opencode/opencode.json"), "utf8")).mcp;
  const entry = (mcp.servers ?? mcp)["launch-studio"];
  assert.equal(entry.type, "local");
  assert.equal(entry.command.at(-1), "mcp");

  const other = await studio.run(["connect", "other", "--with", "elevenlabs"]);
  assert.match(other.output, /"mcpServers"/);
  assert.match(other.output, /api\.elevenlabs\.io\/v1\/mcp/);
});

test("Claude Code gets every skill of the studio, and keeps its own", async () => {
  const bin = home("bin");
  writeHome("bin/claude", '#!/bin/sh\n[ "$2" = add ]\n'); // knows no server yet, and takes any new one
  fs.chmodSync(path.join(bin, "claude"), 0o755);
  writeHome(".claude/skills/video-sound/SKILL.md", "the person's own");
  const PATH = `${bin}${path.delimiter}${process.env.PATH}`;

  const { code, output } = await studio.run(["connect", "claude", "--yes"], { env: { PATH } });
  assert.equal(code, 0, output);
  assert.match(output, /Left .*video-sound alone/);
  assert.equal(fs.readFileSync(home(".claude/skills/video-sound/SKILL.md"), "utf8"), "the person's own");
  for (const skill of ["launch-video", "video-script", "video-study"]) {
    assert.equal(fs.realpathSync(home(".claude/skills", skill)), studio.at("skills", skill));
  }

  const again = await studio.run(["connect", "claude", "--yes"], { env: { PATH } });
  assert.match(again.output, /The \/video-study skill is already linked/);
});

test("a settings file with comments is left alone", async () => {
  const text = '{\n  // my notes\n  "mcp": {}\n}\n';
  writeHome(".config/opencode/opencode.jsonc", text);
  const { output } = await studio.run(["connect", "opencode", "--yes"]);
  assert.match(output, /by hand/);
  assert.equal(fs.readFileSync(home(".config/opencode/opencode.jsonc"), "utf8"), text);
});

test("doctor names what is missing and how to fix it", async () => {
  const missing = await studio.run(["doctor"]);
  assert.equal(missing.code, 1);
  assert.match(missing.output, /MISSING Starter sounds\. Run: node scripts\/audio\/starter-sounds\.mjs/);
  assert.match(missing.output, /up to \$2 each and \$10 a day/);

  fs.mkdirSync(studio.at("public/sfx/wood"), { recursive: true });
  fs.writeFileSync(studio.at("public/sfx/wood/click.wav"), "");
  const ready = await studio.run(["doctor"]);
  assert.equal(ready.code, 0, ready.output);
});

test("new brands and videos compile, whatever they are called and in either language", async () => {
  const commands = [
    ["brand", "my-app", 'My "App"', "#0ea5e9", "light"],
    ["brand", "37things", "37 Things"],
    ["video", "my-app", "summer-launch", "20", "--vertical"],
    ["video", "37things", "2026-recap", "15"],
  ];
  for (const command of commands) {
    const { code, output } = await studio.run(command);
    assert.equal(code, 0, output);
  }
  fs.writeFileSync(studio.at("studio.config.json"), '{ "language": "pt-BR" }');
  assert.equal((await studio.run(["video", "my-app", "novidade", "15"])).code, 0);
  assert.match(studio.read("src/projects/my-app/novidade/NovidadeVideo.tsx"), /Experimente hoje\./);
  assert.match(studio.read("src/projects/my-app/summer-launch/SummerLaunchVideo.tsx"), /Try it today\./);
  assert.match(studio.read("src/registry.ts"), /MyApp-SummerLaunchVertical/);

  const wrong = await studio.run(["brand", "bad", "Bad", "blue"]);
  assert.equal(wrong.code, 1);

  const types = spawnSync(process.execPath, [path.join(studio.root, "node_modules/typescript/bin/tsc"), "--noEmit"], { cwd: studio.root, encoding: "utf8" });
  assert.equal(types.status, 0, types.stdout);
});
