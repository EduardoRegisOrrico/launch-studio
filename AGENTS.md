# Launch Studio: guide for AI agents

A [Remotion 4](https://www.remotion.dev) studio for product launch and changelog videos. One folder holds the videos of every product its owner works on.

**This folder is the tool, not the subject.** A video is always for another project, with its own folder and its own design. Before you write anything:

1. **Find that project.** It is usually the folder your session was opened in. If that is this studio, or you can't tell, ask for its path. Only make a video about Launch Studio itself when asked for exactly that.
2. **Read its files:** the design guide, theme, fonts, logo, the feature's components, and the real copy. The list is in step 1 of [the workflow](./skills/launch-video/SKILL.md).
3. **Use its design** in the brand and in every scene. Never fall back to the look of the example video, the brand template or your own taste.
4. **Leave it as it was.** Read the project and write here, unless its owner asks for files to be copied into it.

**Asked to make a video?** Follow [skills/launch-video/SKILL.md](./skills/launch-video/SKILL.md). In 3D, flat, or with live clips? [MODES.md](./skills/launch-video/MODES.md) has a film to start from. Only the words, or only the sound? Use [video-script](./skills/video-script/SKILL.md) or [video-sound](./skills/video-sound/SKILL.md). An idea or a song first? Use [film-idea](./skills/film-idea/SKILL.md). **Asked to install or connect the studio?** Run `pnpm install`, then `pnpm launch doctor`, and use the README.

## Layout

- `src/kit/`: motion, camera, beat-sync and audio primitives. `src/projects/_example/StarterLaunch.tsx` is one finished video built with them, in 16:9 and 9:16. Read it first. `src/projects/_example/laudo/` is a second one, in Portuguese, with its storyboard and the prompts behind it. `flat/`, `solid/` and `footage/` are what `pnpm new:video --mode` copies: a change there changes every new video of that kind.
- `src/components/remocn/`: installed `@remocn` blocks. Add more with `pnpm dlx shadcn@latest add @remocn/<component>`.
- `src/brands/<project>.ts`: `BrandTokens` per product (colors, fonts, mode, logo), copied from that product's own files. Never hardcode a color a token already has.
- `src/projects/<project>/<slug>/`: one self-contained folder per video.
- `src/registry.ts`: the list of videos. `pnpm new:video` adds to it.
- `public/brands/<project>/`: logos. `public/projects/<project>/<slug>/`: recordings, screenshots and sound of one video.
- `skills/`: `launch-video` is the whole workflow. `film-idea`, `song-cut`, `one-object` and `moving-words` add to it: the concept, cuts on the beat, one object from scene to scene, and text that acts. Copy their `parts/` into a video's folder.
- `references/lowkey/`: a catalog of launch films, with the hook, chapters and breakdown of each. `scripts/lowkey/` searches it.
- `bin/launch-studio.mjs`: every command behind `pnpm launch`. `scripts/providers/`: Runway and Higgsfield. `scripts/voice/`: the free voice. `scripts/mcp/`: the studio as an MCP server, over stdio. `scripts/setup/`: accounts and agents.
- `scripts/chat/`: for people who use a chat app, such as Claude on a phone, and write no code. The chat runs `chat.mjs` on its own computer in the cloud and sends a plan as data. `src/components/storyboard/` draws it, and nothing in a plan runs as code. `guide.md` is what the chat reads first. A coding agent does not need it.

## Commands

| Command | What it does |
|---|---|
| `pnpm launch setup` / `doctor` / `accounts` / `connect` | Accounts and agents. Setup needs a person at the terminal |
| `pnpm launch connect --mcp` | How to add the studio's MCP server to an agent. It changes nothing by itself |
| `pnpm studio` | Preview in the browser |
| `pnpm new:brand <project> "<Name>" [#hex] [light\|dark] --from <files>` | New brand preset. `--from` names the project files its design was read from |
| `pnpm new:video <project> <slug> [seconds] [--mode screen\|flat\|3d\|footage] [--vertical]` | Scaffold and register a video. `--mode` starts from a finished film ([MODES.md](./skills/launch-video/MODES.md)). `--vertical` also registers `<Id>Vertical` (1080×1920) |
| `pnpm typecheck` | TypeScript check |
| `pnpm ref:lowkey search "<words>"` / `show <company/film>` / `refs <films> --video <project>/<slug>` | Finds launch films to study, and writes the ones you pick in the video's `REFERENCES.md`. Offline. `stills <company/film>` downloads pictures of the chapters |
| `pnpm study:video <file> [--out <dir>]` | Measures a reference video: shots, pace, movement, opening, sound, tempo and colors, with contact sheets |
| `pnpm audit:video <Id> [--frames a-b] [--loop]` | Contact sheets, strips of the busiest moments, and measured problems: empty or dead screens, movement that stutters or shakes, a voice too close to the music, sound a phone can't play. `--loop` checks the seam of a film that plays in a circle |
| `pnpm export <Id> [outDir] [posterFrame]` | Master MP4 (BT.709, -17 LUFS), muted changelog MP4, poster PNG |
| `pnpm export <Id> [outDir] --transparent` | The film without its background, to lay over something else: ProRes 4444 for an editor, WebM for web pages, and HEVC for Safari when it runs on a Mac |
| `pnpm media:clean` | Deletes temporary MP4s of **every** video. Keeps `generated/` and `own/` |
| `pnpm capture:demo --script <file.json> --out <file.mp4>` | Records a web app at 2x with cursor, clicks and zoom cues (`--init` makes a template) |
| `pnpm audio:voices` / `audio:tts --out <file> --text "..."` | Narration with the moment of every word. Free by default, on this computer. `--voice <id>` uses an ElevenLabs voice and spends credits. `--from <recording>` finds the words of a recording |
| `pnpm audio:music` / `audio:sfx` | ElevenLabs. They spend credits as soon as they run. The same request to the same `--out` is free |
| `pnpm audio:sounds [words]` | Finds a sound in the free library: 157 sounds in 692 takes, played with `cue("mouse-click")(frame)`. Look here before `audio:sfx` |
| `pnpm audio:words <file> [--out <file.captions.json>]` | What is said in a clip or recording, with the moment of every word. 25 languages, on this computer. For `talk()`, `speechDucking()` and captions |
| `pnpm audio:clean <file> [--out <file.wav>] [--by 24]` | Takes the noise out from behind a voice, on this computer. For a clip, `clip:own --clean` does it on the way in |
| `pnpm audio:beats <file.mp3> [--bpm N]` | Beat map of any song, for `cueFrame()` and `fitMusic()` |
| `pnpm clip:models` / `clip:generate` / `clip:add` | AI clips. `clip:generate` only prints the price until `--approve-usd` is given |
| `pnpm clip:own --from <file> --video <project>/<slug>` | Brings in clips somebody filmed: normal colors, upright, one frame rate, no location. `--voice` levels a voice, `--clean` also takes out the noise behind it. Prints a contact sheet to open, and the `speed` at which the clip moves evenly |
| `pnpm clip:match --video <project>/<slug> [--to <clip>]` | One look for all the clips of a video, in `looks.json` |
| `pnpm clip:faces --video <project>/<slug>` | Where the faces are in the clips of a video, in `faces.json`, so that captions stay off them. Finds faces, not who they are, on this computer |
| `pnpm test` | Tests, against local stand-ins. Costs nothing |

## Accounts and money

- Keys are typed by their owner in `pnpm launch setup`. Never ask for a key in the chat, print one, or open `.env`.
- Show the price of a clip and get a yes before generating it. The limits in `studio.config.json` belong to the owner; don't raise them on your own.
- An interrupted clip is collected by running the same command again. Don't start a new one.

## Rules for videos

1. **Product on screen within 3 seconds** (90 frames at 30fps).
2. **The project's own design and copy.** Read its files before choosing a color, a font or a word. Interface you rebuild matches its components: corners, spacing, borders, shadows and icons.
3. **Readable at 720p.** Headlines at least 64px, captions at least 26px, strong contrast.
4. **Works without sound.** Every key beat has a caption or an on-screen callout.
5. **Look before finishing.** Run `pnpm audit:video <Id>` (and `<Id>Vertical`), open every picture it lists, and judge them with `skills/launch-video/CRITIC_RUBRIC.md`.
6. **Motion comes from the frame number.** Use `SPRINGS`, `<CameraRig>` and the kit's transitions; see `skills/launch-video/SHOT_RECIPES.md`. Never CSS `transition` or `animate-*`.
7. **Study first, every time, without being asked.** Search the [Lowkey catalog](./references/lowkey/README.md) with `pnpm ref:lowkey search`, pick 3 or 4 matching films, and write `REFERENCES.md` with `pnpm ref:lowkey refs`. Films the owner names come first. Borrow structure and pacing, never footage. If the owner gives you a film as a file, run `pnpm study:video <file>` and follow [skills/video-study](./skills/video-study/SKILL.md).
8. **Frame 0 is the thumbnail.** Give the first headline a negative `delay` so it is already readable.
9. **Time by source, not by frame.** Cut recordings with `createEdit()` or `tightenCapture()` and place things with `edit.at(<source second>)`.
10. **Never zoom past the recording.** The sharp limit is recording width ÷ on-screen frame width. Don't re-encode recordings.
11. **Never commit `*.mp4`.** Delete recordings with `pnpm media:clean` when the owner has the final files.
12. **AI clips never show the product,** its interface, logo or text, and never a real person. Mention that social networks ask for a label on realistic AI footage and voices.
