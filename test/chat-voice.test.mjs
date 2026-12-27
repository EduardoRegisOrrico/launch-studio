import assert from "node:assert/strict";
import { test } from "node:test";
import { isInstalled } from "../scripts/voice/engine.mjs";
import { follow, speak } from "../scripts/voice/speech.mjs";

// The real voice, where it was already downloaded. LAUNCH_STUDIO_TEST_VOICE downloads it, as the checks on GitHub do.
const skip = !isInstalled() && !process.env.LAUNCH_STUDIO_TEST_VOICE && "the free voice is not on this computer";

test("the free voice says the text, and another voice finds every word in it", { skip, timeout: 300_000 }, () => {
  for (const [language, text] of [
    ["en", "Share it once, and everyone at home is in. Nobody buys the same thing twice."],
    ["pt", "Divida uma vez, e todo mundo em casa participa. Ninguém compra a mesma coisa duas vezes."],
  ]) {
    const { samples, words } = speak(text, { speaker: "M1", language });
    const perWord = samples.length / 44_100 / words.length;
    assert.ok(perWord > 0.2 && perWord < 0.6, `${perWord.toFixed(2)} s for a word`);
    const found = follow(samples, [text], language);
    assert.ok(found.matches, language);
    found.lines[0].forEach(({ word, startMs }, i) => assert.ok(Math.abs(startMs - words[i].startMs) < 350, `${word}: ${startMs} ms and ${words[i].startMs} ms`));
    assert.ok(!follow(samples, [text.split(" ").reverse().join(" ")], language).matches, "other words are noticed");
  }
});
