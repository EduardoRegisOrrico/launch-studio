#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { MODES, filesFor } from "./lib/modes.mjs";
import { EMPTY_ROW, TABLE_HEAD } from "./lowkey/catalog.mjs";
import { ROOT as root, parseArgs, readConfig } from "./lib/studio.mjs";

const vertical = process.argv.includes("--vertical");
const { positional, flags } = parseArgs(process.argv.slice(2).filter((arg) => arg !== "--vertical"));
const [rawProject, rawSlug, rawSeconds] = positional;
const mode = flags.mode ?? "screen";

if (!rawProject || !rawSlug || !Object.hasOwn(MODES, mode)) {
  console.error(`Usage: pnpm new:video <project-slug> <video-slug> [seconds=25] [--mode ${Object.keys(MODES).join("|")}] [--vertical]`);
  for (const [name, { about }] of Object.entries(MODES)) console.error(`  ${name.padEnd(8)} ${about}`);
  console.error("Example: pnpm new:video my-app summer-launch 30");
  process.exit(1);
}

const project = rawProject.toLowerCase().replace(/[^a-z0-9-]/g, "-");
const slug = rawSlug.toLowerCase().replace(/[^a-z0-9-]/g, "-");
const seconds = Math.max(5, Number(rawSeconds) || 25);
if (mode !== "screen" && rawSeconds) console.warn(`The ${mode} film is 16 s, cut to its song. To change that, change the times in the film's file.`);

const toPascal = (s) =>
  s
    .split("-")
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join("");
const toCamel = (s) => {
  const p = toPascal(s);
  return p.charAt(0).toLowerCase() + p.slice(1);
};

// Code names cannot start with a digit ("2026-recap").
const codeName = (s) => s.replace(/^(?=\d)/, "_");

const projectPascal = toPascal(project);
const slugPascal = toPascal(slug);
const componentName = codeName(`${slugPascal}Video`);
const constant = codeName(slug.toUpperCase().replace(/-/g, "_"));
const durationConst = `${constant}_DURATION`;
const fpsConst = mode === "screen" ? undefined : `${constant}_FPS`;
const compositionId = `${projectPascal}-${slugPascal}`;

/** Placeholder copy, in the language set in studio.config.json. */
const COPY = {
  en: {
    badge: "New",
    outro: "Try it today.",
    beats: ["Say what the viewer is seeing.", "Change the line when the screen changes."],
  },
  "pt-BR": {
    badge: "Novidade",
    outro: "Experimente hoje.",
    beats: ["Diga o que o usuário está vendo.", "Troque a frase quando a tela mudar."],
  },
};
const copy = COPY[readConfig().language] ?? COPY.en;

const brandPath = path.join(root, "src", "brands", `${project}.ts`);
const hasBrand = fs.existsSync(brandPath);
const brandImport = hasBrand
  ? `import { ${codeName(toCamel(project))}Brand as brand } from "../../../brands/${project}";`
  : `import { templateBrand as brand } from "../../../brands/_template";`;

const videoDir = path.join(root, "src", "projects", project, slug);
const videoFile = path.join(videoDir, `${componentName}.tsx`);
const publicDir = path.join(root, "public", "projects", project, slug);

if (fs.existsSync(videoFile)) {
  console.error(`Video already exists: ${videoFile}`);
  process.exit(1);
}

fs.mkdirSync(videoDir, { recursive: true });
fs.mkdirSync(publicDir, { recursive: true });

const referencesFile = path.join(videoDir, "REFERENCES.md");
if (!fs.existsSync(referencesFile)) {
  fs.writeFileSync(
    referencesFile,
    `# References

Launch films worth studying before the storyboard (3 or 4 is enough).
Find them in the studio's Lowkey catalog, then fill this file in with the ones you pick:

    pnpm ref:lowkey search "<product, announcement or look>"
    pnpm ref:lowkey refs <company/film> <company/film> <company/film> --video ${project}/${slug}

${TABLE_HEAD}
${EMPTY_ROW}

Borrow structure, pacing and camera language, and rebuild them with this product's real
interface. Never put someone else's footage in the video.
`,
    "utf8",
  );
}

