---
name: launch-video
description: Create, edit, visually audit, and export polished product launch & changelog videos (Linear / Notion style) for any project, using the Launch Studio (Remotion) folder on this computer. Reads the project's own files first and uses its design. Can start as a screen demo, a flat 2D film, a 3D film, or live footage from an AI or filmed by the user. Use when the user asks to make a launch video, feature announcement video, changelog video, or product demo video, in 3D, or with their own clips.
---

# Launch Video

Two folders are involved, and they are not the same one:

- **The project:** the product the video is for. You **read** it: design, screens, copy.
- **The studio:** the Launch Studio folder, where every video lives. You **write** here.

The video must look like the project. The studio's own colors, the example video and the brand template are not a design to use.

**Find the studio first.** This skill sits inside it, at `skills/launch-video/`:

```bash
STUDIO="$(cd "$(realpath "<base directory of this skill>")/../.." && pwd)"
```

Run shell commands from `$STUDIO`. With the `launch-studio` MCP server connected, `studio_status` returns the same folder, and its tools run the main commands below for you.

**Say what you are doing.** Before each step, tell the user in one short line what happens now, what comes next, and how long it takes when it is more than a few seconds: "Reading your theme and the export screen, then I show you a storyboard."

- **Brand presets:** `src/brands/<project>.ts`
- **Motion kit:** `src/kit/` (`Stage`, `DeviceFrame`, `CameraRig`, `CapturedDemo`, `EditedVideo`, `Spotlight`, `CalloutPath`, `KineticHeadline`, `FeatureBadge`, `CursorLayer`, `CaptionTrack`, `CaptionBar`, `SyncedCaptions`, `OutroCard`, `AudioBed`, `SfxTrack`, `createEdit`, `tightenCapture`, `fitMusic`, `useFormat`, `zoomBlur`, `whipPan`, `blurDissolve`, `useBeatPulse`, `cueFrame`, `SPRINGS`)
- **Worked example:** `src/projects/_example/StarterLaunch.tsx`. Read it before building: one finished video in both formats, cut to the music. A text cursor becomes a button, three files, a scene and the bar of the logo (recipe 9 explains how)
- **More motion blocks:** the `@remocn` registry in `components.json` (`pnpm dlx shadcn@latest add @remocn/<component>`)
- **Kinds of video:** [MODES.md](./MODES.md): screen, flat, 3D and live footage, each with a film to start from
- **Shot recipes and review checklist:** read [SHOT_RECIPES.md](./SHOT_RECIPES.md) before designing scenes and [CRITIC_RUBRIC.md](./CRITIC_RUBRIC.md) before exporting
- **Videos:** `src/projects/<project>/<slug>/`
- **Recordings, screenshots, sound:** `public/projects/<project>/<slug>/`. MP4s there are temporary working files
- **Final files:** `out/`

---

## Step 1: Gather Context & Capture Crisp Product UI

Before writing any storyboard or code:

1. **Find the project and the feature.**
   - The project is the current directory, or the one the user named. If the current directory is the studio, or it is not clear which project they mean, **ask for its path**. Do not guess.
   - Look at its branch, recent commits, changelog entry, README and the feature's UI files.
   - Extract **real UI copy, feature names, and routes**. Never invent button labels or claims.
2. **Read the project's design.** Open the files; don't work from the product's name or from memory. Look for:

   | What | Where it usually is |
   |---|---|
   | Rules | `DESIGN.md`, `design-system/`, a style guide, Storybook, `AGENTS.md`, `CLAUDE.md` |
   | Colors, corners, shadows, spacing | `globals.css` and other CSS variables, `tailwind.config.*` or `@theme`, `theme.*`, `tokens.*` |
   | Fonts | `next/font` or `@font-face`, font files, the theme's font names |
   | Logo and icons | `public/`, `assets/`, the app icon, the icon library in `package.json` |
   | Components | the feature's own screens, then the buttons, cards and inputs they use |
   | Words | the feature's text, or the translation files (`messages/`, `locales/`) |

   In a mobile app, look at its theme file and `app.json`. In a monorepo, start from the app the feature is in and follow its imports to the shared UI package. Use the theme (light or dark) the product opens in. If there is no code to read, ask for the live site, screenshots or brand files.

   **Tell the user what you found before the storyboard:** colors, fonts, logo and component style, each with the file it came from, and anything you could not find.
