# Kinds of video

`pnpm new:video` can start four kinds. The first is an empty stage for a screen recording. The other three are finished 16 second films, cut to a song: the new video is a copy with the product's design, and the first job is to change its words and its screen.

| `--mode` | What it is | Choose it when | What it needs |
|---|---|---|---|
| `screen` | The product in a window, and a camera that follows the clicks | The feature has to be understood: how it works, step by step. A changelog | A recording or screenshots |
| `flat` | Flat 2D. One line in the brand's color types, wipes and opens the product's window | The promise is short and the brand is graphic. Fast, and light to render | Nine short lines, and one screen |
| `3d` | Solid letters, the logo as an object that jumps, the product on a laptop or a phone | It should look expensive, or the logo is a good shape. For a big release | A logo, and one screen |
| `footage` | Live clips with one colored shape on top. The shape underlines, points, opens the product and becomes the logo | The product changes something for people, or there is a story, a joke or a voice | Three clips: from an AI, or filmed by the person |

See each one before you talk about it: `Example-ModeFlat`, `Example-Mode3d` and `Example-ModeFootage` in `pnpm studio`, each with a `Vertical` one.

## Choose

If the person already said it ("3D", "like this ad with people in it", "I have videos"), take it and don't ask. If not, ask **once**, with your own suggestion first:

> Which kind of video? **(a)** your screen, explained step by step, **(b)** flat and graphic, **(c)** 3D, with your logo as an object, **(d)** real scenes with people and places. For (d): do you have clips, or should an AI make them? AI clips cost money, and I show you the price first. I would take (b), because ...

- They send a film they like: study it first ([video-study](../video-study/SKILL.md)), then choose the kind that is closest. The kind sets the technique. The idea and the rhythm still come from their product.
- Kinds can meet. `<Footage>` works behind any film, `<ScreenView>` puts a recording into any box, and a flat film can have one live shot. One kind leads.
- A longer film, or another song: take the kind as a start, and plan it in bars with [film-idea](../film-idea/SKILL.md).

## Start

```bash
pnpm new:video <project> <slug> --mode flat --vertical
```

This writes two files into `src/projects/<project>/<slug>/`:

- **`words.ts`**: the brand, every word, and the screen. Change this first. Each line says how long it may be. Headlines shrink until they fit, so a long one is a small one.
- **`<Name>Video.tsx`**: the film. The comment at its top says what happens in which second. Change it when the story needs it, not only the words. If two products get the same film, one of them was not listened to.

**The product's screen.** Until the file is there, the film shows a slate with its name, so you can show the plan before anything is recorded. Record with `pnpm capture:demo`, or use a screenshot, and set its real `width` and `height`. For a recording, `from` is the second of the film in which it starts, and `in`, `out` and `speed` choose the part that plays. Never leave a slate in a finished film.

**The song.** All three play the studio's own song at 120 BPM. For another one, run `pnpm audio:beats`, change `endingSec` and `landAt` in `fitMusic()`, and move the times in the film to the new beats ([song-cut](../song-cut/SKILL.md)).

## flat

- Three steps of two or three words. Verbs, not features: "It types." is better than "Smart typing engine".
- `LOOK` is two places on the screen, from 0 to 1. The film goes close to them, so choose what proves the promise.
- The claim is four words, one on each beat. If the sentence has five, find a shorter sentence.
- Draw with `src/kit/flat`: `write`, `line`, `box`, `picture`, on a canvas. Each frame is 32 drawings laid over each other, and that is what makes the motion blur.

## 3d

- **Logo:** an SVG gives the cleanest edges. A PNG works too when its background is transparent and it is at least 500 px wide. Only the mark, without the name. Without a logo the film uses the first letter of the name.
- **An object of their own** (a bottle, a device, a shoe): ask for a `.glb` file. `const thing = await model(staticFile("projects/<project>/<slug>/thing.glb"), 2)` inside `build` gives `thing.group`, standing on the floor. Say so when they only have photos: a photo is not a 3D file.
- **It needs a graphics card.** The full film took 90 seconds on a 2021 MacBook Pro. On a computer without one, such as a server, the same picture takes about 17 seconds for each frame, which is hours. There, choose `flat`, or render a draft in about 40 minutes: `pnpm exec remotion render src/index.ts <Id> out/draft.mp4 --props='{"quality":6}'`.
- The preview shows a rough picture on purpose. Judge light, blur and shadows in a rendered frame: `pnpm still src/index.ts <Id> out/f.png --frame=200`.
- The laptop and the phone are drawn from boxes and belong to no brand. Don't make them look like one.

## footage

Write the words first, then the list of shots. The list is `TAKES` in `words.ts`, and it is also what you send the person to film or what you generate. Every take says `what` it shows, and the slate shows that sentence until the clip is there. Show the film with slates before anyone films or pays.

**What makes it work** is that the footage is ordinary and the shape is not. One shape, one color, nothing else on top. It always has a job: a line under a word, a label on somebody, a window, a light. The cuts are plain, and they happen while the shape is moving, so the eye follows it across.

### Clips from the person

```bash
pnpm clip:own --from ~/Downloads/IMG_0412.MOV --from ~/Downloads/IMG_0413.MOV --video <project>/<slug>
```

