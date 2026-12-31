# A short trailer from the films of your own game

`node trailer.mjs --game FOLDER`. It needs [ffmpeg](https://ffmpeg.org), which is free, and nothing else. It sends nothing anywhere.

![A picture for every half second of the trailer made here](publishing/trailer.jpg)

1. The first time it writes `director/trailer.json`, the list of shots. Fill it in: which film, from which second, how many
   **beats** long, what kind of shot, few words or none.
2. Call it again. Every cut falls on a beat of the music, the music steps back for each hit, the name stands at the end.
3. It measures what came out (length, first picture, cuts one hardly sees) and lays a picture for every half second beside it.
   `--tall` makes a second one for phones, 9:16.

## The order that works
| When | What |
|---|---|
| first second | the best blow of the game. No logo, no black |
| before second 8 | the shot of kind `special`: what only this game has. A little longer, with words |
| then | two places, each with its own colour |
| then | the large foe, quiet first |
| last third | the quickest cuts, then the last blow |
| end | the name, 2 to 4 seconds |

It never writes over a film it did not make itself, and the old trailer stays until the new one is ready.
Film the game without its own music, or two tunes play at once. Only real play: nothing made prettier than the game is.
`bpm: "auto"` hears the beat from the music. It can take the half or the double of it: listen once.

## Music
Yours, or one whose licence allows adverts. The trailer here has a tune written for the game.

## What was learned, and what is not used
- The order of the shots, the reading time of words: the skill `trailer-and-store-pictures` of Ghost Game Skills.
- [Remotion](https://github.com/remotion-dev/remotion) makes films from code and is good. **Its licence is no free one for everybody**: read on 2026-12-31, it is
  free for persons, non-profits and companies of up to 3 people; larger companies have to buy a licence. So it is **not a part of
  the Director**, and nobody who uses the Director needs it. Its skills repository had no licence file on that day, so nothing was taken from
  it, no text and no code. One idea is common to both: a film is a list of shots with lengths in frames.

## Not checked
Whether people like the trailer, and how it sounds: it was measured, nobody listened. ffmpeg 6.1 on Linux only.
