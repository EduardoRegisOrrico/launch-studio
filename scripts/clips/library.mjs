import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { SLUG, StudioError, findVideo, relative } from "../lib/studio.mjs";
import { download } from "./download.mjs";

/** Where a clip lives: public/projects/<project>/<slug>/generated/<name>.mp4, or own/ for one the person filmed */
export function clipPaths(video, name, folder = "generated") {
  if (!SLUG.test(name ?? "")) throw new StudioError(`The clip name takes lowercase letters, numbers and hyphens, got "${name}".`);
  const { project, slug, assets } = findVideo(video);
  const dir = path.join(assets, folder);
  return {
    dir,
    file: path.join(dir, `${name}.mp4`),
    meta: path.join(dir, `${name}.meta.json`),
    pending: path.join(dir, `${name}.pending.json`),
    source: `projects/${project}/${slug}/${folder}/${name}.mp4`,
  };
}

/** The clips that are in a video's folder: the person's own first, then the generated ones */
export function clipsOf(video) {
  const { project, slug, assets } = findVideo(video);
  return ["own", "generated"].flatMap((folder) => {
    const dir = path.join(assets, folder);
    const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith(".mp4") && !name.endsWith(".part.mp4")) : [];
    return names.map((name) => ({ name: path.parse(name).name, file: path.join(dir, name), src: `projects/${project}/${slug}/${folder}/${name}` }));
  });
}

export function assertFree(paths, force) {
  if (fs.existsSync(paths.file) && !force) throw new StudioError(`${relative(paths.file)} already exists. Pick another name, or use --force to replace it.`);
}

export function inspect(file) {
  let probe;
  try {
    probe = JSON.parse(
      execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate,color_transfer:format=duration", "-of", "json", file], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }),
    );
  } catch (error) {
    if (error.code === "ENOENT") throw new StudioError("ffprobe was not found. Install ffmpeg: https://ffmpeg.org/download.html");
    throw new StudioError("The file is not a video ffprobe can read.");
  }
  const video = probe.streams.find((stream) => stream.codec_type === "video");
  const seconds = Number(probe.format.duration);
  if (!video || !(seconds > 0)) throw new StudioError("The file has no video in it.");
  const rate = (fraction) => {
    const [num, den] = fraction.split("/").map(Number);
    return Number((num / den).toFixed(3));
  };
  return {
    facts: {
      width: video.width,
      height: video.height,
      fps: rate(video.r_frame_rate),
      durationSec: Number(seconds.toFixed(3)),
      codec: video.codec_name,
      audio: probe.streams.some((stream) => stream.codec_type === "audio"),
    },
    /** Phones film at a rate that wanders, and this is what it comes to */
    averageFps: rate(video.avg_frame_rate),
    transfer: video.color_transfer,
  };
}

/**
 * Brings a clip into the video's folder: downloads it once (provider links expire), checks that
 * it is a video, and writes down how it was made. Returns what to tell the person.
 * fromProvider is for the link a provider's API just returned. Any other link is checked first.
 */
export async function importClip({ from, video, name, origin, force = false, fromProvider = false }) {
  const paths = clipPaths(video, name);
  assertFree(paths, force);
  fs.mkdirSync(paths.dir, { recursive: true });
  const temp = `${paths.file}.part`;
  try {
    if (/^https?:\/\//i.test(from) && !fromProvider) {
      await download(from, temp);
    } else if (fromProvider) {
      const res = await fetch(from).catch((error) => {
        throw new StudioError(`Download failed: ${error.cause?.message ?? error.message}`);
      });
      if (!res.ok) throw new StudioError(`Download failed: HTTP ${res.status}. The link may have expired; get a new one from the provider.`);
      fs.writeFileSync(temp, Buffer.from(await res.arrayBuffer()));
    } else {
      if (!fs.existsSync(from)) throw new StudioError(`No file at ${from}.`);
      fs.copyFileSync(from, temp);
    }
    const { facts } = inspect(temp);
    fs.renameSync(temp, paths.file);
    fs.writeFileSync(paths.meta, `${JSON.stringify({ kind: "clip", ...origin, addedAt: new Date().toISOString().slice(0, 10), ...facts }, null, 2)}\n`);

    const lines = [
      `Saved ${relative(paths.file)}: ${facts.width}x${facts.height}, ${facts.fps} fps, ${facts.durationSec}s${facts.audio ? ", has sound" : ""}`,
      `Use:  <OffthreadVideo src={staticFile("${paths.source}")} muted />`,
    ];
    if (Math.min(facts.width, facts.height) < 1080) lines.push("Note: smaller than 1080p, so it looks soft at full frame. Use it small, blurred, or upscale it first.");
    if (facts.fps !== 30) lines.push(`Note: ${facts.fps} fps in a 30 fps video can stutter on camera moves. ${facts.fps < 30 ? `playbackRate={${Number((30 / facts.fps).toFixed(2))}} makes it even, or ask` : "Ask"} the model for 30 fps when it offers it.`);
    return lines.join("\n");
  } finally {
    fs.rmSync(temp, { force: true });
  }
}