3. **Put that design in the brand preset,** `src/brands/<project>.ts`. If it exists, compare it with the project's files, because the design may have changed. If it is missing, run:
   ```bash
   pnpm new:brand <project> "<Display Name>" "<#primaryHex>" <light|dark> --from <file>,<file>
   ```
   `--from` names the project files you read. Only the primary color is real in the generated file: **replace every other color, the fonts and the URL** with the project's. Copy the logo to `public/brands/<project>/`. If the logo has the name written out, set `wordmark: { path, aspectRatio }`; the outro uses it.
   - **Fonts:** a Google font loads from `@remotion/google-fonts/<Name>`, as in `src/kit/fonts.ts`. For the project's own font files, copy them to `public/brands/<project>/` and call `loadFont({ family, url: staticFile(...), weight })` from `@remotion/fonts` at the top of the brand file.
   - **Interface you rebuild in code** copies the project's component: same corners, padding, borders, shadows, icons and states. Read its source next to yours.
4. **Collect crisp visual assets.**
   - **Option A, automated capture (best for live web apps):** write a scenario JSON (`pnpm capture:demo --init <file.json>` makes a template) and run:
     ```bash
     pnpm capture:demo --script <scenario.json> --out public/projects/<project>/<slug>/demo.mp4
     ```
     It records at **2x** and writes `demo.capture.json` with `cursorWaypoints[]`, `clicks[]`, `zooms[]` and `activity[]`. `<CapturedDemo capture={capture} edit={tightenCapture(capture)} />` draws the cursor, plays the clicks, directs the camera and speeds through waits. Give a click `"zoom": 1.4` to choose its zoom, `"zoom": false` to skip it, and a wait `"keep": true` when it is worth watching in real time (an answer streaming in).
   - **Option B, existing recordings or screenshots:** copy them into `public/projects/<project>/<slug>/`, use `staticFile(...)` with `<OffthreadVideo>` or `<Img>`, and check size and length with `ffprobe`. Cut them with `createEdit([{ in, out, speed?, dissolve? }])` + `<EditedVideo>`, in source seconds, and time captions, camera and sounds with `edit.at(<source second>)`.
   - **Sharpness:** the largest clean zoom is recording width ÷ on-screen frame width (2560 px shown at 1600 px = 1.6×). Ask for a 2x recording if a shot needs more, and never re-encode a recording before importing it.
   - **MP4s never go to Git.** Delete them with `pnpm media:clean` once the user has the final files.

---

## Step 1b: Study References

