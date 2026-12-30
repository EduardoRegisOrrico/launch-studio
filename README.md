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

Built on [Remotion](https://www.remotion.dev). Works in Claude on a phone, and with Claude Code, Codex, Cursor, VS Code, Gemini CLI, OpenCode, and any other agent that can run commands.

## In a chat, even on your phone

There is nothing to install and no account to make. Claude has a computer of its own in the cloud for every chat, and the studio runs there. In the Claude app, start a new chat and paste this, with the address of your project:

> Make a launch video for my project with Launch Studio. On the computer you use to run code, download it with `git clone --depth 1 https://github.com/EduardoRegisOrrico/launch-studio`, run `node launch-studio/scripts/chat/chat.mjs` and follow what it says. My project is https://github.com/me/my-app

The video arrives in the chat. If Claude says it cannot run code, turn on code execution in its settings.

An ordinary ChatGPT chat has a computer without internet, so this does not work there. Use the ChatGPT desktop app, in a **Codex** or **Work** conversation, and paste [this instead](#let-your-agent-install-it).

### What it does while you wait

1. **Reads your project.** The colors, fonts, logo, screens and words. It only reads, and never opens the files that usually hold keys.
2. **Shows you a plan** in plain words: what each scene shows and says. It asks if you want a voice.
3. **Builds your screens again** as simple pages that look like your product, and writes the video as data: this scene for 3 seconds, the camera moves to this button, a click.
4. **Makes the voice**, if you want one, and finds the moment each word is said. A scene gets longer when its words need it, and the captions follow the voice.
5. **Takes pictures of the video and looks at them**, to fix what is cut off, too small or wrong before you see it. Then it shows you.
6. **Makes the MP4.** A browser draws 30 pictures for every second. The music is cut so that its ending falls on the last scene, it steps back while the voice speaks, and the whole is brought to one loudness.

Say what you would change at any point, and it changes only that.

### A voice

| | What to say | Good to know |
|---|---|---|
| **The free voice** | "Add a voice", and pick one of 10 | Made on the same computer, in 31 languages, without an account. Say where you post the video that the voice is made with AI: its [license](THIRD_PARTY.md#the-free-voice) asks for that |
| **ElevenLabs** | "Use my ElevenLabs for the voice" | Sounds more natural and uses the credits of your account. Their free plan is not for commercial videos. Connect it once, as below |
| **Your own voice** | "I will record it" | You get the text, record it on your phone and send the file. The captions still follow your words |

**To connect ElevenLabs to Claude:** press **+**, then **Connectors** and **Manage connectors**. Add ElevenLabs and sign in with your account. There is no key to copy. If the phone app does not let you add it, do it once at [claude.ai](https://claude.ai) in a browser. After that it works on your phone too. Claude may ask you to save the voice and send it back in the chat, because its computer cannot open every address.

### Where your project is

| Your project | What to do |
|---|---|
| Public on GitHub | Paste its address |
| Private on GitHub | Press **+**, then **Add from GitHub**, and pick the project. Send your logo too if it is a picture. Never paste a key in the chat |
| No code at all | Send your logo and screenshots, and say what the product does |

The rest of this page is for coding agents, which can change everything in a video and add clips and recordings.

## Start

You need [Node](https://nodejs.org) 20 or newer, [pnpm](https://pnpm.io/installation) and [ffmpeg](https://ffmpeg.org/download.html). Then:

```bash
git clone https://github.com/EduardoRegisOrrico/launch-studio.git
cd launch-studio
pnpm install
pnpm launch setup
```

`setup` downloads the browser that renders videos, asks which accounts to connect (all optional), and teaches your agents to use the studio.

Then open a new session of your agent **in the folder of the project the video is for**, not in this one, and ask:

> Make a 20 second launch video for this project with Launch Studio. First read this project's files: its design system or theme, fonts, logo, main screens and real copy. Tell me what you found and in which files, then use that design in the video.

If your agent is open somewhere else, give it the path:

> Make a 20 second launch video for the project in ~/code/my-app with Launch Studio. First read that project's files, and use its design in the video.

To play with the example video first, run `pnpm studio` and open `Example-StarterLaunch`, or `Example-StarterLaunchVertical` for 9:16.

### Let your agent install it

Paste this into your agent:

> Install Launch Studio: clone https://github.com/EduardoRegisOrrico/launch-studio.git into a folder I will keep, run `pnpm install` in it, then `pnpm launch doctor` and fix what it reports. Run `pnpm launch connect`, show me the links it wants to make, and make them with `--yes` when I agree. Then read `skills/launch-video/SKILL.md`. Do not ask me for keys. There is a free voice: tell me to run `pnpm launch setup` if I want ElevenLabs voices or AI clips.

## Four kinds of video

Say which one you want, or let the agent suggest one:

| | What it is | Ask for it like this |
|---|---|---|
| **Screen** | Your product in a window, with a camera that follows the clicks | "Make a launch video that shows how it works" |
| **Flat** | 2D. One line in your color types, wipes and opens your product | "Make it flat and graphic" |
| **3D** | Solid letters, your logo as an object, your product on a laptop or a phone | "Make it in 3D" |
| **Footage** | Real scenes with one colored shape on top. The clips are yours, or an AI makes them | "Use these videos from my phone", "make it like an ad with people in it" |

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

The studio renders videos with no account at all, and has a free voice. Accounts add more, and each person uses their own:

| Account | Adds | API key | Connect it to your agent |
|---|---|---|---|
| [ElevenLabs](https://elevenlabs.io) | More natural voices, music, sound effects | yes | yes |
| [Runway](https://runwayml.com) | Video clips | yes | yes |
| [Higgsfield](https://higgsfield.ai) | Video clips | yes | yes |

There are two ways to connect one:

- **API key.** The studio calls the service itself, checks prices and keeps to your spending limits. Billed by the service's API, which is usually separate from a plan on its website.
  ```bash
  pnpm launch accounts add runway      # hidden input, tested before it is saved
  pnpm launch accounts --online        # which accounts work, and what is left in them
  ```
- **Connect it to your agent.** The agent uses your plan on their website, and you sign in there. The studio's spending limits do not apply. In Claude Code, for example:
  ```bash
  claude mcp add --scope user --transport http elevenlabs https://api.elevenlabs.io/v1/mcp    # then type /mcp and sign in
  ```
  The addresses of the others are `https://mcp.runwayml.com/mcp` and `https://mcp.higgsfield.ai/mcp`. In Codex it is `codex mcp add elevenlabs --url <address>`.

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
pnpm launch connect            # shows the links, asks, then makes them
```

This links the studio's eight skills into the folders where your agents look for them: `~/.claude/skills` for Claude Code, and `~/.agents/skills` for Codex, Cursor, VS Code, Gemini CLI and OpenCode. The skills hold the workflow and the quality checklist this studio follows, and the agent runs the commands below by itself.

| Skill | Ask for it like this |
|---|---|
| `launch-video` | "Make a launch video for this project" |
| `video-script` | "Write the narration", "the opening is weak" |
| `video-sound` | "The music is too loud", "add sound to this video" |
| `video-study` | "Make mine feel like this video", with the file |
| `film-idea` | "Give me a concept", "which song fits?", "it is correct but boring" |
| `song-cut` | "Cut it to the music", "the cuts feel late" |
| `one-object` | "One thing should go through the whole video", "the scenes feel unrelated" |
| `moving-words` | "The text looks like slides", "type it, edit it, count it" |

Any other agent works too: tell it to read `skills/launch-video/SKILL.md` in the studio's folder.

### As an MCP server

The studio is also an MCP server, over stdio. Your agent starts it on your computer, and it works from any folder. It gives the agent the guides, the main commands and the rendered pictures as tools, so it helps most in an app that shows no terminal.

```bash
pnpm launch connect --mcp      # the lines to add it, with the paths of your computer
```

In Claude Code, for example:

```bash
claude mcp add --scope user launch-studio -- node /path/to/launch-studio/bin/launch-studio.mjs mcp
```

The agent still writes the scenes as files, so it needs access to the studio's folder. Renders run in the background and finish even if you close the agent. A clip still needs your yes to its price, and no tool shows a key.

## Find references first

The best launch videos start from good examples. The studio comes with a [catalog of launch films](./references/lowkey/README.md) from [Lowkey](https://lowkey.so/), a library that breaks them down into hook, demo, proof and call to action. Your agent searches it before every storyboard, picks 3 or 4 that fit your product, and tells you what it borrows from each. To look yourself:

```bash
pnpm ref:lowkey search "developer tool code review"
pnpm ref:lowkey show linear/diffs
```

Do you already have favorites? Give your agent the links:

> Make a 20 second launch video for this project with Launch Studio, in this project's own design. Use these as references for pacing and structure: (your links)

Do you have a video you like as a file? Tell your agent "make mine feel like this" and give it the path. It measures the pace, the changes and the sound, and uses them with your own design.

Borrow the structure, never the footage. Lowkey is an independent site and is not affiliated with this project.

## By hand

`pnpm launch` lists every command.

```bash
pnpm new:brand my-app "My App" "#6366f1" dark --from app/globals.css,public/logo.svg   # then copy the rest of the design in
pnpm new:video my-app summer-launch 30 --vertical   # 16:9 and 9:16 from one component
pnpm new:video my-app big-release --mode 3d         # or flat, or footage: a finished film to change
# put recordings and screenshots in public/projects/my-app/summer-launch/
pnpm study:video ~/Downloads/reference.mp4          # how a video you like is built
pnpm studio                                         # preview
pnpm audit:video MyApp-SummerLaunch                 # contact sheets and measured problems
pnpm export MyApp-SummerLaunch out/my-app 95        # master, light muted cut, poster
pnpm export MyApp-Badge out/my-app --transparent    # without its background, to lay over another video or a page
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
pnpm audio:tts --out public/projects/my-app/summer-launch/vo-01.mp3 --text "Meet shared boards." --voice M1 --lang en
pnpm audio:music --out public/projects/my-app/summer-launch/bg.mp3 --prompt "calm modern electronic, soft beat" --seconds 30
pnpm audio:beats public/projects/my-app/summer-launch/bg.mp3   # works with any song
```

The voice is free and made on your computer. The first time, it downloads about 150 MB. With an ElevenLabs id as `--voice`, that account speaks instead, and with `--from <recording>` it finds the words of someone who already said them.

`audio:music` and ElevenLabs voices spend credits as soon as they run. The same request to the same file is free: results are cached next to it.

**157 sounds are already here, free.** Real mice, keyboards and switches, paper, coins and cameras, plus whooshes, hits, risers, logo endings and rain: 692 takes in `public/sfx/library/`. Open `public/sfx/index.html` in your browser to hear them, or run `pnpm audio:sounds mouse` to find one. All of them are CC0: use them anywhere, with no credit needed. Their sources are in [THIRD_PARTY.md](THIRD_PARTY.md).

### Clips

```bash
pnpm clip:models
pnpm clip:generate --video my-app/summer-launch --name waves --prompt "Slow aerial shot of calm waves at dawn"   # price only
pnpm clip:generate --video my-app/summer-launch --name waves --prompt "Slow aerial shot of calm waves at dawn" --approve-usd 0.85
```

Clips made anywhere else come in with `pnpm clip:add`. Your own come in like this:

```bash
pnpm clip:own --from ~/Downloads/IMG_0412.MOV --video my-app/summer-launch   # normal colors, upright, without the place
pnpm audio:words public/projects/my-app/summer-launch/own/img-0412.mp4       # what is said in it, word by word
pnpm clip:match --video my-app/summer-launch                                # one look for all the clips
pnpm clip:faces --video my-app/summer-launch                                # where the faces are, so captions stay off them
```

All of this happens on your computer. `audio:words` knows 25 European languages, and downloads about 700 MB the first time. With the words, the agent can cut out the silences and write the captions. A fan or a street behind a voice? Add `--clean` to `clip:own`, or run `pnpm audio:clean` on a sound file.

`pnpm media:clean` deletes temporary recordings and renders, and keeps generated clips and your own.

## Folders

| Folder | What is in it |
|---|---|
| `src/kit/` | Camera, device frames, captions, transitions, beat sync. `flat/` and `three/` draw the 2D and 3D films |
| `src/projects/<project>/<video>/` | One folder per video |
| `src/brands/` | The design of each product, copied from its own project |
| `public/projects/`, `public/brands/` | Recordings, sound, logos |
| `skills/launch-video/` | The workflow, the four kinds of video, shot recipes and review checklist |
| `skills/video-script/`, `skills/video-sound/`, `skills/video-study/` | Words, sound, and how to learn from a reference video |
| `skills/film-idea/`, `skills/song-cut/`, `skills/one-object/`, `skills/moving-words/` | The idea, cuts on the beat, one object from scene to scene, and text that acts. With code to copy |
| `scripts/`, `bin/` | The commands and the MCP server |
| `scripts/chat/`, `src/components/storyboard/` | What a chat uses to make a video without writing code |

`pnpm test` runs the tests. They use local stand-ins for every service, so they cost nothing.

## License

The code in this repository is under the [MIT license](./LICENSE). Other people's work inside it is listed in [THIRD_PARTY.md](./THIRD_PARTY.md).

**Remotion has its own license.** It is free for individuals, non-profits, and companies of up to 3 people. Larger companies need a [Remotion company license](https://www.remotion.dev/license) to use this studio.

The free voice asks you to say that it is made with AI. What you generate with ElevenLabs, Runway or Higgsfield follows that service's terms.
