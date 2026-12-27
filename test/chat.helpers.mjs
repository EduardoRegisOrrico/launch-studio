import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT, StudioError } from "../scripts/lib/studio.mjs";

export const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGNkSPzPwMDAxMDAwMDAAAANIgEDVBkF5gAAAABJRU5ErkJggg==", "base64");

/** A person's own folder that is thrown away, with an invented project in it. */
export function makeHome() {
  const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "launch-chat-test-")));
  const write = (file, body) => {
    fs.mkdirSync(path.dirname(path.join(home, file)), { recursive: true });
    fs.writeFileSync(path.join(home, file), body);
  };
  for (const [file, body] of Object.entries({
    "README.md": "# Basket\nShared shopping lists.",
    "package.json": '{"name":"basket"}',
    "app/globals.css": ":root { --primary: #17724a; }",
    "app/lists/page.tsx": "export default function Lists() { return <h1>Weekend</h1>; }",
    "public/logo.png": PNG,
    ".env": "SECRET=never-show-this",
    "config/server.key": "never-show-this",
    "node_modules/x/index.js": "nothing",
  })) write(`code/basket/${file}`, body);
  return { home, write, at: (...parts) => path.join(home, ...parts), remove: () => fs.rmSync(home, { recursive: true, force: true, maxRetries: 10 }) };
}

/** Uses the tools in this process. An error the chat would read comes back as an answer. */
export const chatWith = (tools) => ({
  async use(name, input = {}) {
    try {
      const blocks = await tools.use(name, input);
      return { text: blocks.filter(({ type }) => type === "text").map(({ text }) => text).join("\n"), images: blocks.filter(({ type }) => type === "image") };
    } catch (error) {
      if (!(error instanceof StudioError)) throw error;
      return { isError: true, text: error.message, images: [] };
    }
  },
});

/** Runs the command the way a chat does: once for every step. */
export const chatCommand = (place, shared) => (args, { input, env = {} } = {}) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(ROOT, "scripts/chat/chat.mjs"), ...args], {
      cwd: place.home,
      env: { ...process.env, LAUNCH_STUDIO_CACHE: place.at("cache"), LAUNCH_STUDIO_FOLDER: place.at("made"), ...shared, ...env },
    });
    let output = "";
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => (output += chunk));
    child.stdin.end(input);
    child.on("close", (code) => resolve({ code, output, pictures: [...output.matchAll(/^Picture: (.+)$/gm)].map(([, file]) => file.trim()) }));
  });

/**
 * A stand-in for the free voice, so tests do not download it. Every letter is a sound of its own that lasts
 * 60 ms, and it is silent at spaces and punctuation, so a test knows when each word is said. A semicolon
 * is a very short pause, as the real voice sometimes makes after a comma.
 */
export function makeVoice(place) {
  fs.mkdirSync(place.at("voice/model"), { recursive: true });
  place.write(
    "voice/node_modules/sherpa-onnx-node/index.js",
    `const RATE = 44100;
exports.OfflineTts = class {
  generate({ text, generationConfig: { speed } }) {
    const parts = [...text.toLowerCase()].map((letter) => {
      const spoken = /[\\p{L}\\p{N}]/u.test(letter);
      const part = new Float32Array(Math.round((RATE * (spoken ? 0.06 : /[,.!?]/.test(letter) ? 0.25 : letter === ";" ? 0.06 : 0.02)) / speed));
      const code = letter.codePointAt(0);
      if (spoken) for (let i = 0; i < part.length; i++) for (const hz of [220, 300 + ((code * 131) % 700), 1100 + ((code * 277) % 1900)]) part[i] += 0.12 * Math.sin((2 * Math.PI * hz * i) / RATE);
      return part;
    });
    const samples = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
    parts.reduce((at, part) => (samples.set(part, at), at + part.length), 0);
    return { samples, sampleRate: RATE };
  }
};
`,
  );
  return place.at("voice");
}
