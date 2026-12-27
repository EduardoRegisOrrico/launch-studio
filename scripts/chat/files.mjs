/**
 * Where a person's videos live: one folder they can open like any other. "Files" holds the pictures,
 * fonts and music they add, and every video has a folder with its plan and its finished MP4s.
 */
import fs from "node:fs";
import path from "node:path";
import { StudioError } from "../lib/studio.mjs";

export const MAX_FILE = 30_000_000;

const starts = (bytes, text, at = 0) => bytes.subarray(at, at + text.length).toString("latin1") === text;

function jpegSize(bytes) {
  for (let at = 2; at + 9 < bytes.length; ) {
    if (bytes[at] !== 0xff) return {};
    const marker = bytes[at + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { height: bytes.readUInt16BE(at + 5), width: bytes.readUInt16BE(at + 7) };
    at += 2 + bytes.readUInt16BE(at + 2);
  }
  return {};
}

function webpSize(bytes) {
  if (starts(bytes, "VP8X", 12)) return { width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3) };
  if (starts(bytes, "VP8L", 12)) {
    const bits = bytes.readUInt32LE(21);
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
  }
  return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
}

function svgSize(text) {
  const tag = /<svg[^>]*>/i.exec(text)?.[0] ?? "";
  const box = /viewBox\s*=\s*["']\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(tag);
  return box ? { width: Math.round(box[1]) || undefined, height: Math.round(box[2]) || undefined } : {};
}

/** What the bytes are, whatever the file is called, or null when it is nothing the studio uses. */
export function identify(bytes) {
  if (bytes.length < 32) return null;
  if (starts(bytes, "\x89PNG")) return { kind: "image", type: "image/png", ext: "png", width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { kind: "image", type: "image/jpeg", ext: "jpg", ...jpegSize(bytes) };
  if (starts(bytes, "RIFF") && starts(bytes, "WEBP", 8)) return { kind: "image", type: "image/webp", ext: "webp", ...webpSize(bytes) };
  if (starts(bytes, "wOF2")) return { kind: "font", type: "font/woff2", ext: "woff2" };
  if (starts(bytes, "wOFF")) return { kind: "font", type: "font/woff", ext: "woff" };
  if (starts(bytes, "OTTO")) return { kind: "font", type: "font/otf", ext: "otf" };
  if (starts(bytes, "\0\x01\0\0") || starts(bytes, "true")) return { kind: "font", type: "font/ttf", ext: "ttf" };
  if (starts(bytes, "RIFF") && starts(bytes, "WAVE", 8)) return { kind: "audio", type: "audio/wav", ext: "wav" };
  if (starts(bytes, "ID3") || (bytes[0] === 0xff && (bytes[1] & 0xe6) === 0xe2)) return { kind: "audio", type: "audio/mpeg", ext: "mp3" };
  if (starts(bytes, "ftypM4A", 4)) return { kind: "audio", type: "audio/mp4", ext: "m4a" };
  const head = bytes.subarray(0, 2000).toString("utf8").replace(/^\uFEFF/, "").trimStart();
  // A comment ends at its first "-->" and nowhere else. With more than one way to read it, a file full of comments takes forever.
  if (/^(<\?xml[^>]*>\s*)?(<!--((?!-->)[\s\S])*-->\s*)*(<!doctype svg[^>]*>\s*)?<svg[\s>]/i.test(head)) return { kind: "image", type: "image/svg+xml", ext: "svg", ...svgSize(head) };
  return null;
}

const plain = (text, max = 60) => text.normalize("NFKD").replace(/[^\w-]+/g, "-").replace(/-+/g, "-").replace(/^-+|-+$/g, "").slice(0, max);
/** A title as a file name. It keeps its spaces and accents and loses what a file system refuses. */
const fileTitle = (title) => title.replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ").replace(/\s+/g, " ").replace(/^[ .]+|[ .]+$/g, "").slice(0, 80) || "Video";
const SHAPE = { "16:9": "wide", "9:16": "vertical" };
const VIDEO_ID = /^[a-z0-9][a-z0-9-]{0,60}$/;

export function openFolder(home) {
  const files = path.join(home, "Files");
  fs.mkdirSync(files, { recursive: true });

  const known = new Map();
  /** A file in the Files folder by its name, or undefined. */
  function find(name) {
    if (!name || name !== path.basename(name) || name.startsWith(".")) return undefined;
    const where = path.join(files, name);
    const stat = fs.lstatSync(where, { throwIfNoEntry: false });
    if (!stat?.isFile() || stat.size > MAX_FILE) return undefined;
    const version = `${stat.mtimeMs} ${stat.size}`;
    if (known.get(name)?.version !== version) known.set(name, { version, facts: identify(fs.readFileSync(where)) });
    const { facts } = known.get(name);
    return facts ? { name, path: where, addedAt: stat.mtimeMs, ...facts } : undefined;
  }

  const planFile = (id) => path.join(home, id, "plan.json");
  function read(id) {
    if (!VIDEO_ID.test(id) || !fs.existsSync(planFile(id))) throw new StudioError(`There is no video with the id "${id}". list_videos shows the ones there are.`);
    return JSON.parse(fs.readFileSync(planFile(id), "utf8"));
  }

  return {
    home,
    files,
    find,
    list: () => fs.readdirSync(files).map(find).filter(Boolean).sort((a, b) => b.addedAt - a.addedAt),

    /** Copies bytes into the Files folder and returns the file with the name it got there. */
    add({ name, bytes }) {
      if (bytes.length > MAX_FILE) throw new StudioError(`${name} is larger than ${MAX_FILE / 1e6} MB.`);
      const facts = identify(bytes);
      if (!facts) throw new StudioError(`${name} cannot be used in a video. Pictures have to be PNG, JPG, WebP or SVG, fonts WOFF2, WOFF, TTF or OTF, and music MP3, WAV or M4A.`);
      const stem = plain(path.parse(name).name) || facts.kind;
      // Two projects can both have a logo.png. The second one gets a number instead of replacing the first.
      let final = `${stem}.${facts.ext}`;
      for (let i = 2; fs.existsSync(path.join(files, final)) && !fs.readFileSync(path.join(files, final)).equals(bytes); i++) final = `${stem}-${i}.${facts.ext}`;
      fs.writeFileSync(path.join(files, final), bytes);
      return find(final);
    },

    read,
    save(id, plan) {
      let videoId = id;
      if (!videoId) {
        const stem = plain(plan.title, 40).toLowerCase().replaceAll("_", "-").replace(/^-+/, "") || "video";
        videoId = stem === "files" ? "video" : stem;
        for (let i = 2; fs.existsSync(path.join(home, videoId)); i++) videoId = `${stem}-${i}`;
      }
      fs.mkdirSync(path.join(home, videoId), { recursive: true });
      fs.writeFileSync(planFile(videoId), `${JSON.stringify(plan, null, 2)}\n`);
      return videoId;
    },
    videos: () =>
      fs.readdirSync(home)
        .filter((id) => VIDEO_ID.test(id) && fs.existsSync(planFile(id)))
        .map((id) => ({ id, title: read(id).title, changedAt: fs.statSync(planFile(id)).mtimeMs }))
        .sort((a, b) => b.changedAt - a.changedAt),

    picturesOf: (id) => path.join(home, id, "Pictures"),
    /** The pictures of the plan as it is now, so the person can look at them without the chat. */
    savePictures(id, pictures) {
      const dir = path.join(home, id, "Pictures");
      fs.mkdirSync(dir, { recursive: true });
      for (const name of fs.readdirSync(dir)) if (/^\d{2}\.jpg$/.test(name)) fs.rmSync(path.join(dir, name));
      pictures.forEach((picture, i) => fs.writeFileSync(path.join(dir, `${String(i + 1).padStart(2, "0")}.jpg`), picture));
    },

    /** Finished videos of one plan, newest first. */
    finished: (id) =>
      fs.readdirSync(path.join(home, id))
        .filter((name) => /\.mp4$/i.test(name) && !name.startsWith("."))
        .map((name) => ({ path: path.join(home, id, name), madeAt: fs.statSync(path.join(home, id, name)).mtimeMs }))
        .sort((a, b) => b.madeAt - a.madeAt),
    /** A free name for the next MP4. An earlier one is never replaced. */
    nextVideo(id, title, format) {
      const stem = path.join(home, id, `${fileTitle(title)} - ${SHAPE[format]}`);
      let file = `${stem}.mp4`;
      for (let i = 2; fs.existsSync(file); i++) file = `${stem} ${i}.mp4`;
      return file;
    },
  };
}

export const describeFile = ({ name, kind, width, height }) => `- ${name} (${{ image: "picture", font: "font", audio: "audio" }[kind]}${width && height ? `, ${width} x ${height}` : ""})`;
