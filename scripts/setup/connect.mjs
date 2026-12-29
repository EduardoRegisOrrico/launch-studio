#!/usr/bin/env node
/**
 * Teaches the AI agents on this computer to use the studio, by linking its skills into the folders they read.
 *
 * Usage: pnpm launch connect    show the links, ask, then make them
 *          --yes                don't ask
 *          --print              only show them
 *          --mcp                show how to add the studio's MCP server to an agent, and change nothing
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROOT, parseArgs, quote, runMain, widenPath } from "../lib/studio.mjs";
import { confirm, interactive } from "./ask.mjs";

/** Claude Code has a folder of its own. The others share one. */
const AGENTS = [
  { name: "Claude Code", command: "claude", folder: ".claude" },
  { name: "Codex", command: "codex", folder: ".agents" },
  { name: "Cursor", command: "cursor", folder: ".agents" },
  { name: "VS Code", command: "code", folder: ".agents" },
  { name: "Gemini CLI", command: "gemini", folder: ".agents" },
  { name: "OpenCode", command: "opencode", folder: ".agents" },
];

const isHere = ({ command }) => (process.env.PATH ?? "").split(path.delimiter).some((dir) => ["", ".cmd", ".exe"].some((ending) => fs.existsSync(path.join(dir, command + ending))));

function plan(folder, skill) {
  const link = path.join(os.homedir(), folder, "skills", skill);
  const target = path.join(ROOT, "skills", skill);
  if (fs.existsSync(link)) return fs.realpathSync(link) === fs.realpathSync(target) ? { show: `The ${skill} skill is already linked in ${path.dirname(link)}.` } : { show: `Left ${link} alone: it already holds another skill.` };
  return {
    show: `Link ${link} -> ${target}`,
    apply() {
      fs.mkdirSync(path.dirname(link), { recursive: true });
      fs.rmSync(link, { force: true }); // a link to a studio folder that was moved
      fs.symlinkSync(target, link, "junction");
    },
  };
}

export async function connectAgents({ yes = false, print = false } = {}) {
  const found = AGENTS.filter(isHere);
  if (!found.length) {
    console.log(`No known agent was found on this computer. Any agent can use the studio: tell it to read ${path.join(ROOT, "skills/launch-video/SKILL.md")}`);
    return;
  }
  console.log(`Agents on this computer: ${found.map(({ name }) => name).join(", ")}\n`);
  const skills = fs.readdirSync(path.join(ROOT, "skills")).filter((name) => !name.startsWith("."));
  const steps = [...new Set(found.map(({ folder }) => folder))].flatMap((folder) => skills.map((skill) => plan(folder, skill)));
  for (const { show } of steps) console.log(show);
  const changes = steps.filter(({ apply }) => apply);
  if (print) return;
  if (changes.length) {
    if (!yes && !interactive()) return console.log("\nNothing was changed. Run it again with --yes to make these links.");
    if (!yes && !(await confirm("\nMake these links?"))) return;
    for (const { apply } of changes) apply();
  }
  console.log('\nReady. Open a new session of your agent in the folder of the project the video is for, and ask: "Make a launch video for this project with Launch Studio. Read its files first and use its design."');
}

/** Homebrew's real node path changes with every upgrade. The link in bin/ does not. */
function stableNode() {
  const real = fs.realpathSync(process.execPath);
  return ["/opt/homebrew/bin/node", "/usr/local/bin/node", "/usr/bin/node"].find((file) => fs.existsSync(file) && fs.realpathSync(file) === real) ?? process.execPath;
}

/** The owner adds the server to their agent, so no agent's settings change by surprise. Apps start it with a short PATH, so the paths are whole. */
export function mcpHelp() {
  const server = { command: stableNode(), args: [path.join(ROOT, "bin", "launch-studio.mjs"), "mcp"] };
  const line = [server.command, ...server.args].map(quote).join(" ");
  return `To give an agent the studio as an MCP server, add it once:

  Claude Code  claude mcp add --scope user launch-studio -- ${line}
  Codex        codex mcp add launch-studio -- ${line}
  VS Code      code --add-mcp ${quote(JSON.stringify({ name: "launch-studio", type: "stdio", ...server }))}

Cursor, Gemini CLI, Claude Desktop and most others take this in their MCP settings:

${JSON.stringify({ mcpServers: { "launch-studio": server } }, null, 2)}

Then open a new session of the agent.`;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  widenPath();
  await runMain(() => {
    const { flags } = parseArgs(process.argv.slice(2));
    if (flags.mcp) return console.log(mcpHelp());
    return connectAgents({ yes: Boolean(flags.yes), print: Boolean(flags.print) });
  });
}
