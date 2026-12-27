/**
 * Reads the project a video is about: a folder on this computer or a repository on GitHub. It only
 * reads, and never the files that usually hold keys.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { StudioError } from "../lib/studio.mjs";
import { MAX_FILE } from "./files.mjs";

const API = () => process.env.GITHUB_API_BASE ?? "https://api.github.com";
const RAW = () => process.env.GITHUB_RAW_BASE ?? "https://raw.githubusercontent.com";

const SKIP = /^(node_modules|dist|build|out|vendor|Pods|coverage|DerivedData|target|venv|__pycache__|__snapshots__)$/;
const SKIPPED = /(^|\/)(node_modules|dist|build|out|vendor|Pods|coverage|DerivedData|target|venv|__pycache__|__snapshots__|\.[^/]+)\//;
const FOLDERS_FOR_CODE = /(^|\/)(app|pages|src|components|screens|views|routes|features|ui|lib|packages|apps)\//;

/** Files that usually hold a project's design, best first. */
const DESIGN = [
  /(^|\/)(design|brand|style-?guide|design-system)[^/]*\.mdx?$/i,
  /(^|\/)(globals?|index|app|main|styles?|theme|tokens|variables|colors)\.(css|scss)$/i,
  /(^|\/)tailwind\.config\.\w+$/i,
  /(^|\/)(theme|tokens|colors|palette|typography|design-tokens)(\/index)?\.(ts|tsx|js|json)$/i,
  /(^|\/)app\/(\[[^/]+\]\/)?layout\.tsx$/i,
  /(^|\/)(app\.json|pubspec\.yaml|components\.json)$/i,
];
const PICTURE = /\.(png|jpe?g|webp|svg)$/i;
const FONT = /\.(woff2?|ttf|otf)$/i;
const WORDS = /(^|\/)(messages|locales?|i18n|translations|lang)\/.*\.(json|ts|ya?ml)$/i;
const SCREEN = /\.(tsx|jsx|vue|svelte|astro|html|swift|kt|dart|erb|php)$/i;
/** Hidden files, and files that may hold keys. They are never read, whoever asks. */
const PRIVATE = /(^|\/)(\.[^/]*|[^/]*\.env(\.[^/]*)?|[^/]*\.(pem|key|p8|p12|pfx|ppk|keystore|jks|kdbx|tfvars|tfstate)(\.[^/]*)?|id_(rsa|dsa|ecdsa|ed25519)[^/]*|([^/]*[-_.])?(credentials[^/]*|secrets?\.[^/]+)|[^/]*(service[-_]?account|firebase-adminsdk)[^/]*\.json)$/i;
const BINARY = /\.(png|jpe?g|webp|gif|ico|woff2?|ttf|otf|mp[34]|mov|zip|pdf|wasm|lockb|sqlite|db)$/i;
/** What makes a folder a project. */
const MARKERS = [".git", "package.json", "index.html", "pubspec.yaml", "composer.json", "Gemfile", "pyproject.toml", "requirements.txt", "Cargo.toml", "go.mod", "pom.xml", "build.gradle", "build.gradle.kts", "Package.swift", "app.json"];
const MAX_FILES = 20_000;

const clip = (text, max) => (text.length > max ? `${text.slice(0, max)}\n… (cut here: ${text.length} characters in all)` : text);
const depth = (file) => file.split("/").length;
const byDepth = (a, b) => depth(a.path) - depth(b.path) || a.path.localeCompare(b.path);
const list = (files, max) => [...files.slice(0, max).map(({ path: file }) => `- ${file}`), ...(files.length > max ? [`- … and ${files.length - max} more. Use find to look for one.`] : [])].join("\n") || "- none found";

// ---------------------------------------------------------------- On this computer

const looksLocal = (value) => /^(~|\/|[a-z]:[\\/]|\\\\|file:\/\/)/i.test(value);

