# The study: 13 films

Every video on the Instagram account [@itswylvo](https://www.instagram.com/itswylvo) on 27 December 2026: 19 posts, which are 11 films and 8 posts where the maker explains one of them. Two more films, Watch and Freebuff, are only on the maker's website. 13 films, 5.9 minutes in total. This page keeps facts and judgement in our own words. It holds no footage, scripts, lyrics or logos, and nothing here may be rebuilt as it was: the ideas belong to the films, the method is free.

## How it was done

- **Picture:** every frame of every film was put on contact sheets and looked at. Moves were measured on strips of single frames, and curves were fitted to the positions.
- **Sound:** loudness, bands, onsets and stereo width over time; tempo and beat grid with `song-sheet.mjs`; words with Whisper; songs by fingerprint. For the first film the song was also split into voice, drums, bass and the rest.
- **The method was checked** against made-up kicks at known times: tempo within 0.02 BPM, first beat within 5 ms. An earlier version read beats 15 ms too early, and its results were thrown away. In real, dense songs two ways of finding the beat differ by up to about 15 ms, so "on the beat" and "10 ms early" can't be told apart there.
- **Limits:** nobody listened. What a sound *is* stays a guess. It is one maker's work: 11 spec ads, a parody and a film of their own. A company could not publish them as they are, because of the songs, the people and the brands in them.

## The films

| Film | s | Clock | What product, picture and sound share |
|---|---|---|---|
| **General Translation** | 29.7 | Song, 121.3 BPM ("Around the World") | A text cursor translates the first line of code everybody writes. The title of the song is the promise |
| **Astra** (ChatGPT) | 27.9 | Song, 86.0 | A musician drops a song on the prompt box. It is the song you hear, and the screen shows its real tempo |
| **Watch** (Apple Watch) | 20.0 | Song, about 120 | Three rings on the watch, three chapters, one word each. Then the rings close and the watch is built around them |
| **Dub** | 26.0 | Song, 154 (felt as 77) | One link goes through a club night: ticket, code, record, poster, sale. Black and white until the first sale |
| **Color** | 25.5 | Song, 80, and two voices | An assistant with no screen is shown through what its answers cause. The last joke builds the last picture |
| **each::labs** | 26.4 | Song, 132 | The product survives a failing provider. The song breaks down and comes back at the same moments |
| **Freebuff** | 29.5 | Song, 130, and a voice | It waits for a price to drop. The price drops on the drop of the song |
| **Shazam** | 14.3 | Song, 140 | One record is a letter, the button, the wave, the album and the logo. The song it finds is the song that plays |
| **Pangram** | 30.7 | Voice, big changes on 125 BPM | It asks which part of this video is made by AI, and answers with footage you have just seen |
| **Liftoff** (TwelveLabs) | 25.4 | Voice | A rocket is on screen for three frames. Nobody finds it by looking, the product finds it by a description |
| **Tapstitch** | 28.0 | Voice | "100" loses its zeros. The 1 becomes one hoodie, one thread, and the logo |
| **The End** (parody) | 45.0 | Voice | The product is a full stop, so every demo ends something. One small rectangle does every ending |
| **Enough** (own film) | 27.5 | Voice | How long until you care about a potato? The answer is the running time |

## What the numbers say

**Length.** Astra is exactly 10 bars, Freebuff exactly 16, Shazam 8 bars and a short silence, each::labs 14 and a half. The drop of Freebuff is on bar 9, the middle.

**Landing.** General Translation: all 61 timed moments, large and small, against half beats. The typical one is 27 ms early, almost a frame. 29 of the 61 are between 15 and 55 ms early, where chance would put 10, and only 6 are as much late. Shazam, Astra, Pangram, Freebuff and each::labs sit on the beat itself: 73 listed events, typical distance 11 to 15 ms, 69 of them within one frame. Those 73 were picked because they looked tied to the music, so the count flatters them. In every film it is the end or the fastest frame of a move that sits on the beat, not its start.

**Shazam** follows the kick, not the beat: 13 events fall on 13 of the 16 kicks, and the kicks are on beats 1, 2½, 4 and 6 of every eight.

**Text on a voice.** 0 to 1 frame before the word in The End, Liftoff and Tapstitch. Up to 12 frames early in Color. The one clear miss, 130 ms late, was easy to see.

**Silence.** 0.07 s when a word is deleted, 0.35 s before a price, 0.3 s before an answer, 0.62 s before a reply, 0.57 s after the last beat.

**How General Translation uses its song.** One stretch, no cuts. For 7 s it is thin and narrow under a narrator. A sound rises for 0.8 s. At 7.92 s the full song comes in and the scene opens at the same frame. Ten greetings follow, four for 2 beats each, two for 1 beat, four for half a beat, and most of them are also spoken, so they sound like part of the track. Then three short sentences with gaps between them, and the name at the end. The version on the maker's website holds the logo 0.6 s longer than the one on Instagram. The rest is the same.

**Loudness.** Every copy from Instagram measures -14 LUFS, and six of the maker's own files -16. So the level of a film saved from a social app says nothing about its mix, and neither do its peaks.

**Speed of moves.** Leaving or taking over: 4 to 9 frames, only accelerating. Arriving: 4 to 7, only braking. From place to place: 11 to 17, at most 24. One move measured frame by frame fits `bezier(0.6, 0, 0.15, 0.9)` with an error of 0.6%.

## Where a product's film needs more

These are strong films, made to show a maker's work on Instagram. Measured against this studio's rules for a company's own launch video:

| | Films |
|---|---|
| Labels too small for a phone | 10 of 13 |
| One effect repeated until it means nothing | 7 |
| No address at the end | 7, and 4 more show it for less than 1.6 s |
| Part of the argument is only spoken | 4 |
| Product later than 3 s | at least 4 |

So borrow how they are thought out and timed, and keep the studio's rules for size, muted viewing and the end card.

## Seen, not built

Ideas worth a part of their own when a film needs them: a wheel of cards that slows to one answer, letters that each have their own look and then calm down, a picture that breaks into tiles and comes back as another, a grid of four pictures that swap faster and faster and end as one, a screen that switches off like an old TV, words that do what they say, a counter that runs out of its own scale.
