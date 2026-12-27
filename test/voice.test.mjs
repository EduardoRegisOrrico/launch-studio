import assert from "node:assert/strict";
import fs from "node:fs";
import { after, before, test } from "node:test";
import { makeHome, makeVoice } from "./chat.helpers.mjs";
import { fakeService, makeStudio } from "./helpers.mjs";

let place, studio, elevenlabs, env, voice;
before(async () => {
  place = makeHome();
  studio = makeStudio();
  process.env.LAUNCH_STUDIO_VOICE = makeVoice(place);
  voice = await import("../scripts/voice/speech.mjs");
  elevenlabs = await fakeService({
    "GET /v1/voices": () => [200, { voices: [{ voice_id: "abc123", category: "premade", name: "Nora" }] }],
    "POST /v1/text-to-speech/abc123/with-timestamps": ({ body }) => [200, { audio_base64: Buffer.from("sound").toString("base64"), alignment: { characters: [...body.text], character_start_times_seconds: [...body.text].map((_, i) => i / 10), character_end_times_seconds: [...body.text].map((_, i) => (i + 1) / 10) } }],
  });
  env = { LAUNCH_STUDIO_VOICE: process.env.LAUNCH_STUDIO_VOICE, ELEVENLABS_API_BASE: elevenlabs.url };
});
after(() => {
  elevenlabs.close();
  studio.remove();
  place.remove();
});

const captions = (file) => JSON.parse(studio.read(file.replace(/\.\w+$/, ".captions.json")));
const TEXT = "Share it once, and everyone is in. Nobody buys the same thing twice.";

test("every word has its moment, and a pause belongs to none", () => {
  const { samples, words } = voice.speak(TEXT, { speaker: "F4", language: "en" });
  assert.equal(words.map(({ word }) => word).join(" "), TEXT);
  words.forEach(({ startMs, endMs }, i) => assert.ok(startMs < endMs && startMs >= (words[i - 1]?.endMs ?? 0) - 1, JSON.stringify(words[i])));
  // The stand-in says a letter in 60 ms, a space in 20 and a comma in 250, after 30 ms of quiet at the start.
  const { startMs } = words.find(({ word }) => word === "and");
  assert.ok(Math.abs(startMs - (30 + "shareitonce".length * 60 + 2 * 20 + 250 + 20)) < 40, `"and" at ${startMs} ms`);
  assert.ok(Math.abs(words.at(-1).endMs - (samples.length / 44_100) * 1000) < 120);
});

test("captions end with the sentence and break after a comma", () => {
  const { words } = voice.speak("You take the milk, and nobody else in the house buys it. Done. One list.", { speaker: "F4", language: "en" });
  assert.deepEqual(voice.phrases(words, "en").map(({ text }) => text), ["You take the milk,", "and nobody else in the house buys it.", "Done. One list."]);
});

test("the words of a recording are found, slower and with other pauses", () => {
  const { samples, words } = voice.speak(TEXT, { speaker: "F4", language: "en", speed: 0.8 });
  const late = Float32Array.from([...new Float32Array(44_100), ...samples.map((x) => x / 4)]);
  const { lines, matches } = voice.follow(late, ["Share it once, and everyone is in.", "Nobody buys the same thing twice."], "en");
  assert.ok(matches);
  assert.deepEqual(lines.map((line) => line.length), [7, 6]);
  lines.flat().forEach(({ word, startMs }, i) => assert.ok(Math.abs(startMs - 1000 - words[i].startMs) < 100, `${word}: ${startMs - 1000} ms, and it was at ${words[i].startMs} ms`));
});

test("a word after a short pause is not placed before it, also when a recording pauses longer there", () => {
  const text = "Share it once with everyone; I am in and so is the cat.";
  const { samples, words } = voice.speak(text, { speaker: "F4", language: "en" });
  const pause = Math.round(((30 + "shareitoncewitheveryone".length * 60 + 4 * 20) / 1000) * 44_100);
  const near = (heard, expected) => assert.ok(Math.abs(heard.find(({ word }) => word === "I").startMs - expected) < 40, `${heard.find(({ word }) => word === "I").startMs} ms, not ${expected} ms`);
  near(words, (pause / 44_100) * 1000 + 80);
  const longer = Float32Array.from([...samples.slice(0, pause), ...new Float32Array(22_050), ...samples.slice(pause)]);
  near(voice.follow(longer, [text], "en").lines[0], (pause / 44_100) * 1000 + 580);
});

test("narration is free and works without an account", async () => {
  const listed = await studio.run(["voices"], { env });
  assert.match(listed.output, /F4 {2}woman, crisp and confident/);
  assert.match(listed.output, /accounts add elevenlabs/, "the better voices are suggested");

  const ask = ["voice", "--out", "public/projects/a/vo.mp3", "--text", TEXT];
  const made = await studio.run(ask, { env });
  assert.equal(made.code, 0, made.output);
  assert.match(made.output, /Voice made with AI/);
  assert.ok(fs.statSync(studio.at("public/projects/a/vo.mp3")).size > 5000);
  assert.equal(captions("public/projects/a/vo.mp3").words.length, 13);
  assert.match((await studio.run(ask, { env })).output, /Already made/);
  assert.doesNotMatch((await studio.run([...ask, "--voice", "M1"], { env })).output, /Already made/);

  const found = await studio.run(["voice", "--from", "public/projects/a/vo.mp3", "--out", "public/projects/a/found.wav", "--text", TEXT], { env });
  assert.equal(found.code, 0, found.output);
  assert.doesNotMatch(found.output, /does not seem to say|Voice made with AI/);
  const [ours, theirs] = ["found.wav", "vo.mp3"].map((file) => captions(`public/projects/a/${file}`).words);
  ours.forEach(({ word, startMs }, i) => assert.ok(Math.abs(startMs - theirs[i].startMs) < 100, word));

  for (const [flags, expected] of [[["--lang", "xx"], /does not speak "xx"/], [["--speed", "9"], /0\.8 to 1\.3/], [["--from", "nothing.mp3"], /no file at/]]) {
    const wrong = await studio.run([...ask, ...flags], { env });
    assert.equal(wrong.code, 1);
    assert.match(wrong.output, expected);
  }
});

test("a voice of the person's ElevenLabs account is used when it is asked for", async () => {
  const mine = { ...env, ELEVENLABS_API_KEY: "sk_test" };
  assert.match((await studio.run(["voices"], { env: mine })).output, /F4[\s\S]*abc123 .*Nora/);
  const made = await studio.run(["voice", "--out", "out/nora.mp3", "--text", "One list.", "--voice", "abc123"], { env: mine });
  assert.equal(made.code, 0, made.output);
  assert.equal(studio.read("out/nora.mp3"), "sound");
  assert.deepEqual(captions("out/nora.mp3").words.map(({ word }) => word), ["One", "list."]);
  const before = elevenlabs.requests.length;
  assert.equal((await studio.run(["voice", "--out", "out/free.wav", "--text", "One list."], { env: mine })).code, 0);
  assert.equal(elevenlabs.requests.length, before, "without --voice nothing is spent");
});