The originals are only read. The copies in `own/` have normal colors (phones film in HDR), stand upright, run at 24, 25 or 30 fps and say nothing about where they were filmed. **Open the contact sheet it names**: it shows the clip second by second, and that is how you choose `in`.

- `--start` and `--end` take a part of a long file. `--name` names it.
- `--fps 60` for a clip that will play slower than it was filmed.
- `--clean` when a fan, a street or a hall is behind a voice. It takes out 24 dB; `--clean 12` leaves more of the room. Music and the sound of a place count as noise, so not for those.
- **`speed` decides if it moves evenly.** A film has 30 pictures a second. A clip of 24, which is most of cinema and of the stock sites, repeats every fifth one at `speed: 1`, and the eye sees it limp. At 1.25 each picture is there once. The command prints the right number, also for old film that holds each picture twice, and `pnpm audit:video` finds what is left.
- `focus` in a take is the point that must stay in the picture. Set it for every clip that is used in both formats. `pnpm clip:faces --video <project>/<slug>` prints one for each clip with a face in it.
- What to ask for: hold the phone still or on something, light from the side, 5 seconds more than needed, no filter, no zoom, and the original file and not one that went through a messenger.
- Everybody who can be recognised has to agree to be in it. Ask.

### Somebody who talks

```bash
pnpm clip:own --from ~/Downloads/me.mov --video <project>/<slug> --name me --voice
pnpm audio:words public/projects/<project>/<slug>/own/me.mp4      # every word and its moment, on this computer
```

Read the words against the recording: product names are often wrong. Then let `talk()` cut the silences:

```tsx
import heard from "../../../../public/projects/<project>/<slug>/own/me.captions.json";

const said = talk("projects/<project>/<slug>/own/me.mp4", heard.words, { from: 0, drop: ["um", "uh"] });

<Footage takes={[...said.takes, ...TAKES]} />
<SyncedCaptions brand={brand} words={said.words} avoid={{ takes: said.takes, faces }} />
<AudioBed src={SONG} volume={0.3} words={said.words} fit={music} />
```

`AudioBed` steps back by itself under the `words`. `pnpm audit:video` then measures how far the voice is above everything else, and says by how much to change `duckVolume`.

`avoid` keeps the captions off faces. Run `pnpm clip:faces --video <project>/<slug>` once the clips are there, open its sheet, and `import faces from "./faces.json"`. A caption that would cover a face goes to the top of the picture, and stays there until the clip changes. For a label that should sit on somebody, `onScreen(take, { x: 0.62, y: 0.3 }, second, { width, height })` says where that point of the clip is on the screen, in both formats and through a zoom.

Every second cut is a little closer, so a jump looks like a second camera. The voice is the clock then: the shape acts on the first sound of a word, and `said.words` says when that is. To show something else while the voice goes on, put a take without `volume` after it in the list, at the same time.

### Clips from an AI

Step 1c of [SKILL.md](./SKILL.md) has the rules and the commands: the price comes first, and nothing is generated without a yes to that price.

- Ask for the price of **all** the clips in one message, not one by one.
- One prompt is one shot: who or what, one action, where the light comes from, how the camera moves, and the lens. Use the same last sentence for all of them ("soft window light, 35 mm, handheld, muted colors"), so they belong together.
- Leave room for the shape: "empty wall on the right".
- Make them 1 or 2 seconds longer than the take. The first and the last half second are often odd.
- No product, no logo, no readable text and no real person in a clip. The product comes from `SCREEN`.
- Then change the paths in `TAKES` from `own/` to `generated/`.
- Say in the post that the scenes are made with AI. Networks ask for that when they look real.

### One look

```bash
pnpm clip:match --video <project>/<slug>            # or --to <clip>, when one is right and the others follow
```

Clips from an AI and from two phones never have the same white. This measures them and writes `looks.json`, which the film reads. Open the sheet: before and after, next to each other. It corrects tint and contrast, and can't repair a clip that is too dark.

### Words over bright footage

A black gradient under white words turns fire, sky and skin to gray. Lay a **dark tone of the picture's own color** over it, and multiply: `mixBlendMode: "multiply"` with a gradient from white to, for a flame, `#6e2609`. White then becomes ember, not ash.

### Clips from the internet

Only when the license is written on the clip's own page, and says that a company may use it. Good places: [NASA](https://images.nasa.gov) (most of it is in the public domain, but not its logo, and it can't look as if NASA recommends the product), [Mixkit](https://mixkit.co/free-stock-video/), [Pexels](https://www.pexels.com/videos/). Write the title, the link and the license of each into `SOURCES.md` next to the film, on the day it was taken. Then bring it in with `clip:own`, like any other clip.

### A voice over it

`pnpm audio:tts` makes one for free, or the person records it. Put the file in `VOICE` with the seconds in which it speaks, from its `.captions.json`, and the music steps back there. When there is a voice, keep each line on the screen shorter than what is said.

## Check

The three films are tested with short and long words, light and dark brands, with and without a logo. Your words and your screen are new, so look: `pnpm audit:video <Id>` and `<Id>Vertical`, then the rubric. Look for these first:

- A slate that is still there.
- Movement that stutters: the audit names the seconds and the `speed` that fixes it.
- A headline that got small because it is long.
- The brand's color on a clip of the same color. Move the shape, or choose another take.
- The label pointing at nobody: `SUBJECT` is where the person is, and it differs between 16:9 and 9:16.
