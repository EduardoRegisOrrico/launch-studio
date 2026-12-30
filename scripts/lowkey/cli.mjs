#!/usr/bin/env node
/**
 * Launch films to study before a storyboard, from the Lowkey catalog in references/lowkey/.
 *
 * Usage: pnpm ref:lowkey search "<words>" [--tag <tag>] [--limit 8]
 *        pnpm ref:lowkey show <company/film>
 *        pnpm ref:lowkey refs <company/film> <company/film> ... --video <project>/<slug>
 *        pnpm ref:lowkey refs "<words>" [--tag <tag>] [--limit 4] [--video <project>/<slug> | --out <file.md>] [--force]
 *        pnpm ref:lowkey tags | hooks [--limit 12]
 *   These use the internet:
 *        pnpm ref:lowkey stills <company/film>    A picture of each chapter, to look at
 *        pnpm ref:lowkey guides [name]
 *        pnpm ref:lowkey sync                     Gets the catalog again
 */
import fs from "node:fs";
import path from "node:path";
import { StudioError, parseArgs, relative, runMain } from "../lib/studio.mjs";
import { CATALOG, FOLDER, SITE, describe, findFilm, keyOf, listing, readCatalog, referencesFile, referencesPage, saveReferences, searchFilms } from "./catalog.mjs";
import {
  lowkeyUrl,
  muxStillUrl,
  parseDemoTiming,
  parseExampleTags,
  parseGuide,
  parseHomepageCards,
  parseHooks,
  parseSitemap,
  parseTaggedVideos,
  parseVideoPage,
} from "./parse.mjs";

const { positional, flags } = parseArgs(process.argv.slice(2));
const [command, ...rest] = positional;
const words = rest.join(" ");

function limit(fallback) {
  const value = Number(flags.limit ?? fallback);
  if (!Number.isInteger(value) || value < 1) throw new StudioError("--limit must be a whole number, 1 or more.");
  return value;
}

function textFlag(name) {
  if (flags[name] === undefined || typeof flags[name] === "string") return flags[name];
  throw new StudioError(`--${name} needs one value.`);
}

// ---------------------------------------------------------------- Internet

async function get(url) {
  for (let attempt = 1; ; attempt++) {
    const answer = await fetch(url, { headers: { "user-agent": "launch-studio" }, signal: AbortSignal.timeout(30_000) }).catch((error) => ({ ok: false, status: error.message }));
    if (answer.ok) return answer;
    if (attempt === 3) throw new StudioError(`Could not get ${url}: ${answer.status}`);
    await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
  }
}
const getText = async (url) => (await get(url)).text();

/** A few at a time, to go easy on the site. */
async function eachOf(items, work) {
  const left = [...items];
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (left.length) await work(left.shift());
  }));
}

/** Adds what is new, and keeps a value when the new one is empty. */
function combine(film, more) {
  const next = { ...film };
  for (const [key, value] of Object.entries(more)) {
    if (value == null || value === "" || (Array.isArray(value) && !value.length)) continue;
    next[key] = key === "tags" ? [...new Set([...(next.tags ?? []), ...value])] : value;
  }
  return next;
}

async function sync() {
  const before = fs.existsSync(CATALOG) ? readCatalog().videos : [];
  console.error("Reading the lists of films…");
  const [sitemapXml, home, examples, hooks] = await Promise.all(["/sitemap.xml", "/", "/examples", "/hooks"].map((page) => getText(SITE + page)));
  const sitemap = parseSitemap(sitemapXml);
  const films = new Map();
  const add = (film) => films.set(film.path, combine(films.get(film.path) ?? { tags: [] }, film));
  [...sitemap.videos, ...parseHomepageCards(home), ...parseDemoTiming(examples), ...parseHooks(hooks)].forEach(add);

  const listed = parseExampleTags(examples);
  const tags = listed.length ? listed : parseExampleTags(home);
  await eachOf(tags, async (tag) => {
    for (const { tag: _, ...film } of parseTaggedVideos(await getText(`${SITE}/examples/${tag}`), tag)) add({ ...film, tags: [tag] });
  });

  console.error(`Reading the pages of ${films.size} films…`);
  await eachOf([...films.values()], async (film) => {
    try {
      films.set(film.path, combine(film, parseVideoPage(await getText(lowkeyUrl(film.companySlug, film.slug)), film)));
    } catch (error) {
      const old = before.find((each) => each.path === film.path);
      console.error(`  ${film.path}: ${error.message}${old ? " Kept what was there." : ""}`);
      films.set(film.path, old ?? film);
    }
  });

  const videos = [...films.values()].filter((film) => film.title && film.url).sort((a, b) => (b.views || 0) - (a.views || 0) || a.title.localeCompare(b.title));
  // If the site changes its pages, they still load but almost nothing is found in them.
  const complete = (list) => list.filter((film) => film.breakdown && film.chapters?.length).length;
  if (!tags.length || !complete(videos) || complete(videos) < complete(before) * 0.8) {
    throw new StudioError(`Only ${complete(videos)} films came back complete, and the catalog has ${complete(before)}. Lowkey may have changed its pages. The catalog was left as it was.`);
  }
  const catalog = { source: SITE, syncedAt: new Date().toISOString(), videoCount: videos.length, tags, guides: sitemap.pages.filter((page) => page.includes("/guides/")), videos };
  fs.writeFileSync(CATALOG, `${JSON.stringify(catalog, null, 2)}\n`);
  console.log(`Saved ${videos.length} films in ${relative(CATALOG)}`);
}

