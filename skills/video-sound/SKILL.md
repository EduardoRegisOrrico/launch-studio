---
name: video-sound
description: Choose, place, balance and check the sound of a product video made with Launch Studio, or repair the sound of a finished one. Covers music cut to the video, interface sounds, narration over music, loudness, and checks with ffmpeg numbers. Use when the user asks for music, sound effects, a voiceover mix or mastering, says the music is too loud, the voice is hard to hear, the clicks are off, the video is silent, too quiet or distorted, or wants new sound on an existing MP4.
---

# Video Sound

The result is a soundtrack made for one video: music cut to its length, effects on its movements, and the narration above both, exported at -17 LUFS. The measured numbers go with it.

`pnpm audit:video <Id>` measures the whole mix and flags:

- a true peak above 0 dBTP, and holes of 1.5 s or more,
- **a voice that is less than 10 LU above everything else**, over the film and where it is closest. It renders the voice alone and the rest alone for that, so it has to be played with `<NarrationTrack>`, or be a take from `talk()`. In a finished MP4 it can't be measured,
- **sound that a phone can't play**, because it is all bass, and sound that disappears in mono.

It doesn't hear whether a cue is on time. Step 4 covers that, and step 5 has the numbers behind the rest.

**Where it fits.** Inside [launch-video](../launch-video/SKILL.md), choose the music and record the voice **before** scene lengths are fixed (its step 3), and check the mix before export. If the person only has a sound problem, go to step 6. For a video built on one shape, read recipe 9 of [SHOT_RECIPES.md](../launch-video/SHOT_RECIPES.md) too. The words of the narration come from [video-script](../video-script/SKILL.md).

The studio is two folders above this file. Run its commands from there:

```bash
STUDIO="$(cd "$(realpath "<folder of this skill>")/../.." && pwd)"
```

**Ask the person** before spending ElevenLabs credits, before using a song you can't show the rights for, and when they want it louder than the studio's standard. **Decide yourself** the levels, the cues and where the song is cut, and give the measured numbers with the result.

## 1. Where the sound comes from

| | Free, no account | With the person's ElevenLabs account | From the person |
|---|---|---|---|
| Music | `public/projects/example/starter-song.mp3`: 120 BPM, 42 s, last hit at 37 s | `pnpm audio:music --out <file.mp3> --prompt "..." --seconds 40` | Any track they have the rights to |
| Effects | The palette and the library in `public/sfx/`: `pnpm audio:sounds <words>` | `pnpm audio:sfx --out <file.mp3> --prompt "..." --duration 0.6` | A file, played with `<SfxCue>` |
| Voice | `pnpm audio:tts --out <file.mp3> --text "..."`: 10 voices, 31 languages, made on this computer | The same with `--voice <id>`, after a yes to the script. More natural | Their own recording: `audio:tts --from <file>` finds its words |

- `audio:music`, `audio:sfx` and `audio:tts` with an ElevenLabs voice have no price step and spend at once. Running the same request again is free **only for the same `--out`**. Another file name, or one changed word, pays again, and `--force` pays for a new take. The studio's MCP tools for these are `generate_music`, `generate_sound` and `generate_voice`.
- `node scripts/audio/starter-sounds.mjs` rebuilds missing starter sounds from math. The library is CC0 recordings and effects, listed in `THIRD_PARTY.md`: free for any video, no credit needed. Skip `audio:sfx-pack`: nothing in the kit plays its files.
- **A trending song is not free for a product's account.** TikTok tells businesses to use its [Commercial Music Library](https://ads.tiktok.com/help/article/commercial-music-library?lang=en), and Meta forbids music for commercial purposes without the [right licenses](https://www.facebook.com/legal/music_guidelines).
- Ask for a song a few seconds longer than the video. `fitMusic` needs the last hit to come after the outro starts, and stops with an error when it doesn't.

## 2. Cut the song to the video

```bash
pnpm audio:beats public/projects/<project>/<slug>/bg.mp3 --bpm 120
```

Pass `--bpm` whenever you know it. Without it, the example song is measured as 120.19 BPM and every bar gets another number, so a scene timed to `bar:2` would move. Never re-analyze a song that a video already uses without the same `--bpm`.

