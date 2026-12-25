#!/usr/bin/env node
/**
 * Adds the studio's MCP server to an AI agent, and optionally the services' own hosted servers.
 *
 * Usage:
 *   pnpm launch connect                    show the agents on this computer
 *   pnpm launch connect <agent>            show the change, ask, then make it
 *     --with runway,higgsfield,elevenlabs  also add those services (sign-in happens in the agent)
 *     --yes                                don't ask
 *     --print                              only show it
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getAccount } from "../lib/accounts.mjs";
import { ROOT, StudioError, parseArgs, runMain, widenPath } from "../lib/studio.mjs";
import { confirm, interactive } from "./ask.mjs";

const NAME = "launch-studio";
const home = (...parts) => path.join(os.homedir(), ...parts);

/** Homebrew's real node path changes with every upgrade. The link in bin/ does not. */
function stableNode() {
  const real = fs.realpathSync(process.execPath);
  return ["/opt/homebrew/bin/node", "/usr/local/bin/node", "/usr/bin/node"].find((file) => fs.existsSync(file) && fs.realpathSync(file) === real) ?? process.execPath;
}

const studioServer = () => ({ name: NAME, command: stableNode(), args: [path.join(ROOT, "bin", "launch-studio.mjs"), "mcp"] });
const hostedServer = (id) => ({ name: getAccount(id).id, url: getAccount(id).connector });

const findCommand = (name) => {
  const found = spawnSync("which", [name], { encoding: "utf8" });
  return found.status === 0 ? found.stdout.trim() : null;
};

const mcpServers = (entry) => ({ path: ["mcpServers"], entry });
const plainEntry = (server) => (server.url ? { url: server.url } : { command: server.command, args: server.args });

/** OpenCode 2 moved the servers one level down and flipped "enabled" into "disabled". */
function openCodeEntry(server) {
  const version = spawnSync("opencode", ["--version"], { encoding: "utf8" }).stdout ?? "";
  const second = Number(/(\d+)\./.exec(version)?.[1] ?? 1) >= 2;
  const entry = server.url ? { type: "remote", url: server.url } : { type: "local", command: [server.command, ...server.args] };
  return second ? { path: ["mcp", "servers"], entry } : { path: ["mcp"], entry: { ...entry, enabled: true } };
}

