/**
 * The Lowkey catalog in references/lowkey/catalog.json: finding films in it, and writing them down
 * for a video. Nothing here uses the network. `sync` and `stills` in cli.mjs do.
 */
import fs from "node:fs";
import path from "node:path";
import { ROOT, StudioError, findVideo, relative } from "../lib/studio.mjs";
import { formatCompact, secondsToClock } from "./parse.mjs";

export const SITE = "https://lowkey.so";
export const FOLDER = path.join(ROOT, "references", "lowkey");
export const CATALOG = path.join(FOLDER, "catalog.json");

/** The empty row of a new REFERENCES.md. While it is there, nobody has written in the file yet. */
export const EMPTY_ROW = "| | | | | | |";
export const TABLE_HEAD = `| Film | Link | Hook | First product shot | Worth borrowing | Leave out |
|---|---|---|---|---|---|`;

export function readCatalog() {
  if (!fs.existsSync(CATALOG)) throw new StudioError(`There is no catalog at ${relative(CATALOG)}. Get it back with git, or run: pnpm ref:lowkey sync`);
  return JSON.parse(fs.readFileSync(CATALOG, "utf8"));
}

export const keyOf = (film) => `${film.companySlug}/${film.slug}`;

// ---------------------------------------------------------------- Search

/** Words that are in almost every request or every film, and say nothing about which one fits. */
const COMMON = new Set("a an and app are as at be by can film for from how in into is it its launch make new of on or our product that the their this to video we with you your".split(" "));

const wordsOf = (...texts) => texts.flat().join(" ").toLowerCase().split(/[^\p{L}\p{N}+]+/u).filter((word) => word.length > 1);

/** 1 for the same word, less for another form of it (agent, agents), 0 for a different word. */
function likeness(term, words) {
  if (words.has(term)) return 1;
  if (term.length < 4) return 0;
  for (const word of words) {
    if (word.length >= 4 && Math.abs(word.length - term.length) <= 3 && (word.startsWith(term) || term.startsWith(word))) return 0.6;
  }
  return 0;
}

/** The films that fit the words best. A rare word counts more than a common one, and a title or tag more than a description. */
export function searchFilms(catalog, query = "", { tag, limit = 8 } = {}) {
  if (tag && !catalog.tags.includes(tag)) throw new StudioError(`No tag called "${tag}". Tags: ${catalog.tags.join(", ")}`);
  const films = catalog.videos.filter((film) => !tag || film.tags?.includes(tag));
  const terms = [...new Set(wordsOf(query))].filter((word) => !COMMON.has(word));
  if (!terms.length) {
    if (!tag) throw new StudioError("Say what the video is about, in English. Example: pnpm ref:lowkey search \"developer tool code review\"");
    return films.slice(0, limit);
  }

  const scores = films.map(() => 0);
  const indexed = films.map((film) => ({
    main: new Set(wordsOf(film.title, film.company, film.tags ?? [])),
    rest: new Set(wordsOf([film.description, film.breakdown, film.hookKind, film.hookQuote, film.hookVisual, film.demoChapter, ...(film.chapters ?? []).map(({ name }) => name)].filter(Boolean))),
  }));
  for (const term of terms) {
    const found = indexed.map(({ main, rest }) => Math.max(2 * likeness(term, main), likeness(term, rest)));
    const rarity = Math.log(1 + films.length / Math.max(1, found.filter(Boolean).length));
    found.forEach((value, i) => (scores[i] += value * rarity));
  }
  return films
    .map((film, i) => ({ film, score: scores[i] }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || (b.film.views ?? 0) - (a.film.views ?? 0))
    .slice(0, limit)
    .map(({ film }) => film);
}

/** One film, by "company/film", its page on Lowkey, or part of its name. */
export function findFilm(catalog, asked) {
  const wanted = String(asked ?? "").trim().replace(/^https?:\/\/(www\.)?lowkey\.so\//, "").replace(/[?#].*$/, "").replace(/^\/|\/$/g, "").toLowerCase();
  const film = wanted && (catalog.videos.find((each) => keyOf(each) === wanted) ?? catalog.videos.find((each) => `${keyOf(each)} ${each.company} ${each.title}`.toLowerCase().includes(wanted)));
  if (!film) throw new StudioError(`No film called "${asked}" in the catalog. Look for one with: pnpm ref:lowkey search "<words>"`);
  return film;
}

// ---------------------------------------------------------------- Text

const demoOf = (film) => (film.demoAtSec == null ? null : `${secondsToClock(film.demoAtSec)}${film.demoChapter ? ` (${film.demoChapter})` : ""}`);

export function listing(films) {
  if (!films.length) return "No film matches. Try English words for the kind of product, the announcement or the look, or a tag from: pnpm ref:lowkey tags";
  return films
    .map((film) =>
      [
        `${keyOf(film)}  ${film.company}: ${film.title}, ${secondsToClock(film.durationSec)}, demo at ${film.demoAtSec == null ? "unknown" : secondsToClock(film.demoAtSec)}, ${formatCompact(film.views)} views`,
        `  Hook: ${[film.hookKind, film.hookVisual].filter(Boolean).join(". ") || "unknown"}`,
        `  Tags: ${(film.tags ?? []).join(", ")}`,
        `  ${film.url}`,
      ].join("\n"),
    )
    .join("\n");
}

export function describe(film) {
  const facts = [
    ["Page", film.url],
    ["Original post", film.sourceUrl],
    ["Length", film.durationSec && secondsToClock(film.durationSec)],
    ["First demo", demoOf(film)],
    ["Product first visible", film.productAtLabel],
    ["Opening", film.hookKind],
    ["Hook line", film.hookQuote],
    ["Hook picture", film.hookVisual],
    ["Tags", film.tags?.join(", ")],
  ].filter(([, value]) => value);
  return [
    `## ${film.company}: ${film.title}`,
    facts.map(([name, value]) => `- ${name}: ${value}`).join("\n"),
    film.breakdown,
    film.chapters?.length && `Chapters:\n\n${film.chapters.map(({ startSec, name }) => `- ${secondsToClock(startSec)} ${name}`).join("\n")}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

const cell = (value) => String(value ?? "unknown").replace(/\s+/g, " ").replaceAll("|", "\\|");

export function referencesPage(catalog, films) {
  const rows = films.map((film) => `| ${cell(`${film.company}: ${film.title}`)} | ${film.url} | ${cell([film.hookKind, film.hookVisual].filter(Boolean).join(". "))} | ${cell(film.productAtLabel ?? demoOf(film))} | | |`);
  return `# References

${TABLE_HEAD}
${rows.join("\n")}

Fill in the last two columns for this video: what to borrow from each film, and what to leave out.
Borrow structure, pacing and camera language, and rebuild them with this product's real
interface. Never put someone else's footage, logo or distinctive shots in the video.

The notes below are from [Lowkey](${SITE}), as of ${catalog.syncedAt.slice(0, 10)}.

${films.map(describe).join("\n\n")}
`;
}

/** Where a video keeps its references. */
export function referencesFile(video) {
  const { project, slug } = findVideo(video);
  return path.join(ROOT, "src/projects", project, slug, "REFERENCES.md");
}

/** Saves the page, but never over notes that somebody already wrote. */
export function saveReferences(file, page, { force = false } = {}) {
  if (!force && fs.existsSync(file) && !fs.readFileSync(file, "utf8").includes(EMPTY_ROW)) {
    throw new StudioError(`${relative(file)} already has references. Edit it, or replace all of it with --force.`);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, page);
}