```tsx
const music = fitMusic(timing, { endingSec: 37, landAt: OUTRO_AT, fps: FPS });
const musicDb = (frame: number) => music.levelDb(frame) + 20 * Math.log10(VOLUME);
```

- `endingSec` is the song time of the last strong hit. Read it from `hits` in `bg.timing.json`: for the example song it is the last one, 36.99 s with strength 1.
- Take scene starts from `music.bars`. `cueFrame(timing, "bar:2", FPS)` gives the frame **in the song**, before anything was cut out of it, so it is only right without `fit`.
- If the song has no usable ending, leave `fit` out. `<AudioBed>` then loops it and fades the end.
- Keep `<AudioBed>` at the top of the video, outside any `<Sequence>`. It fades at the end of whatever it is inside.
- `fadeInFrames` (24), `fadeOutFrames` (36) and the 10-frame duck are frames. At 60 fps they last half as long; double the first two.

## 3. Distance between voice and music

LUFS is loudness as people hear it, and 1 LU is a step of 1 dB. How far must the music be under the voice? A listening test recommends **at least 10 LU**, and its non-expert listeners wanted 4 LU more than the experts ([study](https://cris.fau.de/publications/234640600)). For accessibility, a W3C technique asks for [20 dB](https://www.w3.org/WAI/WCAG22/Techniques/general/G56.html). Aim for 15.

Measure both files with `loud` (step 5), then:

```
duckVolume = 10 ^ ((voice LUFS - 15 - song LUFS) / 20)
```

A test voice at -16.9 LUFS over the example song at -17.8:

| `volume` / `duckVolume` | Music between lines | Music under the voice |
|---|---|---|
| 0.22 / 0.08, the defaults | 14 LU under the voice | 23 LU under, almost gone |
| 0.35 / 0.20 | 10 LU under | 15 LU under (measured in the render: 15.9) |

```tsx
<AudioBed
  src="projects/<project>/<slug>/bg.mp3"
  fit={music}
  volume={VOLUME}
  duckVolume={0.2}
  duckingRanges={VOICE.map((l) => ({ from: l.at, to: l.at + Math.ceil(l.durationSec * FPS) }))}
/>
```

With the words of the voice, from `pnpm audio:tts`, `pnpm audio:words` or `talk()`, the ranges come by themselves: `<AudioBed words={line.words} wordsFrom={at} />`. The music also comes back in pauses longer than 0.6 s. For several lines, join their words into one list, each moved to its second of the film. Without `duckVolume` the music goes to 0.14 then, which is 18 LU under the voice for the example song and 10 under it for a song that is mastered loud.


- `VOICE` is the list of lines from step 8 of [video-script](../video-script/SKILL.md). One line without a range is the usual reason for "I can't hear the voice".
- Join two ranges when less than a second separates the lines. Otherwise the music swells for a moment and drops again.
- Measure each voice file. If one is more than 1 LU louder than the others, lower it with `volume` on its `<NarrationTrack>`: `10 ** (-difference / 20)`. Volumes stop at 1, so bring loud lines down, not quiet ones up.

## 4. Effects

The example video has 15 cues in 16 s, never two on the same frame.

| `cue(...)` | Length | Loudest | RMS of the file | Level | Volume with music at -31.6 dB |
|---|---|---|---|---|---|
| `click` | 120 ms | at once | -19.4 dB | 1.33 | 0.44 |
| `key` | 50 ms | at once | -17.4 dB | 0.47 | 0.16 |
| `pop` | 100 ms | at once | -20.0 dB | 1.23 | 0.41 |
| `chime` | 720 ms | after 94 ms | -18.1 dB | 0.19 | 0.06 |
| `whoosh` | 320 ms | after 139 ms | -16.7 dB | 0.20 | 0.07 |

**The library** has 157 more sounds in 692 takes, already leveled for `<SfxTrack>`. `pnpm audio:sounds` lists them, and `public/sfx/index.html` plays them in a browser. Send the person there when the choice is a matter of taste.

| Group | For | When a video uses it again |
|---|---|---|
| `mouse`, `switches` | Real clicks, taps, light switches, latches, locks | The same take. `mouse-click`, `button-push` and `button-click` take the next one |
| `keyboard` | Single keys of seven keyboards, people typing | The next key. `typing` is one long recording: pick a take |
| `pops`, `answers` | Something appears; sent, saved, refused, paid | The same take: a product has one sound for each |
| `moves`, `hits`, `objects` | Whooshes, impacts, paper, cards, coins | The next take. `whoosh-clean`, `zip` and `hit-cinema` go from light to heavy: pick one |
| `builds`, `screen`, `endings` | Risers, glitches, counters, logo endings | The same take |
| `places` | Room, city, rain, a computer's fan | Play them with `<AudioBed>` |

```tsx
...presses.map(cue("key-laptop")),                   // each press another key
...rows.map((row) => cue("step")(row.at)),           // each row a note higher
land("riser-2s")(CUT),                               // grows for 2 s and is strongest on the cut
cue("hit-deep", 1, 2)(CUT),                          // take 2
<AudioBed src="sfx/library/places/bed-rain-1.mp3" volume={0.04} />
```

- `cue` starts a sound on the frame. `land` puts its strongest moment there, so use it for whooshes, risers, `zoom-in` and `reverse-cymbal`.
- Takes of a "pick" sound are different objects, not variations. Choose one by ear and keep it for the whole video.
- Pick one mouse and one keyboard, and two or three groups in all. A video that uses everything sounds like a demo of the library.
- For text that types itself on screen, use a `key-*` sound on the frames where letters appear. `typing` has its own rhythm, so it fits only when no letters are visible.
- `step`, the stings and the bells have a pitch. Over a song, check that they do not clash.
- Levels were calculated from the loudness of each file to sit where the palette sits. Nobody tuned them by ear in a finished video, so listen, and correct with the second argument.
- To change or add a sound, edit `scripts/audio/sounds.mjs` and build only that one: `node scripts/audio/library.mjs --build mouse-click`. Add only CC0 files, from a repository pinned to a commit, and credit it in `THIRD_PARTY.md`.

- **Always pass `musicDb`** to `<SfxTrack>`. Without it the cues are sized for music at -22 dB RMS. The example song at the default volume plays near -31, so they come out up to 9 dB too loud. Inside a `<Sequence>`, also pass `sceneStart`.
- `musicDb` does not know about ducking: inside a ducking range, a cue keeps the level that fits the full music. To follow the duck, pass `duckVolume / volume` as the second argument: `cue("click", 0.2 / 0.35)(frame)`.
- A cue cannot go past volume 1. `click` gets there when the music reaches -24.5 dB, so if clicks vanish in a loud section, lower the music.
- `<CapturedDemo>` plays its own clicks without `musicDb`. To level them, set `clickSfx={false}` and add `capture.clicks.map((c) => cue("click")(edit.near(c.sec)))` to your own track, plus the scene's first frame.
- The palette's `whoosh` peaks 4 frames in at 30 fps, 8 at 60. Put that peak on the fastest frame of the move, not on its start. With a library sound, `land` does it.
- **A sound of your own:** `<SfxCue src atFrame volume>`. Measure it with `ffmpeg -nostats -i <file> -af astats=measure_perchannel=none -f null - 2>&1 | grep "RMS level"`, take the closest row above, and use `volume = its level × 10 ^ ((its RMS - yours) / 20)`. A whoosh at -12 dB gives 0.20 × 10 ^ (-4.7 / 20) = 0.12. Multiply by `10 ** ((musicDb(frame) + 22) / 20)` to follow the music.

## 5. Check the mix with numbers

The audit answers the first four of these for a film of this studio. To find out which file is to blame, or to measure something else, render the sound alone:

```bash
pnpm render src/index.ts <Id> out/mix.wav --codec=wav

loud() { ffmpeg -nostats -i "$1" -vn -af "${2:+$2,}ebur128=peak=true" -f null - 2>&1 | sed -n '/Summary/,$p' | grep -E ' I:|Peak:'; }
```

`I` is the loudness in LUFS, `Peak` the true peak. The second argument is an optional filter.

| Question | Command | What you want |
|---|---|---|
| How loud, and does it clip? | `loud out/mix.wav` | Peak below 0. Any loudness: export sets it |
| Is the music far enough under the voice? | `loud vo-02.mp3` and `loud bg.mp3 atrim=5:8` | (voice + its volume in dB) - (music + `duckVolume` in dB) is about 15 |
| And on a phone's speaker? | The same two commands with `highpass=f=460`: `loud bg.mp3 atrim=5:8,highpass=f=460` | The same sum, still 10 or more |
| Does the song survive in mono? | `loud bg.mp3 aformat=channel_layouts=mono` | Nearly the same loudness (the example song: 0.3 LU lower). Much less means left and right cancel |
| Does it look right? | `ffmpeg -i out/mix.wav -lavfi "showwavespic=s=1600x240:scale=cbrt" -frames:v 1 out/mix.png` | Open it: voice lines stand above the music, no gaps, no flat tops |

- Volume in dB is `20 * log10(volume)`: 0.35 is -9.1, 0.20 is -14, 0.08 is -21.9.
- `highpass=f=460` comes from measured phones. Micro-speakers lose 12 dB per octave below their resonance ([Klippel AN 24](https://www.klippel.de/fileadmin/klippel/Files/Know_How/Application_Notes/AN_24_Telecomm_Driver.pdf)), and that is the slope of ffmpeg's `highpass`. With this slope, 460 Hz fits best the curves of an iPhone X, a Mi Phone 4 and a Nexus 5 in [this paper](https://arxiv.org/pdf/2009.00718) (Figure 12). The fit is ours and is off by 3 dB on average. Through it, the example song loses 9.2 LU, the test voice 4.9 LU, and the palette sounds 0 to 2.4 dB. The voice goes from 15.7 to 20.4 LU above the music.
- For a moving reading, one value per second: `ffmpeg -v error -i out/mix.wav -af "ebur128=metadata=1,ametadata=print:key=lavfi.r128.S:file=-" -f null - | awk -F= '/r128.S=/ && NR % 20 == 0 {print $2}'`. The first 3 s are empty, because each value covers the 3 s before it.

**Export.** `pnpm export` gives every video -17 LUFS with one linear gain, then a limiter at -1.5 dBFS, and prints the result. That is between the -18 for speech and -16 for music that the Audio Engineering Society recommends for streaming ([summary](https://productionadvice.co.uk/td1008/)). YouTube's reference was measured at -14 LUFS, and it [does not turn quieter videos up](https://www.meterplugs.com/blog/2019/09/18/youtube-changes-loudness-reference-to-14-lufs.html). If the person wants to match louder videos, add their number to `scripts/mastering.json`, once for each id:

```json
"MyApp-SummerLaunch": { "lufs": -14, "ceiling": -1.5 },
"MyApp-SummerLaunchVertical": { "lufs": -14, "ceiling": -1.5 }
```

Before you do, add up peak + gain. The limiter pushes down whatever goes past the ceiling: about 5.3 dB for the example video at -14.

**Labels.** Tell the person when the voice or the music is AI-made. Meta wants a label on organic posts with [realistic-sounding AI audio](https://transparency.meta.com/enforcement/taking-action/transparency-for-ai-generated-media/). YouTube wants one when [AI music is the main focus](https://support.google.com/youtube/answer/14328491) of the video. Rules change, so send the links.

## 6. Repair a video that already exists

Measure first, and say what you found before changing anything. `pnpm audit:video` also takes a file: `pnpm audit:video final.mp4`.

| They say | Look at | Usual fix |
|---|---|---|
| The music is too loud | `Voice: ... LU above everything else` in the audit | `duckVolume` from step 3, then `volume` |
| I can't hear the voice | A line without a range in `duckingRanges` | Add it. Then even out the lines |
| The clicks are too loud | `musicDb` missing, or `<CapturedDemo>` clicks | Step 4 |
| The sound is late | The frame inside each `cue(...)(frame)` | In `StarterLaunch.tsx`, `SOUNDS` writes a drop's landing as `cue("pop", 0.45)(dropAt(i) + FALL)`: the frame it leaves plus the 20 frames it falls |
| The song stops suddenly | No `fit`, or a wrong `endingSec` | Step 2 |
| It is distorted | True peak of the mix, above 0 | Lower the loudest cue. The limiter cannot undo it |
| It is quieter than other videos | Loudness of the exported file, not of the mix | -17 is on purpose. See `mastering.json` |

**Made in this studio:** change the numbers in the scene file and export again.

**An MP4 from anywhere else:** keep its picture and build new sound under it.

1. Copy it to `public/projects/<project>/<slug>/picture.mp4` (keep the original: `pnpm media:clean` deletes this one), and make a video of the same length, size and fps (`pnpm new:video`, then `src/registry.ts`).
2. Replace the scenes with `<EditedVideo edit={createEdit([{ in: 0, out: <seconds> }], FPS)} src="projects/.../picture.mp4" />`. It plays muted. Find the moments that need a sound in the audit's pictures and its `busiest` list, and add `<AudioBed>` and `<SfxTrack>`.
3. If its sound is only a voice, keep it: `ffmpeg -i picture.mp4 -vn voice.wav`, play that with `<NarrationTrack>`, and get the ducking ranges from `ffmpeg -nostats -i voice.wav -af silencedetect=noise=-40dB:d=0.4 -f null -`.
4. Render the sound alone (step 5), measure it, and put it on the original picture. `gain` is -17 minus the measured loudness:
   ```bash
   ffmpeg -i picture.mp4 -i out/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -movflags +faststart \
     -af "volume=<gain>dB,alimiter=limit=0.8414:attack=2:release=40:level=false:latency=1" out/fixed.mp4
   loud out/fixed.mp4
   ```
   `-c:v copy` leaves the picture exactly as it was.

**Noise behind a voice** (a fan, a street, a hall): `pnpm audio:clean <file>` writes a WAV without it, on this computer. It takes 24 dB off the noise. Listen to it next to the original: when the voice gets thin or sounds as if under water, use `--by 12`. It is made for speech, and takes music out too, so it doesn't work as a way to separate a song from a voice.

If voice and music are already mixed into one track, no volume setting can separate them. Say so, and ask for the project or the separate files. If they don't exist, the choices are a new voice or the sound as it is.

## Example: the studio's own video

`Example-StarterLaunch` has music and effects, no voice. The constants are in `src/projects/_example/StarterLaunch.tsx`.

| Step | Number |
|---|---|
| Song | -17.8 LUFS, played at `volume` 0.31 |
| Cut | `endingSec: 37`, `landAt: 760` at 60 fps: 24 s of the song are skipped, and its last hit starts the outro |
| Before the last hit | Music at 35% of its volume for 25 frames |
| Mix, before export | -28.4 LUFS, true peak -10.6 dBTP |
| Export | +11.4 dB gives -17 LUFS, true peak -1.5 dBTP |
| Limiter | -10.6 + 11.4 = +0.8, so it takes about 2.3 dB off the highest peak |
| At -14 instead | +14.4 dB, about 5.3 dB off the peaks, and it ends at -14.2 LUFS |

A quiet mix is not a fault: export raised this one by 11.4 dB.

## Before you hand it over

- [ ] Someone may use this song on this account, and the person knows what is AI-made.
- [ ] The song ends on the outro, and scenes change on `music.bars`.
- [ ] Every spoken line has a ducking range or its `words`, and the audit measures it at least 10 LU above everything else. 15 is good.
- [ ] Every `<SfxTrack>` gets `musicDb`, and `sceneStart` when it is inside a `<Sequence>`.
- [ ] The mix peaks below 0 dBTP, and the export printed -17 LUFS (within 0.5) with a peak below -1 dBTP, for each format.
- [ ] The person has the measured numbers: loudness, true peak, and the distance between voice and music.

The review checklist for the whole video is [CRITIC_RUBRIC.md](../launch-video/CRITIC_RUBRIC.md); sound is Lens 5.
