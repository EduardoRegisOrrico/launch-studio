import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** The studio folder. Commands work from any directory because nothing reads the cwd for it. */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;

export const SLUG = /^[a-z0-9][a-z0-9-]*$/;

/** An error whose message is meant for the person. The CLI prints it without a stack trace. */
export class StudioError extends Error {}

/** A value as one word of a shell command that is printed for someone to copy, whatever is in it. */
export const quote = (arg) => (/^[\w@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replaceAll("'", `'\\''`)}'`);

/** Runs npm or npx. On Windows they are scripts, which only start through a shell, so never pass text or a path from someone else. */
export const runNpm = (command, args, options) => execFileSync(command, args, { ...options, shell: process.platform === "win32" });

export const relative = (file) => path.relative(ROOT, file) || ".";

/**
 * Apps opened from the Dock or a launcher start with a short PATH that has no Homebrew in it,
 * so an agent there would not find node or ffmpeg. Adds the usual places.
 */
export function widenPath(env = process.env) {
  const extra = [path.dirname(process.execPath), "/opt/homebrew/bin", "/usr/local/bin", path.join(os.homedir(), ".local/bin")];
  const current = (env.PATH ?? "").split(path.delimiter).filter(Boolean);
  env.PATH = [...current, ...extra.filter((dir) => !current.includes(dir))].join(path.delimiter);
  return env;
}

export const localBin = (name) => path.join(ROOT, "node_modules", ".bin", name);

export function parseEnv(text) {
  const values = {};
  for (const raw of text.split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(raw);
    if (!match) continue;
    const quoted = /^(["'])(.*)\1$/.exec(match[2]);
    values[match[1]] = quoted ? quoted[2] : match[2];
  }
  return values;
}

/** Loads .env.local, then .env. Variables already set in the shell win. */
export function loadStudioEnv(root = ROOT) {
  for (const name of [".env.local", ".env"]) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) continue;
    for (const [key, value] of Object.entries(parseEnv(fs.readFileSync(file, "utf8")))) {
      if (value && !process.env[key]) process.env[key] = value;
    }
  }
}

/** Sets or removes (null) variables in .env, leaves every other line alone, readable only by the owner. */
export function writeEnv(changes, root = ROOT) {
  const file = path.join(root, ".env");
  const left = { ...changes };
  const lines = (fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\n+$/, "").split("\n") : []).flatMap((line) => {
    const key = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line)?.[1];
    if (!key || !(key in changes)) return [line];
    if (!(key in left)) return [];
    const value = left[key];
    delete left[key];
    return value === null ? [] : [`${key}=${value}`];
  });
  for (const [key, value] of Object.entries(left)) if (value !== null) lines.push(`${key}=${value}`);
  fs.writeFileSync(file, `${lines.join("\n")}\n`, { mode: 0o600 });
  fs.chmodSync(file, 0o600);
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) delete process.env[key];
    else process.env[key] = value;
  }
}

/** Settings without secrets live in studio.config.json. These apply until it says otherwise. */
export const DEFAULT_CONFIG = {
  /** Language of the placeholder copy in new videos: en or pt-BR */
  language: "en",
  clips: {
    /** Provider used when a command does not name one */
    provider: null,
    models: { runway: "kling3.0_pro", higgsfield: "alibaba/happy-wan" },
    /** Nothing above these is ever generated, whatever an agent approves */
    maxUsdPerClip: 2,
    maxUsdPerDay: 10,
  },
};

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const merge = (base, over) =>
  Object.fromEntries(
    [...new Set([...Object.keys(base), ...Object.keys(over)])].map((key) => [
      key,
      isObject(base[key]) && isObject(over[key]) ? merge(base[key], over[key]) : key in over ? over[key] : base[key],
    ]),
  );

const configFile = (root) => path.join(root, "studio.config.json");

export function readConfig(root = ROOT) {
  let saved = {};
  if (fs.existsSync(configFile(root))) {
    try {
      saved = JSON.parse(fs.readFileSync(configFile(root), "utf8"));
    } catch (error) {
      throw new StudioError(`studio.config.json is not valid JSON: ${error.message}`);
    }
  }
  const config = merge(DEFAULT_CONFIG, saved);
  for (const key of ["maxUsdPerClip", "maxUsdPerDay"]) {
    const limit = config.clips[key];
    if (typeof limit !== "number" || !(limit >= 0)) throw new StudioError(`clips.${key} in studio.config.json must be a number of dollars, got ${JSON.stringify(limit)}.`);
  }
  return config;
}

export function writeConfig(changes, root = ROOT) {
  const saved = fs.existsSync(configFile(root)) ? JSON.parse(fs.readFileSync(configFile(root), "utf8")) : {};
  fs.writeFileSync(configFile(root), `${JSON.stringify(merge(saved, changes), null, 2)}\n`);
}

/** Splits "project/video" and checks that the video exists. */
export function findVideo(value, root = ROOT) {
  const [project, slug, ...extra] = String(value ?? "").split("/");
  if (extra.length || !SLUG.test(project) || !SLUG.test(slug ?? "")) {
    throw new StudioError(`The video must look like my-app/summer-launch, got "${value}".`);
  }
  const assets = path.join(root, "public/projects", project, slug);
  if (!fs.existsSync(assets) && !fs.existsSync(path.join(root, "src/projects", project, slug))) {
    throw new StudioError(`No video called ${project}/${slug}. Create it first: pnpm new:video ${project} ${slug}`);
  }
  return { project, slug, assets };
}

/** `--flag value`, `--flag=value` and bare `--flag`. A flag given twice becomes a list. */
export function parseArgs(argv) {
  const positional = [];
  const flags = {};
  const put = (key, value) => {
    flags[key] = key in flags ? [flags[key], value].flat() : value;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) {
      positional.push(arg);
      continue;
    }
    const eq = arg.indexOf("=");
    if (eq !== -1) put(arg.slice(2, eq), arg.slice(eq + 1));
    else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith("--")) put(arg.slice(2), argv[++i]);
    else put(arg.slice(2), true);
  }
  return { positional, flags };
}

/** Runs a command's main function: friendly errors in one line, unexpected ones with a stack. */
export async function runMain(main) {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof StudioError ? error.message : error);
    process.exitCode = 1;
  }
}
