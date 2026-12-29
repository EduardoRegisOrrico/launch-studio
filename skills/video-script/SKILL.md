---
name: video-script
description: Write or fix the words of a product video made with Launch Studio. Covers the opening line, what a narrator says, the headlines and captions on screen, and how each line maps to seconds, for a wide launch video or a vertical Reel, Short or TikTok, with or without narration, in any language. Use when the user asks for a script, a hook, narration text, captions or on-screen copy for a product video, says a video has a weak opening or too much text, and always before a voice is generated.
---

# Video Script

The result is one table: what is said, what is on screen, what the picture shows, and when. A person can read it in a minute and say yes or no. Nothing is generated and no code is written before that yes.

**Where it fits.** If the person only wants words, stop after step 6. Inside [launch-video](../launch-video/SKILL.md), do this after the project was read and before the shot list: the on-screen column goes into the shot list's copy column. Levels, music and effects are in [video-sound](../video-sound/SKILL.md).

The studio is two folders above this file. Run its commands from there:

```bash
STUDIO="$(cd "$(realpath "<folder of this skill>")/../.." && pwd)"
```

## 1. Ask little, decide the rest

| Ask the person | Decide yourself, and say what you chose |
|---|---|
| Is there a narrator? The free voice, a more natural one from their ElevenLabs account (it uses their credits), or their own recording | The kind of opening |
| Where will it be posted, and will it run as a paid ad? | Wording, order, line breaks |
| What should the viewer do at the end? | Length, inside the studio's 15–40 s |
| Any price, date, number or quote that is not in the project's files | Which claims to leave out |

Ask in one message, and only what the files don't answer. Without an answer about the narrator, write for the screen alone: it costs nothing and works everywhere.

## 2. Facts before sentences

List every claim with its source before writing: the file, the screen, the changelog entry, or the person's own words. A sentence without a source is cut.

- Copy button names, menu names and plan names letter by letter, in the product's language.
- The studio's example video says "Export once." while one button turns into three files: Master, Changelog and Poster.
- A number needs its source next to it in the table. Never make up a customer, a quote or a rating.
- Check that the feature is released. If it is on a branch or behind a flag, ask before writing "now" or "today".

## 3. The opening

**Frame 0 comes first.** Feeds use it as the thumbnail, and it is read before anything moves or makes a sound. Write the headline (7 words at most) before any narration, and give it a negative `delay` so it is complete on that frame.

These are the openings that a product can keep true. The examples are for an invented app with shared shopping lists.

| Opening | Choose it when | Headline on frame 0 |
|---|---|---|
| The result | One screen shows what the viewer gets | "Two people, one list" |
| Today's chore | The viewer does it by hand and is tired of it | "You both bought milk" |
| What changed | It is for people who already use the product | "Your lists can be shared now" |
| A question | The next screen answers it, without words | "Who is buying the milk?" |
| One number | You can count it on screen, or the person can prove it | "Shared in two taps" |

Write three, recommend one, and show the others under the table. Test each one:

