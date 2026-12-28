import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import { makeStudio } from "./helpers.mjs";

const run = promisify(execFile);
const MODES = { flat: "Example-ModeFlat", "3d": "Example-Mode3d", footage: "Example-ModeFootage" };
let studio;
const create = (...args) => run(process.execPath, [studio.at("scripts/new-video.mjs"), ...args], { cwd: studio.root });

before(async () => {
  studio = makeStudio();
  await run(process.execPath, [studio.at("scripts/new-brand.mjs"), "acme", "Acme", "#7c5cff", "dark"], { cwd: studio.root });
  // One after the other, because each one adds itself to the same registry.
  for (const mode of Object.keys(MODES)) await create("acme", `try-${mode}`, "--mode", mode, "--vertical");
  await create("acme", "try-screen", "20");
  // The same name in another project
  await create("other", "try-flat", "--mode", "flat");
  await create("other", "try-screen", "20");
});
after(() => studio.remove());

test("each kind of video has its own words, brand and files, and compiles", async () => {
  for (const mode of Object.keys(MODES)) {
    const dir = `src/projects/acme/try-${mode}`;
    const all = fs.readdirSync(studio.at(dir)).map((file) => studio.read(dir, file)).join("\n");
    assert.match(all, /from "\.\.\/\.\.\/\.\.\/brands\/acme"/, mode);
    assert.doesNotMatch(all, /launchStudioBrand|studioScreen|Starter\b|_STARTER_|projects\/example\/footage/, mode);
    assert.match(all, new RegExp(`projects/acme/try-${mode}/`), mode);
  }
  const registry = studio.read("src/registry.ts");
  for (const id of ["Acme-TryFlat", "Acme-TryFlatVertical", "Acme-Try3d", "Acme-Try3dVertical", "Acme-TryFootage", "Acme-TryFootageVertical", "Acme-TryScreen", "Other-TryFlat", "Other-TryScreen"]) assert.ok(registry.includes(`id: "${id}"`), id);
  assert.match(registry, /fps: \w*TRY_FLAT_FPS/);
  await run(process.execPath, [path.join(studio.root, "node_modules/typescript/bin/tsc"), "--noEmit"], { cwd: studio.root }).catch(({ stdout }) => assert.fail(stdout));
});

test("placeholder words follow the language of the studio", async () => {
  fs.writeFileSync(studio.at("studio.config.json"), JSON.stringify({ language: "pt-BR" }));
  await create("acme", "em-portugues", "--mode", "footage");
  fs.rmSync(studio.at("studio.config.json"));
  assert.match(studio.read("src/projects/acme/em-portugues/words.ts"), /hook: "O problema\."/);
});

test("an unknown kind lists the ones there are", async () => {
  const { code, stderr } = await create("acme", "other", "--mode", "claymation").catch((error) => error);
  assert.equal(code, 1);
  for (const mode of ["screen", ...Object.keys(MODES)]) assert.match(stderr, new RegExp(`^  ${mode} `, "m"));
  assert.ok(!fs.existsSync(studio.at("src/projects/acme/other")));
});

test("each kind draws its first frame, without a logo and before there are any files", { timeout: 240_000 }, async () => {
  const { bundle } = await import("@remotion/bundler");
  const { enableTailwind } = await import("@remotion/tailwind-v4");
  const { openBrowser, renderStill, selectComposition } = await import("@remotion/renderer");
  const serveUrl = await bundle({ entryPoint: studio.at("src/index.ts"), webpackOverride: enableTailwind, publicDir: studio.at("public"), outDir: studio.at("out/bundle") });
  // A computer in the cloud has no graphics card, and draws 3D in software.
  const chromiumOptions = { gl: process.platform === "linux" ? "swangle" : "angle" };
  const puppeteerInstance = await openBrowser("chrome", { chromiumOptions });
  try {
    await Promise.all(["Acme-TryFlat", "Acme-Try3d", "Acme-TryFootageVertical"].map(async (id) => {
      const inputProps = { quality: 2 };
      const composition = await selectComposition({ serveUrl, id, inputProps, puppeteerInstance, chromiumOptions });
      const output = studio.at(`out/${id}.png`);
      await renderStill({ serveUrl, composition, inputProps, output, frame: 0, scale: 0.25, puppeteerInstance, chromiumOptions, timeoutInMilliseconds: 200_000 });
      const grey = execFileSync("ffmpeg", ["-v", "error", "-i", output, "-vf", "format=gray", "-f", "rawvideo", "-"]);
      const bright = grey.filter((x) => x > 170).length / grey.length;
      assert.ok(bright > 0.02 && bright < 0.6, `${id} has ${(bright * 100).toFixed(1)}% bright pixels, so its words are not there`);
    }));
  } finally {
    await puppeteerInstance.close({ silent: true });
  }
});