const componentCode = `import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { AbsoluteFill, Easing } from "remotion";
${brandImport}
import {
  blurDissolve,
  CameraRig,
  CaptionTrack,
  cue,
  DeviceFrame,
  FeatureBadge,
  KineticHeadline,
  OutroCard,
  SfxTrack,
  Stage,
  useFormat,
  zoomBlur,
} from "../../../kit";

/**
 * ${compositionId}
 * Recordings and screenshots go in public/projects/${project}/${slug}/.
 * src/projects/_example/StarterLaunch.tsx is one finished video built with the kit.
 */
const FPS = 30;
const X = 12; // transition length
export const ${durationConst} = ${seconds} * FPS;

// Scene starts in video frames. With music, take them from fitMusic(...).bars so that
// every scene change lands on a bar line and the outro lands on the last hit.
const DEMO_AT = 54;
const OUTRO_AT = ${durationConst} - 100;

const SOUNDS = [
  cue("whoosh", 0.8)(DEMO_AT - 4),
  cue("whoosh", 0.6)(OUTRO_AT - 4),
  cue("chime")(OUTRO_AT + 8),
];

export const ${componentName}: React.FC = () => (
  <Stage brand={brand}>
    <SfxTrack cues={SOUNDS} />
    <TransitionSeries>
      <TransitionSeries.Sequence name="Hook" durationInFrames={DEMO_AT + X}>
        <HookScene />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition
        presentation={zoomBlur({ direction: "in", maxBlur: 16 })}
        timing={linearTiming({ durationInFrames: X })}
      />
      <TransitionSeries.Sequence name="Demo" durationInFrames={OUTRO_AT - DEMO_AT + X}>
        <DemoScene />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition
        presentation={blurDissolve()}
        timing={linearTiming({ durationInFrames: X })}
      />
      <TransitionSeries.Sequence name="Outro" durationInFrames={${durationConst} - OUTRO_AT}>
        <OutroCard brand={brand} headline="${copy.outro}" />
      </TransitionSeries.Sequence>
    </TransitionSeries>
  </Stage>
);

const HookScene: React.FC = () => {
  const { pick } = useFormat();
  return (
    <CameraRig
      stops={[
        { at: 0, scale: 1 },
        { at: DEMO_AT + X, scale: 1.05, easing: Easing.linear },
      ]}
    >
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 36 }}>
        <FeatureBadge brand={brand} label="${copy.badge}" delay={-20} />
        {/* The negative delay keeps frame 0 readable: feeds use it as the thumbnail. */}
        <KineticHeadline
          brand={brand}
          text="${slugPascal.replace(/([A-Z])/g, " $1").trim()}"
          reveal="mask"
          delay={-24}
          fontSize={pick(132, 116)}
          maxWidth={pick(1500, 952)}
        />
      </AbsoluteFill>
    </CameraRig>
  );
};

/**
 * Swap the placeholder for the real product:
 *  - \`pnpm capture:demo\` recording:  <CapturedDemo brand={brand} capture={capture}
 *      edit={tightenCapture(capture)} />  (replaces the CameraRig too)
 *  - any other recording:  const edit = createEdit([{ in: 9.6, out: 12.8 }, ...]) and
 *      <EditedVideo edit={edit} src="projects/${project}/${slug}/rec.mp4" />
 *      Time captions, camera stops and sounds with edit.at(<source second>).
 */
const DemoScene: React.FC = () => {
  const { pick, safe } = useFormat();
  const width = pick(1560, 980);
  return (
    <AbsoluteFill>
      <CaptionTrack
        brand={brand}
        beats={[
          { text: "${copy.beats[0]}", from: 8 },
          { text: "${copy.beats[1]}", from: 120 },
        ]}
      />
      <div
        style={{
          position: "absolute",
          left: \`calc(50% - \${width / 2}px)\`,
          top: pick(148, safe.top + 210),
        }}
      >
        <DeviceFrame brand={brand} width={width} height={pick(850, 1200)} url={brand.url} tilt>
          <CameraRig
            stops={[
              { at: 40, scale: 1 },
              { at: 70, scale: 1.3, fx: 0.7, fy: 0.4 },
              { at: 130, scale: 1.36, fx: 0.7, fy: 0.4, easing: Easing.linear },
              { at: 160, scale: 1 },
              { at: OUTRO_AT - DEMO_AT + X, scale: 1.05, easing: Easing.linear },
            ]}
          >
            <AbsoluteFill
              style={{
                alignItems: "center",
                justifyContent: "center",
                padding: 48,
                textAlign: "center",
                fontSize: 34,
                color: brand.colors.textSecondary,
                backgroundColor: brand.colors.surfaceSubtle,
              }}
            >
              public/projects/${project}/${slug}/
            </AbsoluteFill>
          </CameraRig>
        </DeviceFrame>
      </div>
    </AbsoluteFill>
  );
};
`;

