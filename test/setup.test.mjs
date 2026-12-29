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

test("every agent gets the studio's skills, in the folder it reads, and keeps its own", async () => {
  for (const agent of ["claude", "codex", "gemini"]) writeHome(`bin/${agent}`, "");
  writeHome(".claude/skills/video-sound/SKILL.md", "the person's own");
  const PATH = [home("bin"), "/usr/bin", "/bin"].join(path.delimiter);
  const connect = (...flags) => studio.run(["connect", ...flags], { env: { PATH } });

  const asked = await connect();
  assert.match(asked.output, /Claude Code, Codex, .*Gemini CLI/);
  assert.match(asked.output, /Nothing was changed/);
  await connect("--print");
  assert.deepEqual([fs.existsSync(home(".agents")), fs.readdirSync(home(".claude/skills"))], [false, ["video-sound"]]);

  // The studio was in another folder before, and that link leads nowhere now.
  fs.symlinkSync(home("moved-away"), home(".claude/skills/launch-video"));
  const { code, output } = await connect("claude", "--yes"); // naming an agent was needed once
  assert.equal(code, 0, output);
  assert.match(output, /Left .*video-sound alone/);
  assert.equal(fs.readFileSync(home(".claude/skills/video-sound/SKILL.md"), "utf8"), "the person's own");
  for (const skill of ["launch-video", "video-script", "video-study", "film-idea", "song-cut", "one-object", "moving-words"]) for (const folder of [".claude", ".agents"]) assert.equal(fs.realpathSync(home(folder, "skills", skill)), studio.at("skills", skill));
  assert.match((await connect("--yes")).output, /The video-study skill is already linked/);
});

test("says how to add the MCP server, with whole paths, and changes nothing", async () => {
  const before = fs.readdirSync(studio.home, { recursive: true }).length;
  const { code, output } = await studio.run(["connect", "--mcp"]);
  assert.equal(code, 0, output);
  assert.match(output, /claude mcp add --scope user launch-studio -- \/.*node.* mcp\n/);
  const { command, args } = JSON.parse(output.slice(output.indexOf("\n{"), output.lastIndexOf("}") + 1)).mcpServers["launch-studio"];
  assert.ok(path.isAbsolute(command) && fs.existsSync(command), command);
  assert.deepEqual(args, [studio.at("bin/launch-studio.mjs"), "mcp"]);
  assert.equal(fs.readdirSync(studio.home, { recursive: true }).length, before);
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
