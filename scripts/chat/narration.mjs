/**
 * Gives a plan its voice: a sound file for every scene that says something, the captions that go with
 * it, and scenes that are long enough for the words.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { makeRoom, VOICE_IN } from "../../src/components/storyboard/schema.mjs";
import { wav } from "../audio/synth.mjs";
import { decodeMono, hear } from "../lib/ffmpeg.mjs";
import { RATE } from "../voice/engine.mjs";
import { follow, level, phrases, speak } from "../voice/speech.mjs";

/** Loudness of the studio's own song, in LUFS. The volumes in Storyboard.tsx are set for it. */
const SONG_LUFS = -17.8;

const hash = (value) => crypto.createHash("sha256").update(typeof value === "string" || Buffer.isBuffer(value) ? value : JSON.stringify(value)).digest("hex").slice(0, 20);
const letters = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** The big words of a scene. Captions would only repeat them. */
const shown = (scene) => letters([scene.text, scene.headline, ...(scene.points ?? []).flatMap(({ title, detail }) => [title, detail])].filter(Boolean).join(" "));
const isShown = (scene) => scene.type !== "screen" && letters(scene.say).length * 0.6 < shown(scene).length && (shown(scene).includes(letters(scene.say)) || letters(scene.say).includes(shown(scene)));

/** @returns {(plan: object) => Promise<{ storyboard: object, narration: { lines: object[], musicGain: number }, notes: string[] }>} */
export function createNarrator({ folder, cacheDir }) {
  const dir = path.join(cacheDir, "voice");
  /** The same words in the same voice are made once, so a preview and its video say them the same way. */
  async function once(key, make) {
    const file = path.join(dir, `${key}.json`);
    if (!fs.existsSync(file)) {
      fs.mkdirSync(dir, { recursive: true });
      const { sounds, ...facts } = await make();
      const files = sounds.map((samples, i) => path.join(dir, `${key}-${i}.wav`));
      files.forEach((each, i) => fs.writeFileSync(each, wav([sounds[i]], RATE)));
      fs.writeFileSync(file, JSON.stringify({ ...facts, files }));
    }
    return JSON.parse(fs.readFileSync(file, "utf8"));
  }

  async function read(texts, { speaker, language, speed }) {
    const lines = [];
    for (const text of texts) {
      const { files, words, seconds } = await once(hash({ text, speaker, language, speed }), () => {
        const { samples, words } = speak(text, { speaker, language, speed });
        return { sounds: [samples], words, seconds: samples.length / RATE };
      });
      lines.push({ file: files[0], words, seconds });
    }
    return { lines, notes: [] };
  }

  /** Cuts one recording into the part of each scene. */
  async function cut(texts, { file, language }) {
    const source = folder.find(file);
    const { files, lines, matches } = await once(hash({ texts, language, recording: hash(fs.readFileSync(source.path)) }), async () => {
      const samples = level(await decodeMono(source.path, RATE));
      const found = follow(samples, texts, language);
      const parts = found.lines.map((words, i) => {
        const before = found.lines[i - 1]?.at(-1).endMs ?? 0;
        const after = found.lines[i + 1]?.[0].startMs ?? (samples.length / RATE) * 1000;
        const from = Math.max(words[0].startMs - 80, (before + words[0].startMs) / 2);
        const to = Math.min(words.at(-1).endMs + 160, (words.at(-1).endMs + after) / 2);
        return { from, to, words: words.map(({ word, startMs, endMs }) => ({ word, startMs: Math.round(startMs - from), endMs: Math.round(endMs - from) })) };
      });
      return {
        sounds: parts.map(({ from, to }) => samples.slice(Math.round((from / 1000) * RATE), Math.round((to / 1000) * RATE))),
        lines: parts.map(({ from, to, words }) => ({ words, seconds: (to - from) / 1000 })),
        matches: found.matches,
      };
    });
    return {
      lines: lines.map((line, i) => ({ ...line, file: files[i] })),
      notes: matches ? [] : [`${file} does not seem to say exactly what the scenes say, in that order, so the cuts and the captions may be wrong. Make the texts in say match the recording word by word, or ask for a new recording.`],
    };
  }

  return async function film(plan) {
    const speaking = plan.scenes.flatMap((scene, index) => (scene.say ? [{ scene, index }] : []));
    if (!speaking.length || !plan.voice) return { storyboard: plan, narration: { lines: [], musicGain: 1 }, notes: [] };
    const texts = speaking.map(({ scene }) => scene.say);
    const { lines, notes } = await (plan.voice.file ? cut : read)(texts, plan.voice);
    const seconds = [];
    speaking.forEach(({ index }, i) => (seconds[index] = lines[i].seconds));
    const own = !["studio", "none"].includes(plan.music) && folder.find(plan.music);
    return {
      storyboard: { ...plan, scenes: makeRoom(plan.scenes, seconds) },
      narration: {
        lines: lines.map(({ file, words, seconds: length }, i) => ({
          scene: speaking[i].index,
          file,
          at: VOICE_IN,
          seconds: length,
          phrases: phrases(words, plan.voice.language).map(({ text, startMs }) => ({ at: Math.round((VOICE_IN + startMs / 1000) * 100) / 100, text })),
          captioned: !isShown(speaking[i].scene),
        })),
        // Someone's own song can be much louder than the studio's, and would cover the voice.
        musicGain: own ? Math.min(1, 10 ** ((SONG_LUFS - Number((await hear(own.path)).input_i)) / 20)) : 1,
      },
      notes,
    };
  };
}