Before the storyboard, study 3 or 4 launch films that match the product, the announcement and the visual language. Do it for every video, without waiting to be asked. The studio has a catalog of them from [Lowkey](https://lowkey.so/), with the hook, the first demo, the chapters and a breakdown of each, and searching it needs no internet:

```bash
pnpm ref:lowkey search "developer tool code review"        # the product or the announcement, in English
pnpm ref:lowkey search "camera glide" --tag product-ui     # the look. `pnpm ref:lowkey tags` lists the tags
pnpm ref:lowkey show linear/diffs                          # everything about one film
pnpm ref:lowkey stills linear/diffs                        # pictures of its chapters, to open (uses the internet)
pnpm ref:lowkey refs linear/diffs attio/ask-attio mobbin/mcp --video <project>/<slug>
```

Search two or three ways, read the best ones, and choose: the first results are not always the right films. The last command writes the films you picked in the video's `REFERENCES.md`, so create the video first (`pnpm new:video`, after step 1c if the kind is not decided). With the MCP server, use `find_references` and `save_references`. In the storyboard, tell the user which films you picked and what you borrow from each.

If the user names a film, start there. If they give you a film as a file, run `pnpm study:video <file>` and follow [video-study](../video-study/SKILL.md). Then complete `REFERENCES.md`: cuts or continuous camera, music or voice, what to borrow, what to leave out.

- Borrow structure, pacing, openings and shot language, then rebuild them with this product's real UI.
- Never put third-party footage, logos or distinctive brand shots in the video.

---

## Step 1c: Choose the Kind of Video

There are four: `screen`, `flat`, `3d` and `footage`. Read [MODES.md](./MODES.md). If the user said which one they want, take it. If not, ask once and suggest one, with a reason from their product. The answer decides what you have to collect, so ask before you record or generate anything.

**The user has videos of their own:** `pnpm clip:own --from <file> --video <project>/<slug>` brings them in, `pnpm audio:words` writes down what is said in them, and `pnpm clip:match` gives them one look. MODES.md says how.

### AI-generated footage (optional)

Runway and Higgsfield can make short live-action or atmospheric clips. Use them for what a screen recording cannot show: a hook with a person or place, a texture, a transition.

**Never generate the product.** Its interface, logo and text must be real, and models misspell text. Do not generate a real person's likeness.

1. **See what is connected:** `pnpm launch accounts`, or `studio_status`. Accounts are optional and belong to the user. If none is connected, tell them about `pnpm launch setup`. Never ask for a key in the chat.
2. **Show the price and wait for a yes.** `pnpm clip:generate` without `--approve-usd` is free and generates nothing.
3. **Generate:**
   ```bash
   pnpm clip:generate --video <project>/<slug> --name <clip> --prompt "..." [--image <first-frame.png>] [--seconds 5] [--aspect 16:9|9:16] --approve-usd <amount they agreed to>
   ```
   If it is interrupted, run the same command again: it collects the same clip and does not pay twice. A first frame exported from the composition keeps color and framing under control.
4. **If the user signed in to a provider's own connector instead** (tools named `runway`, `higgsfield` or `elevenlabs`), generate there, then bring the clip in right away, because the links expire: `pnpm clip:add --from <url> --video <project>/<slug> --name <clip> --provider <name> --model <id> --prompt "..."`.

Clips land in `public/projects/<project>/<slug>/generated/` with a `.meta.json` that says how they were made. Play them muted under the video's own sound. Tell the user when a video has realistic AI footage or an AI voice: Instagram, TikTok and YouTube ask for a label.

---

## Step 2: Write a Shot-List Storyboard First

If the video needs an idea, a song with a reason, or a plan in bars, do [film-idea](../film-idea/SKILL.md) first. Its plan then becomes the shot list. While building, use [song-cut](../song-cut/SKILL.md) for cuts on the beat, [one-object](../one-object/SKILL.md) for scenes that turn into each other, and [moving-words](../moving-words/SKILL.md) for text that does more than fade in.

Read [SHOT_RECIPES.md](./SHOT_RECIPES.md) and show a short shot list **before writing code**. Wait for a quick yes unless the user told you to go straight to building. Name the references in one line above it. For narration, or when the words matter most, write them first with [video-script](../video-script/SKILL.md).

| Scene | Shot Recipe | Time / Beat Cue | Duration (30fps) | Visual | On-screen copy / caption | Transition |
|---|---|---|---|---|---|---|
| 1. Hook | Kinetic Hook Opener | 0.0–2.0s (`bar:1`) | 60f | ... | ... | `zoomBlur("in")` |
| 2. Product | Click-Zoom Action Shot | 2.0–10.0s (`bar:2`–`bar:6`) | 240f | ... | ... | `whipPan("left")` |
| ... | ... | ... | ... | ... | ... | ... |

For a story where each step causes the next, consider **recipe 9, One Shape, No Cuts**.

### Non-Negotiable Quality Rules
- **Product on screen within 3 seconds** (`<= 90f` at 30fps), unless the user asked for a longer cinematic film.
- **Target length:** 15–40 seconds (16:9 `1920x1080` @ 30fps by default; add the `1080x1920` cut with `--vertical` for Reels/Shorts/TikTok).
- **720p legibility:** headlines `>= 64px`, captions `>= 26px`, strong contrast. Headlines `<= 7 words`, captions `<= 14 words`.
- **Muted-first:** assume people watch without sound. Every key beat needs an on-screen callout or a `<CaptionTrack>` line.
- **Frame 0 is the thumbnail:** feeds show it before playback. Start the first headline at a negative `delay` so it is already readable.
- **The project's design only:** every color, font, corner and component comes from the files read in step 1.
- **Real UI copy only,** in the product's own language.
- **Zero CSS animations:** never CSS `transition`, `@keyframes`, or Tailwind `animate-*`. All motion comes from `useCurrentFrame()`, `spring()`, `interpolate()`, `SPRINGS`, and `@remotion/transitions`.

---

## Step 3: Scaffold, Beat-Sync & Build

1. Scaffold and register the video:
   ```bash
   pnpm new:video <project> <slug> <seconds> [--vertical]              # screen
   pnpm new:video <project> <slug> --mode flat|3d|footage [--vertical]  # a finished 16 s film to change
   ```
   With `--mode`, change `words.ts` first, then the film where the story asks for it.
   Both formats share one component. Read layout from `useFormat()`: `pick(horizontal, vertical)` for sizes, `safe` for the area Reels/Shorts/TikTok don't cover with their own UI.
2. **Sound first (lock the rhythm before the scene lengths).** [video-sound](../video-sound/SKILL.md) has the levels, the checks and the repairs. Narration needs no account: `audio:tts` has a free voice. `audio:music` and `audio:sfx` need the user's ElevenLabs account. Without it, use the user's own track, or the starter sounds alone. Never print a key.
   - **Music and its beats:**
     ```bash
     pnpm audio:music --out public/projects/<project>/<slug>/bg.mp3 --prompt "..." --seconds <N>
     pnpm audio:beats public/projects/<project>/<slug>/bg.mp3 [--bpm <known tempo>]
     ```
     `audio:beats` works on any track. It writes `bg.timing.json` (`bpm`, `bars`, `beats`, `hits`, `drops`, and `cues` like `bar:2`, `hit:4`, `drop:1`). Lock scene cuts and camera moves with `cueFrame(timing, "bar:2")` / `snapToBeat()`, and subtle glow with `useBeatPulse(timing)`.
   - **Fit the song to the video** instead of fading it out: `const music = fitMusic(timing, { endingSec, landAt: OUTRO_AT })` skips whole phrases on a bar line so the song's last hit lands on the outro. `endingSec` is the song time of that last hit. Take scene starts from `music.bars` and play it with `<AudioBed src fit={music} />`.
   - **Narration with word timings,** after the user agrees on the script:
     ```bash
     pnpm audio:tts --out public/projects/<project>/<slug>/vo-01.mp3 --text "<line>" [--voice M1] [--lang pt]
     ```
     This is the free voice (`pnpm audio:voices` lists its 10 voices). An ElevenLabs voice sounds more natural: tell the user that they can connect one, and pass its id with `--voice`. If they have a recording, add `--from <file>` to find its words. It writes `vo-01.mp3` and `vo-01.captions.json` (`durationSec` + `words[]`). Play it with `<NarrationTrack />` and show captions with `<SyncedCaptions words={...} />`.
   - **UI sounds:** `<SfxTrack cues={[cue("click")(f), ...thinKeys(typed).map(cue("key")), cue("chime")(g)]} musicDb={music.levelDb} />`. The palette (`click`, `key`, `pop`, `chime`, `whoosh`) is already leveled, rotates its takes, and follows the music's loudness. `<CapturedDemo>` plays its own clicks. Use `<SfxCue>` only for a one-off file.
   - **Credits:** music, effects and ElevenLabs voices spend as soon as they run. The same request to the same `--out` is free (cached). Pass `--force` only when the user asks for a new take.
3. **Build the scenes** with the kit:
   - `<Stage brand={brand} grid glow grain vignette pulse={beatPulse}>`
   - `<DeviceFrame brand={brand} url={...} tilt sheen>`
   - `<CameraRig stops={[...]} motionBlur>` (pan, zoom, 2.5D tilt)
   - `<CapturedDemo brand={brand} capture={captureJson} edit={tightenCapture(captureJson)} />`
   - `<Spotlight brand={brand} stops={[{ at, x, y, width, height }, ...]} to={...} />` inside the `CameraRig` (dims the UI around one region and travels between regions)
   - `<CaptionTrack brand={brand} beats={[{ text, from }, ...]} />` (one line at a time, never overlapping)
   - `<CalloutPath brand={brand} d="..." delay={...} />` (animated callout lines)
   - Transitions: `zoomBlur()`, `whipPan()`, `blurDissolve()` inside `TransitionSeries`, not a plain `fade()` every time
4. Run `pnpm typecheck`.

---

## Step 4: Review & Iterate

1. **Review before saying it is done:**
   ```bash
   pnpm audit:video <CompositionId>            # and <CompositionId>Vertical when it exists
   pnpm audit:video <CompositionId> --frames 300-450   # re-check one part after a fix
   ```
   It measures what the eye and the ear notice and a still can't show: movement that stutters or shakes, a voice too close to the music, sound that a phone can't play. Fix the problems it prints, then open every `sheet-N.png` and `motion-fN.png` it lists and inspect them with the 5 lenses of [CRITIC_RUBRIC.md](./CRITIC_RUBRIC.md). Fix every blocker and review again. For one full-size frame: `pnpm still src/index.ts <CompositionId> out/f30.png --frame=30`.
2. **Edit together:** offer `pnpm studio`, so the user can scrub the timeline in the browser while asking for changes in plain words (*"hold 1s longer on the zoom"*).

---

## Step 5: Export

When the user approves:

```bash
pnpm export <CompositionId> out/<project> <posterFrame>
```

- `<id>.mp4`: full-size master (X, YouTube, LinkedIn; Reels/Shorts for the vertical cut), BT.709 so brand colors are exact, sound mastered to -17 LUFS. `scripts/mastering.json` holds per-video exceptions.
- `<id>-changelog.mp4`: light, muted, 1280 px on the long side, for an inline `<video autoPlay muted loop playsInline>`.
- `<id>-poster.png`: for `<video poster="...">`.

**To lay it over something else** (a title, a badge or an animated logo for another video, or for a page with its own background), add `--transparent`. It writes `<id>-transparent.mov` for an editor such as Premiere, Final Cut or DaVinci Resolve, `.webm` for Chrome, Edge and Firefox, and on a Mac also `-safari.mov`:

```html
<video autoplay muted loop playsinline>
  <source src="badge-transparent-safari.mov" type='video/mp4; codecs="hvc1"' />
  <source src="badge-transparent.webm" type="video/webm" />
</video>
```

`<Stage>` leaves its background, light and grain out then. A film that paints its own page asks the kit: `backgroundColor: seeThrough ? undefined : PAGE`. The command says so when nothing is see-through.

If the user wants the changelog files in their app (e.g. `public/changelog/`), copy them there and report paths and sizes. Once the user has everything, run `pnpm media:clean`. It deletes the MP4s in `public/projects/` and `out/` for **every** video in the studio, so check first that nothing else is waiting there. Clips in `generated/` and `own/` are kept: the first cost money, the second are the user's.
