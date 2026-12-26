# Launch Studio

**Make product launch and changelog videos with your AI agent.**

<a href="https://eduardoregis.tech/#launch-studio">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset=".github/example-video-still.webp">
    <img src=".github/example-video.webp" width="100%" alt="The example video. A text cursor becomes an Export button, the button splits into three finished files, and the scene inside one of them turns from 16:9 to 9:16.">
  </picture>
</a>

<p align="center">
  The example video that comes with the studio. An agent wrote it, and every frame is code.<br>
  <a href="https://eduardoregis.tech/#launch-studio"><b>Watch it with sound</b></a> · <a href="./src/projects/_example/StarterLaunch.tsx">Read its code</a>
</p>

You describe the video; the agent reads your product, writes a storyboard, builds the scenes in code, reviews its own frames, and exports the files. Every scene is a React component, so any change is one sentence away.

**Launch Studio works next to your project, not inside it.** Keep it in its own folder, and point your agent at the project the video is for. The agent reads that project's files and makes the video with its design: its colors, fonts, logo, components and words. The look of the example video belongs to Launch Studio, and should not show up in yours.

Built on [Remotion](https://www.remotion.dev). Works with Claude Code, Codex, Cursor, VS Code, Gemini CLI, OpenCode, and any other agent that speaks MCP.

## Start

You need [Node](https://nodejs.org) 20 or newer, [pnpm](https://pnpm.io/installation) and [ffmpeg](https://ffmpeg.org/download.html). Then:

```bash
git clone https://github.com/EduardoRegisOrrico/launch-studio.git
cd launch-studio
pnpm install
pnpm launch setup
```

`setup` downloads the browser that renders videos, asks which accounts to connect (all optional), and adds the studio to your agent.

Then open a new session of your agent **in the folder of the project the video is for**, not in this one, and ask:

> Make a 20 second launch video for this project with Launch Studio. First read this project's files: its design system or theme, fonts, logo, main screens and real copy. Tell me what you found and in which files, then use that design in the video.

If your agent is open somewhere else, give it the path:

> Make a 20 second launch video for the project in ~/code/my-app with Launch Studio. First read that project's files, and use its design in the video.

To play with the example video first, run `pnpm studio` and open `Example-StarterLaunch`, or `Example-StarterLaunchVertical` for 9:16.

### Let your agent install it

Paste this into your agent:

> Install Launch Studio: clone https://github.com/EduardoRegisOrrico/launch-studio.git into a folder I will keep, run `pnpm install` in it, then `pnpm launch doctor` and fix what it reports. Connect yourself with `pnpm launch connect <your name: claude, codex, cursor, vscode, gemini, opencode>` and show me the change before applying it with `--yes`. Do not ask me for keys. Tell me to run `pnpm launch setup` if I want narration or AI clips.

## How it uses your project

| | Your project | Launch Studio |
|---|---|---|
| What it is | The product the video is about | The tool that makes the video |
| What the agent does there | Reads the design, the screens and the copy | Writes the brand, the scenes and the final files |
| Changes | None, unless you ask for the files to be copied in | One brand and one folder per video |

Before the storyboard, the agent looks in your project for:

- **Design rules:** `DESIGN.md`, a design system or style guide, `AGENTS.md` or `CLAUDE.md`
- **Colors, corners and shadows:** CSS variables, the Tailwind config, theme or token files
- **Fonts and logo:** the font files or imports, the logo and icon files
- **Screens and words:** the components and routes of the feature, and its translation files

It saves what it found in `src/brands/<project>.ts`, with the names of the files it came from, so you can check it. If a project has a design guide, name it in your request. If there is no code to read, give the agent the live site, screenshots or brand files.

## Your accounts

The studio renders videos with no account at all. Accounts add sound and generated footage, and each person uses their own:

| Account | Adds | API key | Sign in from your agent |
|---|---|---|---|
| [ElevenLabs](https://elevenlabs.io) | Narration with word timings, music, sound effects | yes | yes |
| [Runway](https://runwayml.com) | Video clips | yes | yes |
| [Higgsfield](https://higgsfield.ai) | Video clips | yes | yes |

There are two ways to connect one:

- **API key.** The studio calls the service itself, checks prices and keeps to your spending limits. Billed by the service's API, which is usually separate from a plan on its website.
  ```bash
  pnpm launch accounts add runway      # hidden input, tested before it is saved
  pnpm launch accounts --online        # which accounts work, and what is left in them
  ```
- **Sign in from your agent.** Adds the service's own MCP server to your agent, which uses your plan on their website. The studio's spending limits do not apply there.
  ```bash
  pnpm launch connect claude --with runway,higgsfield,elevenlabs
  ```

Keys stay in `.env` on your computer, which Git ignores. Agents are told whether an account is connected, never its key.

### Spending limits

A clip is generated only after its price was shown and approved, and never above your limits. They are in `studio.config.json`, which `setup` writes:

```json
{
  "language": "en",
  "clips": {
    "provider": "runway",
    "models": { "runway": "kling3.0_pro", "higgsfield": "alibaba/happy-wan" },
    "maxUsdPerClip": 2,
    "maxUsdPerDay": 10
  }
}
```

If a clip is interrupted, run the same command again: it picks up the clip you already paid for.

## Your agent

```bash
pnpm launch connect            # agents found on this computer
pnpm launch connect cursor     # shows the change, asks, then makes it
pnpm launch connect other      # the settings to paste into any other agent
```

The agent gets tools to create brands and videos, render a frame and look at it, review a whole video, export, price and generate clips, and make narration, music and sounds. It also gets the workflow and quality checklist this studio follows. In Claude Code you also get four skills:

| Skill | Ask for it like this |
|---|---|
| `/launch-video` | "Make a launch video for this project" |
| `/video-script` | "Write the narration", "the opening is weak" |
| `/video-sound` | "The music is too loud", "add sound to this video" |
| `/video-study` | "Make mine feel like this video", with the file |

Agents write scenes by editing files in this folder. Coding agents already can. A chat app such as Claude Desktop also needs access to the folder.

## Find references first

The best launch videos start from good examples. We recommend [Lowkey](https://lowkey.so/), a library of product launch films broken down into hook, demo, proof and call to action. Pick 3 or 4 that fit your product and give your agent the links:

> Make a 20 second launch video for this project with Launch Studio, in this project's own design. Use these as references for pacing and structure: (your links)

Do you have a video you like as a file? Tell your agent "make mine feel like this" and give it the path. It measures the pace, the changes and the sound, and uses them with your own design.

Borrow the structure, never the footage. Lowkey is an independent site and is not affiliated with this project.

## By hand

`pnpm launch` lists every command.

```bash
pnpm new:brand my-app "My App" "#6366f1" dark --from app/globals.css,public/logo.svg   # then copy the rest of the design in
pnpm new:video my-app summer-launch 30 --vertical   # 16:9 and 9:16 from one component
# put recordings and screenshots in public/projects/my-app/summer-launch/
pnpm study:video ~/Downloads/reference.mp4          # how a video you like is built
pnpm studio                                         # preview
pnpm audit:video MyApp-SummerLaunch                 # contact sheets and measured problems
pnpm export MyApp-SummerLaunch out/my-app 95        # master, light muted cut, poster
```

### Record a web app

`capture:demo` drives Chrome from a small script and records at double resolution. `<CapturedDemo />` then draws the cursor, plays the clicks and moves the camera, and `tightenCapture()` speeds through the waiting:

```bash
pnpm capture:demo --init src/projects/my-app/summer-launch/capture.scenario.json
pnpm capture:demo --script src/projects/my-app/summer-launch/capture.scenario.json --out public/projects/my-app/summer-launch/demo.mp4
```

### Sound

```bash
pnpm audio:voices
pnpm audio:tts --out public/projects/my-app/summer-launch/vo-01.mp3 --voice <id> --text "Meet shared boards."
pnpm audio:music --out public/projects/my-app/summer-launch/bg.mp3 --prompt "calm modern electronic, soft beat" --seconds 30
pnpm audio:beats public/projects/my-app/summer-launch/bg.mp3   # works with any song
```

These commands spend credits as soon as they run. The same request to the same file is free: results are cached next to it.

**157 sounds are already here, free.** Real mice, keyboards and switches, paper, coins and cameras, plus whooshes, hits, risers, logo endings and rain: 692 takes in `public/sfx/library/`. Open `public/sfx/index.html` in your browser to hear them, or run `pnpm audio:sounds mouse` to find one. All of them are CC0: use them anywhere, with no credit needed. Their sources are in [THIRD_PARTY.md](THIRD_PARTY.md).

### Clips

```bash
pnpm clip:models
pnpm clip:generate --video my-app/summer-launch --name waves --prompt "Slow aerial shot of calm waves at dawn"   # price only
pnpm clip:generate --video my-app/summer-launch --name waves --prompt "Slow aerial shot of calm waves at dawn" --approve-usd 0.85
```

Clips made anywhere else come in with `pnpm clip:add`. `pnpm media:clean` deletes temporary recordings and renders, and keeps generated clips.

## Folders

| Folder | What is in it |
|---|---|
| `src/kit/` | Camera, device frames, captions, transitions, beat sync |
| `src/projects/<project>/<video>/` | One folder per video |
| `src/brands/` | The design of each product, copied from its own project |
| `public/projects/`, `public/brands/` | Recordings, sound, logos |
| `skills/launch-video/` | The workflow, shot recipes and review checklist |
| `skills/video-script/`, `skills/video-sound/`, `skills/video-study/` | Words, sound, and how to learn from a reference video |
| `scripts/`, `bin/` | The commands and the MCP server |

`pnpm test` runs the tests. They use local stand-ins for every service, so they cost nothing.

## License

The code in this repository is under the [MIT license](./LICENSE). Other people's work inside it is listed in [THIRD_PARTY.md](./THIRD_PARTY.md).

**Remotion has its own license.** It is free for individuals, non-profits, and companies of up to 3 people. Larger companies need a [Remotion company license](https://www.remotion.dev/license) to use this studio.

What you generate with ElevenLabs, Runway or Higgsfield follows that service's terms.
