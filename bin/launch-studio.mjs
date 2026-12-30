#!/usr/bin/env node
/** One command for the whole studio. It works from any folder: `pnpm launch` here, or `launch-studio` once linked. */
import { spawn } from "node:child_process";
import path from "node:path";
import { ROOT, VERSION, localBin, widenPath } from "../scripts/lib/studio.mjs";

const node = (script, ...before) => ({ run: process.execPath, before: [path.join(ROOT, "scripts", script), ...before] });
const remotion = (...before) => ({ run: localBin("remotion"), before });

const COMMANDS = {
  "Get started": {
    setup: ["Connect your accounts and your AI agent, step by step", node("setup/setup.mjs")],
    doctor: ["Check that everything the studio needs is here (--online also tests the keys)", node("setup/doctor.mjs")],
    connect: ["Teach the AI agents on this computer to use the studio (--mcp: how to add it as an MCP server)", node("setup/connect.mjs")],
    accounts: ["List accounts, or: accounts add <name>, accounts remove <name>", node("setup/accounts.mjs")],
    mcp: ["The studio as an MCP server, over stdio. Your agent starts it by itself", null],
  },
  "Make a video": {
    refs: ['Launch films to study first: refs search "<words>", refs show <company/film>', node("lowkey/cli.mjs")],
    study: ["Measure how a reference video is built: study <file.mp4>", node("study.mjs")],
    brand: ['New brand: brand <project> "<Name>" "#6366f1" <light|dark>', node("new-brand.mjs")],
    video: ["New video: video <project> <slug> <seconds> [--mode screen|flat|3d|footage] [--vertical]", node("new-video.mjs")],
    studio: ["Open Remotion Studio to preview and scrub", remotion("studio")],
    still: ["One frame as a picture: still <VideoId> <file.png> --frame=30", remotion("still", "src/index.ts")],
    audit: ["Contact sheets and measured problems: audit <VideoId> [--loop]", node("audit.mjs")],
    export: ["Final files: export <VideoId> out/<project> <posterFrame> [--transparent]", node("export-variants.mjs")],
    clean: ["Delete temporary recordings and renders", node("clean-media.mjs")],
  },
  "Sound (music and sfx use ElevenLabs)": {
    sounds: ["Find a free sound of the studio: sounds glass", node("audio/library.mjs")],
    voices: ["List the free voices, and those of your ElevenLabs account", node("voice/cli.mjs", "voices")],
    voice: ['Narration, free: voice --out <file.mp3> --text "..." [--voice F4] [--lang en]', node("voice/cli.mjs", "voice")],
    music: ['Music: music --out <file.mp3> --prompt "..." --seconds 30', node("elevenlabs/cli.mjs", "music")],
    sfx: ['Sound effect: sfx --out <file.mp3> --prompt "..."', node("elevenlabs/cli.mjs", "sfx")],
    words: ["What is said in a recording, word by word: words <file>", node("voice/words.mjs")],
    "voice-clean": ["Take the noise out from behind a voice: voice-clean <file>", node("voice/clean.mjs")],
    beats: ["Find the beats of a song: beats <file.mp3>", node("audio/beats.mjs")],
  },
  "Clips and recordings": {
    clip: ['AI clip: clip --video <project>/<slug> --name <clip> --prompt "..." (prints the price first)', node("clips/generate.mjs")],
    models: ["Video models your account can use", node("clips/models.mjs")],
    "clip-add": ["Bring in a clip made elsewhere", node("clips/add.mjs")],
    "clip-own": ["Bring in a clip you filmed: clip-own --from <file> --video <project>/<slug>", node("clips/own.mjs")],
    "clip-match": ["Give the clips of a video one look: clip-match --video <project>/<slug>", node("clips/match.mjs")],
    "clip-faces": ["Find the faces, so that captions stay off them: clip-faces --video <project>/<slug>", node("clips/faces.mjs")],
    capture: ["Record a web app: capture --script <scenario.json> --out <file.mp4>", node("capture/cli.mjs")],
  },
};

function help() {
  const lines = [`Launch Studio ${VERSION}`, "", "Usage: pnpm launch <command>   (file paths are relative to the studio folder)"];
  for (const [group, commands] of Object.entries(COMMANDS)) {
    lines.push("", group);
    for (const [name, [about]] of Object.entries(commands)) lines.push(`  ${name.padEnd(11)} ${about}`);
  }
  return lines.join("\n");
}

const [name, ...args] = process.argv.slice(2);
widenPath();

if (name === undefined || ["help", "--help", "-h"].includes(name)) {
  console.log(help());
} else if (["--version", "-v"].includes(name)) {
  console.log(VERSION);
} else if (name === "mcp") {
  try {
    await import("../scripts/mcp/server.mjs");
  } catch (error) {
    if (error.code !== "ERR_MODULE_NOT_FOUND") throw error;
    // stdout belongs to the protocol, so problems go to stderr.
    console.error(`Launch Studio is not installed yet. Run: cd "${ROOT}" && pnpm install`);
    process.exitCode = 1;
  }
} else {
  const command = Object.assign({}, ...Object.values(COMMANDS))[name]?.[1];
  if (!command) {
    console.error(`Unknown command "${name}".\n\n${help()}`);
    process.exitCode = 1;
  } else {
    const child = spawn(command.run, [...command.before, ...args], { cwd: ROOT, stdio: "inherit" });
    child.on("error", (error) => {
      console.error(error.code === "ENOENT" ? "Dependencies are missing. Run: pnpm install" : error.message);
      process.exitCode = 1;
    });
    child.on("exit", (code, signal) => {
      process.exitCode = code ?? (signal ? 1 : 0);
    });
    for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
  }
}