export const AGENTS = {
  claude: {
    name: "Claude Code",
    found: () => findCommand("claude"),
    has: (server) => spawnSync("claude", ["mcp", "get", server.name], { encoding: "utf8", cwd: os.homedir() }),
    command: (server) =>
      server.url
        ? ["claude", "mcp", "add", "--scope", "user", "--transport", "http", server.name, server.url]
        : ["claude", "mcp", "add", "--scope", "user", server.name, "--", server.command, ...server.args],
    signIn: (id) => `in Claude Code, type /mcp, pick ${id} and sign in`,
    skills: () => home(".claude", "skills"),
  },
  codex: {
    name: "Codex",
    found: () => findCommand("codex"),
    has: (server) => spawnSync("codex", ["mcp", "get", server.name], { encoding: "utf8" }),
    command: (server) => (server.url ? ["codex", "mcp", "add", server.name, "--url", server.url] : ["codex", "mcp", "add", server.name, "--", server.command, ...server.args]),
    signIn: (id) => `run: codex mcp login ${id}`,
  },
  cursor: {
    name: "Cursor",
    found: () => findCommand("cursor") ?? (fs.existsSync(home(".cursor")) ? home(".cursor") : null),
    file: () => home(".cursor", "mcp.json"),
    entry: (server) => mcpServers(plainEntry(server)),
    signIn: (id) => `in Cursor, open Settings, MCP, and connect ${id}`,
  },
  vscode: {
    name: "VS Code",
    found: () => findCommand("code"),
    command: (server) => ["code", "--add-mcp", JSON.stringify(server.url ? { name: server.name, type: "http", url: server.url } : { name: server.name, type: "stdio", command: server.command, args: server.args })],
    signIn: (id) => `VS Code opens the ${id} sign-in the first time the server starts`,
  },
  gemini: {
    name: "Gemini CLI",
    found: () => findCommand("gemini"),
    file: () => home(".gemini", "settings.json"),
    entry: (server) => mcpServers(server.url ? { httpUrl: server.url } : plainEntry(server)),
    signIn: (id) => `in Gemini CLI, type /mcp auth ${id}`,
  },
  opencode: {
    name: "OpenCode",
    found: () => findCommand("opencode"),
    file: () => [home(".config", "opencode", "opencode.jsonc"), home(".config", "opencode", "opencode.json")].find((file) => fs.existsSync(file)) ?? home(".config", "opencode", "opencode.json"),
    entry: openCodeEntry,
    signIn: (id) => `run: opencode mcp auth ${id}`,
  },
  "claude-desktop": {
    name: "Claude Desktop",
    found: () => (fs.existsSync(path.dirname(AGENTS["claude-desktop"].file())) ? path.dirname(AGENTS["claude-desktop"].file()) : null),
    file: () =>
      process.platform === "darwin"
        ? home("Library", "Application Support", "Claude", "claude_desktop_config.json")
        : path.join(process.env.APPDATA ?? home(".config"), "Claude", "claude_desktop_config.json"),
    entry: (server) => (server.url ? null : mcpServers(plainEntry(server))),
    hostedNote: (server) => `Claude Desktop takes hosted servers in its own settings: Customize, Connectors, Add custom connector, ${server.url}`,
    note: "Restart Claude Desktop to load it. A chat app also needs access to the studio folder to write scenes; Claude Code, Codex and Cursor already have it.",
  },
};