const files =
  mode === "screen"
    ? { [`${componentName}.tsx`]: componentCode }
    : filesFor(mode, { root, project, slug, language: readConfig().language, brandImport, component: componentName, constant });
for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(videoDir, name), text, "utf8");

// Register in src/registry.ts
const registryPath = path.join(root, "src", "registry.ts");
let registry = fs.readFileSync(registryPath, "utf8");
// Two projects can each have a video called "launch". The second one goes by its project's name here.
const taken = new RegExp(`\\b${componentName}\\b`).test(registry);
const listed = (name) => (taken ? `${codeName(projectPascal)}_${name}` : name);
const imports = [durationConst, fpsConst, componentName].filter(Boolean).map((name) => (taken ? `${name} as ${listed(name)}` : name));
const importLine = `import { ${imports.join(", ")} } from "./projects/${project}/${slug}/${componentName}";`;

if (!registry.includes(importLine)) {
  const firstExportIdx = registry.indexOf("export const VIDEO_REGISTRY");
  registry =
    registry.slice(0, firstExportIdx) +
    importLine +
    "\n\n" +
    registry.slice(firstExportIdx);
}

const entry = (suffix, width, height) => `  {
    id: "${compositionId}${suffix}",
    project: "${project}",
    title: "${slugPascal}${suffix && " (vertical)"}",
    fps: ${fpsConst ? listed(fpsConst) : 30},
    durationInFrames: ${listed(durationConst)},
    width: ${width},
    height: ${height},
    component: ${listed(componentName)},
  },
`;
// Both formats share one component: scenes read their layout from useFormat().
const entryBlock = `${entry("", 1920, 1080)}${vertical ? entry("Vertical", 1080, 1920) : ""}];`;

registry = registry.replace(/\n\];\s*$/, `\n${entryBlock}\n`);
fs.writeFileSync(registryPath, registry, "utf8");

console.log(`Scaffolded video: ${videoFile}`);
if (mode !== "screen") console.log(`Its words:        ${path.join(videoDir, "words.ts")}`);
console.log(`Assets folder:    ${publicDir}`);
console.log(`References:       ${referencesFile}`);
console.log(`  Next, before the storyboard: pnpm ref:lowkey search "<product, announcement or look>", then pnpm ref:lowkey refs <3 or 4 films> --video ${project}/${slug}`);
console.log(`Composition ID:   ${compositionId}${vertical ? ` and ${compositionId}Vertical` : ""}`);
if (!hasBrand) {
  console.log(
    `Tip: no brand preset found for "${project}". Read the project's design files, then run: pnpm new:brand ${project} "${projectPascal}" "<#hex>" <light|dark> --from <files>`,
  );
}