1. **Would it work just as well for competitors?** This is the first question the Nielsen Norman Group asks about a [tagline](https://www.nngroup.com/articles/tagline-blues-whats-the-site-about/). Its check: list your line with those of your three strongest competitors, without names, and ask people outside the company if they can tell which company does what.
2. **Is anything missing without the first sentence?** If not, it was a greeting or an announcement of the announcement. Leave it out.
3. **Does the picture answer it?** The product is on screen by frame 90 at 30 fps, and it answers the headline.

To see frame 0 at thumbnail size: `pnpm still src/index.ts <Id> out/f0.png --frame=0 --scale=0.25`.

## 4. Wide and vertical

`--vertical` makes both formats from one component, so write one script. Change a line with `pick("wide text", "vertical text")` only when it doesn't fit.

| | 16:9 | 9:16 |
|---|---|---|
| Room for a line, inside `useFormat().safe` | 1680 px | 952 px |
| Kept free at the edges | 44 px top and bottom, 120 px sides | 230 px top, 260 px bottom, 64 px sides |
| Line breaks | Automatic | Set `verticalText` on a `<CaptionTrack>` beat when a phrase breaks badly |
| Opening | The headline can stand alone for up to 3 s | Prefer the product already behind the headline: the next video is one swipe away |

**Paid Reels need more room than `safe` gives.** Meta asks advertisers to keep 14% of the top, 35% of the bottom and 6% of each side free of text ([ads guide](https://www.facebook.com/business/ads-guide/update/video/instagram-reels)). At 1080×1920 that is 269, 672 and 65 px, so every word sits between y 269 and y 1248.

## 5. Words into seconds

**Spoken.** Audiobooks are read at 150–160 words per minute ([VirtualSpeech](https://virtualspeech.com/blog/average-speaking-rate-words-per-minute)), so count 2.5 words per second. Let the voice fill about three quarters of the video. The rest belongs to the picture and the end card.

| Video | 15 s | 20 s | 30 s | 40 s |
|---|---|---|---|---|
| Spoken words, at most | 28 | 37 | 56 | 75 |

**Read.** Netflix allows adult subtitles up to 20 characters per second ([style guide](https://partnerhelp.netflixstudios.com/hc/en-us/articles/217350977-English-Timed-Text-Style-Guide)). Your viewer is also looking at a product, so plan for 15. Seconds on screen = characters ÷ 15: a caption of 60 characters needs 4 s. When the scene is shorter, cut words and keep the pace.

**Fixed limits of the studio.** Headlines up to 7 words, captions up to 14, and an end card that stays at least 2.5 s.

2.5 is only a first guess. Voices and languages differ, so measure the first real line and redo the budget:

```bash
node -p "const c = require('./public/projects/<project>/<slug>/vo-01.captions.json'); c.words.length / c.durationSec"
```

## 6. Said and shown

- **The muted version is the whole version.** Export also makes a `-changelog.mp4` with no sound at all. Write the screen first, then the voice. Cover the voice column and read only the screen: the story must still be complete.
- **The picture shows what happens, the voice says why it matters.** "Now I click Share" wastes a line. The cursor already says it.
- **One text to read at a time.** With a narrator, `<SyncedCaptions>` is the caption. Don't run a `<CaptionTrack>` over the same seconds. A headline may stay if the voice says the same words or is silent.
- **Write in caption pages.** `<SyncedCaptions>` starts a new page after 7 words, or after a `.`, `!` or `?` once the page has 3. "Check it off here, and it's gone there." leaves "there." alone on a page. "Check it off here. It's gone there." makes two clean ones. `wordsPerChunk` changes the 7.
- **Spoken sentences have 12 words at most.** A broadcasting textbook suggests 8 to 12 ([excerpt](https://us.humankinetics.com/blogs/excerpt/tips-for-writing-for-broadcast)). Shorter is fine here, because a caption page holds 7.
- **Captions show the spoken form.** With an ElevenLabs voice they come from the text after it was normalized, so `$20` can appear as "twenty dollars". The free voice shows what you wrote. If the digits matter, or you respelled a name to fix how it sounds, correct those words in code before passing `words`.

**Then get the yes.** Show the table, the other two openings, the claims with their sources, and which voice reads it. The free voice costs nothing. ElevenLabs charges by the character, so give the total number of characters: unlike `clip:generate`, `pnpm audio:tts` has no price step, and with an ElevenLabs voice it spends as soon as it runs. "Looks good" about the storyboard is not a yes to a voice; ask for that one by name, even if they told you to go straight to building.

## 7. After the yes: record

1. Save the approved table as `SCRIPT.md` next to the video's `REFERENCES.md`.
2. Pick a voice with the person. `pnpm audio:voices` lists the 10 free ones, `F1` to `M5`, and those of their ElevenLabs account when it is connected. If it is not, say that ElevenLabs has more natural voices and how to connect it ("Your accounts" in the README).
3. Make **one file per line**, so a correction pays for one line and not for the whole script:
   ```bash
   pnpm audio:tts --out public/projects/<project>/<slug>/vo-01.mp3 --voice F4 --lang en --text "You both bought milk. Again."
   ```
   `--voice` takes a free voice or an ElevenLabs id. `--lang` is for the free voice. For a line the person recorded, or one made with their ElevenLabs connector, add `--from <recording>`: it finds the words in that file.
   Text with a `$` goes in single quotes, or the shell eats the number.
4. Generate the first line and let them hear it. Do the others when they like the voice and the pace. `--speed` takes 0.8–1.2. Don't use `playbackRate` for this: the captions would not follow.

With ElevenLabs, running the same line again is free **only for the same `--out`**. Another file name, or one changed comma, pays again. With the studio's MCP server, the tools are `list_voices` and `generate_voice`, and the video has to exist first.

The free voice (Supertonic 3) asks for one thing: people should be able to tell that a computer made it. Tell the person to say so where they post the video, such as "Voice made with AI".

## 8. Put the scenes on the words

`vo-01.captions.json` has `durationSec` and `words`, each with `startMs` and `endMs` counted from the start of its own file. `VOICE` lists the lines with the frame each one starts on, and `wordAt` gives the frame of a word:

```tsx
import one from "../../../../public/projects/<project>/<slug>/vo-01.captions.json";
import two from "../../../../public/projects/<project>/<slug>/vo-02.captions.json";

const VOICE = [
  { file: "vo-01", at: 48, ...one },
  { file: "vo-02", at: 126, ...two },
];
/** Video frame where a spoken word starts. */
const wordAt = (file: string, word: string) => {
  const line = VOICE.find((l) => l.file === file);
  const hit = line?.words.find((w) => w.word.toLowerCase().startsWith(word));
  if (!line || !hit) throw new Error(`"${word}" is not spoken in ${file}`);
  return line.at + Math.round((hit.startMs / 1000) * FPS);
};
/** First frame of a 12-frame press that ends on "share". Inside a <Sequence>, also subtract its `from`. */
const PRESS_FROM = wordAt("vo-02", "share") - 12;
```

- Play each line with `<NarrationTrack src from={l.at} />` and `<SyncedCaptions brand={brand} words={l.words} offsetFrames={l.at} />`.
- Make pauses with `at`, not inside the text: moving a line is free. Start the first one at frame 10 or later, because the music needs 10 frames to go down.

**Vertical captions need a wrapper.** `<SyncedCaptions>` sits 44 px from the edge at 30 px in both formats, which in 9:16 is under the app's own buttons. This puts it inside `safe`, at 40 px:

```tsx
<div
  style={
    vertical
      ? {
          position: "absolute",
          top: 0,
          bottom: safe.bottom - 44, // 672 - 44 for a paid Reel
          left: "50%",
          width: (width - 2 * safe.x) / 1.35,
          transform: "translateX(-50%) scale(1.35)",
          transformOrigin: "50% 100%",
        }
      : { position: "absolute", inset: 0 }
  }
>
  {/* the SyncedCaptions */}
</div>
```

Look at the spoken word in a still. It uses the brand's `primaryAccent` on a dark chip, and a dark brand color disappears there. Pass a copy of the brand with a lighter tone from the project's palette.

## 9. Other languages

- Write in the language. Don't translate a finished English script: text of up to 10 characters grows to 200–300% in European languages, and over 70 characters to 130% ([W3C](https://www.w3.org/International/articles/article-text-size)). Take interface words from the project's translation files.
- The free voice speaks 31 languages, and every voice speaks all of them: `pnpm audio:voices` lists the codes for `--lang`.
- ElevenLabs' default model, `eleven_multilingual_v2`, speaks 29 languages ([list](https://elevenlabs.io/docs/overview/models)). For another one, pass `--model` and test one short line first.
- With ElevenLabs, choose a voice of that language and accent, not an English voice reading it.
- **Japanese, Chinese and Thai:** with ElevenLabs, `audio:tts` splits words at spaces, so a whole sentence becomes one "word". The free voice splits Japanese into words, and does not speak the other two. Show it with `<CaptionTrack>`, one beat per line, and use one voice file per moment you need to hit.
- **Arabic and Hebrew:** put `direction: "rtl"` on the wrapper of `<SyncedCaptions>`, or the words appear in the wrong order.
- `language` in `studio.config.json` only changes placeholder text in new videos.

## Example: 20 seconds, both formats, with a narrator

An invented app where two people share a shopping list. Times are estimates until the voice exists.

| Starts | Voice | On screen | Picture | Source |
|---|---|---|---|---|
| 0.0 s | | Headline: "Two people, one list", gone by 1.6 s | The list, already open behind the headline | list screen |
| 1.6 s | "You both bought milk. Again." | Captions | The same list on two phones | |
| 4.2 s | "Share the list once." | Captions | **Share** is pressed on "Share" | `ShareButton.tsx` |
| 6.6 s | "Check it off here. It's gone there." | Captions | Tap on "here"; the row leaves the other phone on "gone" | sync, tried in the app |
| 10.2 s | "Add something at home. It shows up in the aisle." | Captions | "Eggs" is typed; the row arrives on "shows" | same |
| 15.5 s | "Shared lists are in the app today." | End card with the same sentence and the URL, no captions | `<OutroCard>` for 4.5 s | release date from the owner |

33 words, about 13 s of voice in 20 s, under the 37 allowed. The headline has 20 characters, so 1.6 s is enough to read it before the captions start. The product is there on frame 0, and the screen column tells the story alone. Rejected opening: "Shopping made simple". It would work just as well for competitors.

## Before you hand it over

- [ ] The headline is readable on frame 0, and the product answers it by frame 90.
- [ ] Every claim has a source, and labels match the product letter by letter.
- [ ] Headlines have 7 words or fewer, captions 14 or fewer, and each stays for its characters ÷ 15 seconds.
- [ ] The screen column tells the story alone, with one text to read at a time.
- [ ] No caption page is a leftover word, and no important word is outside `safe` in 9:16.
- [ ] The person said yes to this text, and to spending credits on it if ElevenLabs reads it.

The rest of the review is Lens 3 and Lens 4 of [CRITIC_RUBRIC.md](../launch-video/CRITIC_RUBRIC.md).