const quote = (arg) => (/^[\w@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replaceAll("'", `'\\''`)}'`);

/** Adds one entry to an agent's JSON settings and leaves everything else in the file as it was. */
export function planFile(file, { path: keys, entry }, name) {
  const exists = fs.existsSync(file);
  const snippet = JSON.stringify([...keys, name].reduceRight((inner, key) => ({ [key]: inner }), entry), null, 2);
  let settings = {};
  if (exists) {
    const text = fs.readFileSync(file, "utf8");
    try {
      settings = text.trim() ? JSON.parse(text) : {};
    } catch {
      // Comments would be lost by rewriting the file, so the person pastes it instead.
      return { state: "manual", show: `${file} has comments or is not plain JSON. Add this to it by hand:\n${snippet}` };
    }
  }
  let place = settings;
  for (const key of keys) place = place[key] ??= {};
  if (JSON.stringify(place[name]) === JSON.stringify(entry)) return { state: "done" };
  place[name] = entry;
  return {
    state: "change",
    show: `Add to ${file}:\n${snippet}`,
    apply() {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const backup = `${file}.before-launch-studio`;
      if (exists && !fs.existsSync(backup)) fs.copyFileSync(file, backup);
      fs.writeFileSync(file, `${JSON.stringify(settings, null, 2)}\n`);
    },
  };
}

function planCommand(agent, server) {
  const known = agent.has?.(server);
  if (known?.status === 0) {
    const same = `${known.stdout}${known.stderr}`.includes(server.url ?? server.args[0]);
    if (same) return { state: "done" };
    return { state: "manual", show: `${agent.name} already has another server called ${server.name}. Remove it first: ${agent.command(server)[0]} mcp remove ${server.name}` };
  }
  const [command, ...args] = agent.command(server);
  return {
    state: "change",
    show: `Run: ${[command, ...args].map(quote).join(" ")}`,
    apply: () => execFileSync(command, args, { stdio: ["ignore", "pipe", "inherit"], cwd: os.homedir() }),
  };
}

/** Claude Code also gets the studio's skills, as links to the ones in this folder. */
function planSkill(agent, skill) {
  const link = path.join(agent.skills(), skill);
  const target = path.join(ROOT, "skills", skill);
  if (fs.existsSync(link)) return fs.realpathSync(link) === fs.realpathSync(target) ? { skill, state: "done" } : { skill, state: "manual", show: `Left ${link} alone: it already holds another skill.` };
  return {
    skill,
    state: "change",
    show: `Link the /${skill} skill: ${link} -> ${target}`,
    apply() {
      fs.mkdirSync(path.dirname(link), { recursive: true });
      fs.symlinkSync(target, link, "dir");
    },
  };
}

export async function connectAgent(id, { hosted = [], yes = false, print = false } = {}) {
  const agent = AGENTS[id];
  if (!agent) throw new StudioError(`Unknown agent "${id}". Choose from: ${Object.keys(AGENTS).join(", ")}, other.`);
  if (agent.command && !agent.found()) throw new StudioError(`${agent.name} was not found on this computer.`);

  const steps = [];
  for (const server of [studioServer(), ...hosted.map(hostedServer)]) {
    if (agent.file) {
      const change = agent.entry(server);
      steps.push({ server, ...(change ? planFile(agent.file(), change, server.name) : { state: "manual", show: agent.hostedNote(server) }) });
      // Each change to a file starts from the one before it.
      if (change && steps.at(-1).state === "change" && !print) steps.at(-1).apply = () => planFile(agent.file(), change, server.name).apply?.();
    } else steps.push({ server, ...planCommand(agent, server) });
  }
  if (agent.skills) for (const skill of fs.readdirSync(path.join(ROOT, "skills")).filter((name) => !name.startsWith("."))) steps.push(planSkill(agent, skill));

  const changes = steps.filter(({ state }) => state === "change");
  for (const { state, show, server, skill } of steps) {
    if (state === "done") console.log(server ? `${server.name} is already in ${agent.name}.` : `The /${skill} skill is already linked.`);
    else console.log(show);
  }
  if (!changes.length) return;
  if (print) return;
  if (!yes) {
    if (!interactive()) {
      console.log("\nNothing was changed. Run it again with --yes to make these changes.");
      return;
    }
    if (!(await confirm(`\nMake ${changes.length === 1 ? "this change" : "these changes"}?`))) return;
  }
  for (const { apply } of changes) apply();
  console.log(`\nDone. Open a new ${agent.name} session in the folder of the project the video is for, and ask: "Make a launch video for this project with Launch Studio. Read its files first and use its design."`);
  if (agent.note) console.log(agent.note);
  for (const { server, state } of steps) if (server?.url && state === "change") console.log(`To sign in to ${getAccount(server.name).name}: ${agent.signIn(server.name)}.`);
}

export const detectAgents = () => Object.entries(AGENTS).filter(([, agent]) => agent.found()).map(([id, agent]) => ({ id, name: agent.name }));

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  widenPath();
  await runMain(async () => {
    const { positional, flags } = parseArgs(process.argv.slice(2));
    const hosted = typeof flags.with === "string" ? flags.with.split(",").filter(Boolean) : [];
    hosted.forEach(getAccount);
    const [id] = positional;
    if (!id) {
      const found = detectAgents();
      console.log(found.length ? "Agents on this computer:" : "No known agent was found on this computer.");
      for (const agent of found) console.log(`  ${agent.name.padEnd(15)} pnpm launch connect ${agent.id}`);
      console.log(`  ${"Any other".padEnd(15)} pnpm launch connect other`);
    } else if (id === "other") {
      const { command, args } = studioServer();
      const servers = { [NAME]: { command, args }, ...Object.fromEntries(hosted.map((name) => [name, { url: hostedServer(name).url }])) };
      console.log(`Most agents take this in their MCP settings:\n${JSON.stringify({ mcpServers: servers }, null, 2)}`);
    } else {
      await connectAgent(id, { hosted, yes: Boolean(flags.yes), print: Boolean(flags.print) });
    }
  });
}