/** The real path of something the person named, or an error in plain words. */
export function localPath(value, home = os.homedir()) {
  let asked = value.trim().replace(/^(["'])(.*)\1$/, "$2");
  if (asked.startsWith("file://")) {
    try {
      asked = fileURLToPath(asked);
    } catch {
      throw new StudioError(`${value} is not a file on this computer.`);
    }
  }
  if (/^~(?=$|[\\/])/.test(asked)) asked = path.join(home, asked.slice(1));
  // Windows can write the address of another computer in many ways, and only looking at one signs in there. A drive letter is none of them.
  const isWhole = process.platform === "win32" ? /^[a-z]:[\\/]/i.test(asked) : path.isAbsolute(asked);
  if (!isWhole) throw new StudioError(`Give the whole path of something on this computer, such as ~/code/my-app. Got "${value}".`);
  try {
    return fs.realpathSync.native(asked);
  } catch (error) {
    if (error.code === "EPERM" || error.code === "EACCES") throw new StudioError(`This computer did not let Launch Studio open ${value}. Allow it in the system's privacy settings, or move the folder.`);
    throw new StudioError(`There is nothing at ${value}.`);
  }
}

function openLocal(value, home) {
  const root = localPath(value, home);
  if (!fs.statSync(root).isDirectory()) throw new StudioError(`${value} is a file. Give the project's folder.`);
  if (!MARKERS.some((name) => fs.existsSync(path.join(root, name)))) throw new StudioError(`${value} does not look like a project: it has no package.json, index.html or similar. Give the folder that has it, or work from pictures the person sends.`);
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      if (files.length >= MAX_FILES) return;
      const file = dir ? `${dir}/${entry.name}` : entry.name;
      // Links are left out: they can lead anywhere.
      if (entry.isDirectory()) {
        if (!SKIP.test(entry.name) && !entry.name.startsWith(".")) walk(file);
      } else if (entry.isFile() && !PRIVATE.test(file)) files.push({ path: file });
    }
  };
  walk("");
  return {
    name: path.basename(root),
    about: [`Folder: ${root}`],
    partial: files.length >= MAX_FILES,
    files,
    size: (file) => fs.statSync(path.join(root, file)).size,
    download: async (file) => fs.readFileSync(path.join(root, file)),
  };
}

// ---------------------------------------------------------------- On GitHub

export function parseRepo(value) {
  const match = /^(?:https?:\/\/(?:www\.)?github\.com\/|github\.com\/|git@github\.com:)?([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/.exec(value.trim());
  if (!match || [match[1], match[2]].some((part) => /^\.+$/.test(part))) throw new StudioError(`Give the project's folder on this computer, or its GitHub address such as https://github.com/owner/name. Got "${value}".`);
  return `${match[1]}/${match[2]}`;
}

async function call(url) {
  try {
    return await fetch(url, { headers: { "user-agent": "launch-studio", accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" }, signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new StudioError("GitHub did not answer. Check the internet connection and try again.");
  }
}

async function ask(route) {
  const response = await call(`${API()}${route}`);
  if (response.ok) return response.json();
  if (response.status === 404) return null;
  if (response.status === 403 || response.status === 429) throw new StudioError("GitHub says it was asked too often. Try again in an hour, or download the project with git and use its folder.");
  throw new StudioError(`GitHub answered with an error (${response.status}).`);
}

const notVisible = (repo) => `I cannot see ${repo}. Either the address has a mistake or the project is private. For a private project, one of these works:
- If this chat has its own GitHub connector, read the project with that, and ask the person for the logo as a file.
- If this computer can download it with git, use that folder.
- If neither works, tell the person how to connect GitHub to this chat, or ask for screenshots and the logo. Never ask for a key.`;

async function openGithub(value) {
  const repo = parseRepo(value);
  const info = await ask(`/repos/${repo}`);
  if (!info) throw new StudioError(notVisible(repo));
  const branch = info.default_branch;
  const listing = await ask(`/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
  if (!listing) throw new StudioError(`${repo} is empty.`);
  const files = listing.tree.filter(({ type, mode, path: file }) => type === "blob" && mode !== "120000" && !SKIPPED.test(file) && !PRIVATE.test(file));
  const sizes = new Map(files.map(({ path: file, size }) => [file, size]));
  return {
    name: repo,
    about: [info.description, info.homepage && `Site: ${info.homepage}`].filter(Boolean),
    partial: listing.truncated,
    files,
    size: (file) => sizes.get(file),
    async download(file) {
      const route = file.split("/").map(encodeURIComponent).join("/");
      // From GitHub's file server, because its API only answers 60 times an hour.
      const response = await call(`${RAW()}/${repo}/${encodeURIComponent(branch)}/${route}`);
      if (!response.ok) throw new StudioError(`GitHub answered with an error (${response.status}) for ${file}.`);
      return Buffer.from(await response.arrayBuffer());
    },
  };
}

// ----------------------------------------------------------------

export function projectReader({ home } = {}) {
  /** GitHub projects stay open for a few minutes, so reading more files does not list them all again. */
  const recent = new Map();
  async function open(value) {
    if (looksLocal(value.trim())) return openLocal(value, home);
    const repo = parseRepo(value);
    const kept = recent.get(repo);
    if (kept && kept.at > Date.now() - 300_000) return kept.project;
    const project = await openGithub(repo);
    recent.set(repo, { at: Date.now(), project });
    return project;
  }
  const entry = (project, wanted) => {
    const file = wanted.replaceAll("\\", "/").replace(/^\.?\//, "");
    return { file, there: project.files.some((each) => each.path === file) };
  };

  return {
    /** What someone making a video wants to know first: what it is, how it looks, what is in it. */
    async overview(value) {
      const project = await open(value);
      const pick = (pattern) => project.files.filter(({ path: file }) => pattern.test(file)).sort(byDepth);
      const design = [...new Set(DESIGN.flatMap((pattern) => pick(pattern).slice(0, 3)))].filter(({ path: file }) => project.size(file) < 400_000).slice(0, 7);
      const read = async (file, max) => file && `### ${file.path}\n${clip((await project.download(file.path)).toString("utf8"), max)}`;
      const texts = await Promise.all([read(pick(/^readme(\.mdx?|\.txt)?$/i)[0], 5000), read(pick(/^(changelog|changes|history)\.mdx?$/i)[0], 2500), read(pick(/(^|\/)package\.json$/)[0], 2500), ...design.map((file) => read(file, 6500))]);
      const pictures = pick(PICTURE);
      const logos = pictures.filter(({ path: file }) => /logo|wordmark|brand|icon|mark/i.test(file));
      const screens = project.files.filter(({ path: file }) => SCREEN.test(file) && FOLDERS_FOR_CODE.test(file) && !/\.(test|spec|stories)\./.test(file)).sort((a, b) => Number(/page|screen|route/i.test(b.path)) - Number(/page|screen|route/i.test(a.path)) || byDepth(a, b));
      return [
        `# ${project.name}`,
        [...project.about, project.partial && "This project is very large, so part of its file list is missing."].filter(Boolean).join("\n"),
        ...texts.filter(Boolean),
        `## Logo candidates\n${list(logos, 20)}`,
        `## Other pictures\n${list(pictures.filter((file) => !logos.includes(file)), 20)}`,
        `## Font files\n${list(pick(FONT), 16)}`,
        `## Texts and translations\n${list(pick(WORDS), 10)}`,
        `## Screens and components\n${list(screens, 90)}`,
      ].join("\n\n");
    },

    async find(value, text) {
      const { files } = await open(value);
      const parts = text.toLowerCase().split(/\s+/).filter(Boolean);
      return list(files.filter(({ path: file }) => parts.every((part) => file.toLowerCase().includes(part))).sort(byDepth), 80);
    },

    async read(value, paths) {
      const project = await open(value);
      const share = Math.floor(48_000 / paths.length);
      const texts = await Promise.all(
        paths.map(async (wanted) => {
          const { file, there } = entry(project, wanted);
          if (PRIVATE.test(file)) return `### ${file}\nHidden files and files that can hold keys are never read.`;
          if (!there) return `### ${file}\nNot in this project. Use find to look for it.`;
          if (BINARY.test(file)) return `### ${file}\nNot a text file. Pictures and fonts are copied with add_files.`;
          if (project.size(file) > 1_000_000) return `### ${file}\nToo large to read.`;
          return `### ${file}\n${clip((await project.download(file)).toString("utf8"), share)}`;
        }),
      );
      return texts.join("\n\n");
    },

    /** Raw files of a project, for the Files folder. */
    async fetch(value, paths) {
      const project = await open(value);
      return Promise.all(
        paths.map(async (wanted) => {
          const { file, there } = entry(project, wanted);
          if (!there) throw new StudioError(`There is no file ${file} in ${project.name}.`);
          if (project.size(file) > MAX_FILE) throw new StudioError(`${file} is larger than ${MAX_FILE / 1e6} MB.`);
          return { name: path.posix.basename(file), bytes: await project.download(file) };
        }),
      );
    },

    /** Single files anywhere on this computer, such as a screenshot the person sent. */
    fetchLoose: (paths) =>
      paths.map((wanted) => {
        const real = localPath(wanted, home);
        const stat = fs.statSync(real);
        if (!stat.isFile()) throw new StudioError(`${wanted} is a folder. Name the files in it.`);
        if (stat.size > MAX_FILE) throw new StudioError(`${wanted} is larger than ${MAX_FILE / 1e6} MB.`);
        return { name: path.basename(real), bytes: fs.readFileSync(real) };
      }),
  };
}
