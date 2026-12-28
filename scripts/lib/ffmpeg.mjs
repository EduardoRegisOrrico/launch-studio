import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** The ffmpeg that comes with Remotion, so nothing else has to be on the computer. It runs in its own folder, so paths have to be whole. */
export async function ffmpeg(args) {
  const { RenderInternals } = await import("@remotion/renderer");
  return RenderInternals.callFf({ bin: "ffmpeg", args: ["-hide_banner", "-nostats", "-y", ...args], indent: false, logLevel: "error", binariesDirectory: null, cancelSignal: undefined });
}

/** What ffmpeg's loudnorm hears in a file. `input_i` is its loudness in LUFS. */
export async function hear(file, target = "") {
  const { stderr } = await ffmpeg(["-i", path.resolve(file), "-vn", "-af", `loudnorm=${target}print_format=json`, "-f", "null", "-"]);
  return JSON.parse(stderr.slice(stderr.lastIndexOf("{"), stderr.lastIndexOf("}") + 1));
}

/**
 * Any sound file as one channel of samples from -1 to 1. With `from` and `length`, in seconds, a part of it. `picture`
 * keeps the silence before a sound that starts later than the picture of its file.
 */
export async function decodeMono(file, rate, { from = 0, length, picture = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "launch-studio-sound-"));
  try {
    await ffmpeg([...(from ? ["-ss", String(from)] : []), ...(length ? ["-t", String(length)] : []), "-i", path.resolve(file), "-vn", ...(picture ? ["-af", "aresample=async=1:first_pts=0"] : []), "-ac", "1", "-ar", String(rate), "-c:a", "pcm_s16le", path.join(dir, "mono.wav")]);
    const bytes = fs.readFileSync(path.join(dir, "mono.wav"));
    const start = bytes.indexOf("data", 12, "latin1") + 8;
    return Float32Array.from({ length: Math.floor((bytes.length - start) / 2) }, (_, i) => bytes.readInt16LE(start + 2 * i) / 32768);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
