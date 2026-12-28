import assert from "node:assert/strict";
import { test } from "node:test";
import { joinWords, parts } from "../scripts/voice/words.mjs";
import { speechCuts, speechDucking, talk } from "../src/kit/speech.ts";

const said = (...list) => list.map(([word, from, to]) => ({ word, startMs: from * 1000, endMs: to * 1000 }));

test("pieces of words become words, and a comma takes no time", () => {
  const heard = { tokens: [" We", " t", "yp", "ed", ",", " then", " 3", ".", "5", "."], timestamps: [0, 0.4, 0.5, 0.6, 0.9, 1.5, 2, 2.1, 2.2, 2.4], durations: [0.2, 0.1, 0.1, 0.2, 0.4, 0.3, 0.1, 0.1, 0.2, 0.1] };
  assert.deepEqual(joinWords(heard, 10), said(["We", 10, 10.2], ["typed,", 10.4, 10.8], ["then", 11.5, 11.8], ["3.5.", 12, 12.4]));
});

test("a long recording is cut where nobody speaks", () => {
  const rate = 16_000;
  const samples = new Float32Array(90 * rate).fill(0.2);
  samples.fill(0, 31 * rate, 32 * rate);
  samples.fill(0, 60 * rate, 61 * rate);
  const found = parts(samples).map((part) => part.map((at) => at / rate));
  assert.equal(found.length, 3);
  assert.ok(found[0][1] > 31 && found[0][1] < 32 && found[1][1] > 60 && found[1][1] < 61, JSON.stringify(found));
  assert.deepEqual([found[0][0], found[2][1]], [0, 90]);
  assert.deepEqual(parts(new Float32Array(rate)), [[0, rate]]);
});

test("silences and an um are cut out, and no word is", () => {
  const words = said(["So", 1, 1.2], ["this", 1.3, 1.5], ["um,", 1.6, 2], ["works.", 2.05, 2.5], ["Really.", 4, 4.5]);
  assert.deepEqual(speechCuts(words, { drop: ["um"] }), [
    { in: 0.88, out: 1.6 },
    { in: 2, out: 2.68 },
    { in: 3.88, out: 4.68 },
  ]);
  assert.deepEqual(speechCuts(words, { pause: 5 }), [{ in: 0.88, out: 4.68 }]);
  assert.deepEqual(speechCuts([]), []);
});

test("music steps back while somebody speaks, and not between two words", () => {
  assert.deepEqual(speechDucking(said(["One", 0, 0.5], ["two.", 0.8, 1], ["Three.", 3, 3.5]), 30, 60), [{ from: 60, to: 90 }, { from: 150, to: 165 }]);
});

test("somebody talking becomes takes without a gap, and the words move with them", () => {
  const words = said(["So", 1, 1.2], ["this", 1.3, 1.5], ["um,", 1.6, 2], ["works.", 2.05, 2.5], ["Really.", 4, 4.5]);
  const { takes, words: moved, to } = talk("me.mp4", words, { from: 3, drop: ["um"] });
  assert.deepEqual(takes.map((take) => [take.in, take.zoom, take.volume]), [[0.88, 1, 1], [2, 1.1, 1], [3.88, 1, 1]]);
  assert.equal(takes[0].from, 3);
  takes.forEach((take, i) => assert.equal(take.to, takes[i + 1]?.from ?? to));
  assert.deepEqual(moved, said(["So", 3.12, 3.32], ["this", 3.42, 3.62], ["works.", 3.77, 4.22], ["Really.", 4.52, 5.02]));
});