async function stills(film) {
  if (!film.playbackId) throw new StudioError(`Lowkey has no pictures of ${keyOf(film)}.`);
  const dir = path.join(FOLDER, ".cache", "stills", `${film.companySlug}-${film.slug}`);
  fs.mkdirSync(dir, { recursive: true });
  const times = [...new Set([0, 3, 5, film.demoAtSec ?? 0, ...(film.chapters ?? []).map(({ startSec }) => startSec)])].sort((a, b) => a - b);
  for (const time of times) {
    const file = path.join(dir, `t${String(time).padStart(3, "0")}.webp`);
    if (!fs.existsSync(file)) fs.writeFileSync(file, Buffer.from(await (await get(muxStillUrl(film.playbackId, time))).arrayBuffer()));
    console.log(relative(file));
  }
  console.log("Open them to see the opening, the first product shot and each chapter. They are only for studying: never put them in a video.");
}

// ---------------------------------------------------------------- Commands

const COMMANDS = {
  search: () => console.log(listing(searchFilms(readCatalog(), words, { tag: textFlag("tag"), limit: limit(8) }))),
  show: () => console.log(describe(findFilm(readCatalog(), words))),
  refs() {
    const catalog = readCatalog();
    // Films that were picked by name keep their order. Anything else is a search.
    const named = rest.length > 0 && rest.every((word) => /^\S+\/\S+$/.test(word));
    const films = named ? rest.map((name) => findFilm(catalog, name)) : searchFilms(catalog, words, { tag: textFlag("tag"), limit: limit(4) });
    if (!films.length) throw new StudioError(listing(films));
    const page = referencesPage(catalog, films);
    const [video, out] = [textFlag("video"), textFlag("out")];
    if (!video && !out) return console.log(page);
    const file = video ? referencesFile(video) : path.resolve(out);
    saveReferences(file, page, { force: Boolean(flags.force) });
    console.log(`Saved ${films.map(keyOf).join(", ")} in ${relative(file)}\nNow fill in "Worth borrowing" and "Leave out" for each film.`);
  },
  tags() {
    const { tags, videos } = readCatalog();
    for (const tag of tags) console.log(`${tag} (${videos.filter((film) => film.tags?.includes(tag)).length})`);
  },
  hooks: () => console.log(listing(readCatalog().videos.filter((film) => film.hookVisual).slice(0, limit(12)))),
  stills: () => stills(findFilm(readCatalog(), words)),
  async guides() {
    const { guides } = readCatalog();
    if (!words) return console.log(guides.join("\n"));
    const url = guides.find((each) => each.endsWith(`/${words}`) || each === words);
    if (!url) throw new StudioError(`No guide called "${words}". Guides:\n${guides.join("\n")}`);
    const { title, sections } = parseGuide(await getText(url), url);
    console.log([`# ${title}`, ...sections.map(({ heading, body }) => `## ${heading}\n\n${body}`)].join("\n\n"));
  },
  sync,
};

runMain(async () => {
  if (!Object.hasOwn(COMMANDS, command ?? "")) {
    const usage = fs.readFileSync(new URL(import.meta.url), "utf8").match(/Usage:[\s\S]*?(?=\n \*\/)/)[0].replace(/^ \* ?/gm, "");
    if (command && command !== "help") throw new StudioError(usage);
    return console.log(usage);
  }
  await COMMANDS[command]();
});
