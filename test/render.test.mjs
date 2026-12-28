import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import { covered } from "../scripts/lib/transparent.mjs";
import { makeStudio } from "./helpers.mjs";

// The real thing: small films, rendered in a real browser.
let studio;
const script = (name, ...args) =>
  promisify(execFile)(process.execPath, [studio.at("scripts", name), ...args], { cwd: studio.root, maxBuffer: 1 << 26 }).then(({ stdout, stderr }) => ({ code: 0, output: stdout + stderr }), ({ code, stdout, stderr }) => ({ code, output: stdout + stderr }));

before(() => {
  studio = makeStudio();
  const tone = (name, wave) => execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", `aevalsrc='${wave}':s=48000:d=4`, studio.at("public", name)]);
  tone("voice.wav", "0.3*sin(2*PI*900*t)");
  tone("music.wav", "0.3*sin(2*PI*1400*t)");
  fs.writeFileSync(
    studio.at("src/films.tsx"),
    `import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { templateBrand as brand } from "./brands/_template";
import { AudioBed, NarrationTrack } from "./kit/AudioBed";
import { SeamlessLoop } from "./kit/SeamlessLoop";
import { Stage } from "./kit/Stage";

const Box = ({ opacity = 1 }) => {
  const [f, { durationInFrames }] = [useCurrentFrame(), useVideoConfig()];
  return <div style={{ position: "absolute", left: 20 + (220 * f) / durationInFrames, top: 50, width: 80, height: 80, backgroundColor: "#d84315", opacity }} />;
};
const words = [{ word: "Hello.", startMs: 300, endMs: 2600 }];
const spoken = (bed: React.ReactNode) => () => <Stage brand={brand}><Box /><NarrationTrack src="voice.wav" />{bed}</Stage>;
export const FILMS = {
  Clear: () => <Stage brand={brand}><Box opacity={0.5} /></Stage>,
  Painted: () => <AbsoluteFill style={{ backgroundColor: "#ffffff" }}><Box /></AbsoluteFill>,
  Round: () => <SeamlessLoop><Stage brand={brand}><Box /></Stage></SeamlessLoop>,
  Understood: spoken(<AudioBed src="music.wav" volume={0.5} words={words} duckVolume={0.1} fadeInFrames={0} />),
  Buried: spoken(<AudioBed src="music.wav" volume={0.8} fadeInFrames={0} />),
};
`,
  );
  fs.writeFileSync(
    studio.at("src/registry.ts"),
    `import type { VideoEntry } from "./kit/types";
import { FILMS } from "./films";
export const VIDEO_REGISTRY = Object.entries(FILMS).map(([id, component]) => ({ id, project: "test", component, durationInFrames: 75, fps: 30, width: 320, height: 180 })) as unknown as VideoEntry[];
`,
  );
});
after(() => studio.remove());

test("a film comes out without its background, and one that paints its own is reported", { timeout: 300_000 }, async () => {
  const clear = await script("export-variants.mjs", "Clear", "out", "--transparent");
  assert.equal(clear.code, 0, clear.output);
  for (const [file, decoder] of [["out/clear-transparent.mov", []], ["out/clear-transparent.webm", ["-c:v", "libvpx-vp9"]]]) {
    const picture = execFileSync("ffmpeg", ["-v", "error", ...decoder, "-i", studio.at(file), "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgba", "-"]);
    const [box, empty] = [[60, 90], [250, 20]].map(([x, y]) => [...picture.subarray((y * 320 + x) * 4, (y * 320 + x) * 4 + 4)]);
    assert.equal(empty[3], 0, `${file}: ${empty}`);
    [216, 67, 21, 128].forEach((right, i) => assert.ok(Math.abs(box[i] - right) < 8, `${file}: ${box}`));
  }
  assert.ok(covered(studio.at("out/clear-transparent.mov")).least === 0);
  const painted = await script("export-variants.mjs", "Painted", "out", "--transparent");
  assert.equal(painted.code, 1);
  assert.match(painted.output, /Nothing is see-through/);
});

test("the audit hears whether a voice can be understood, and sees that a loop is round", { timeout: 300_000 }, async () => {
  const [understood, round] = await Promise.all([script("audit.mjs", "Understood"), script("audit.mjs", "Round", "--loop")]);
  const buried = await script("audit.mjs", "Buried");
  assert.equal(understood.code, 0, understood.output);
  // The music is at 0.1, so 20 dB under a voice that is as loud as it. Both are nearly equal to the ear.
  const above = Number(/Voice: ([-\d.]+) LU above/.exec(understood.output)?.[1]);
  assert.ok(above > 15 && above < 22, understood.output);
  assert.doesNotMatch(understood.output, /The voice is only/);
  assert.match(buried.output, /\[blocker\] The voice is only/);
  assert.doesNotMatch(round.output, /The loop jumps|Voice:/);
});
