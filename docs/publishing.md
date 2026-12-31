# The page of a finished game

The last step, *Get its page ready*. It ends at a finished folder on your computer. **The Director never uploads and never
makes an account. You press the last button.**

![The list picture of the game made here](publishing/cover.jpg)

## What happens
1. The web build is made again, from the game as it is now.
2. `node phone.mjs --game FOLDER` starts that build once, in a window as big as a phone, wide and tall, and taps it.
   It needs a Chrome, Chromium or Edge on this computer, and nothing else. Its pictures are in `director/phone`.
3. `make_page` writes `director/page.json`, a list to fill in. Only you answer what is in the game and where AI was used.
4. `make_page` again: it checks the list and says OK, MISSING or LOOK for each line.
5. Nothing missing? Then `director/page` holds the package: `game.zip`, the pictures, `PAGE.md` (the words to copy),
   `CREDITS.txt` (also inside the zip) and `LAST-STEPS.md`, which says what to press on itch.io or on your own web space.

## What it checks
| Line | What stops it |
|---|---|
| Words | no name, no sentence, a text with holes, an email address in it |
| Controls | nothing says which key does what |
| Pictures | list picture not 630 x 500 or larger in that shape; fewer than 3 or more than 8 pictures; two the same |
| Age | one of 11 questions has no answer. This is no rating: each site asks its own questions |
| AI | no answer. itch.io asks it |
| Licences, credits | nobody named; Godot not named (its licence asks for it, and its words go into the zip) |
| Build | no `index.html` on top; a file it asks for is not there; more than itch.io takes |
| Newest build | something in the game was changed after the build |
| Phone check | nobody started this very build, or it showed an error, an empty picture, or did not answer a tap |

LOOK is for you: a claim nobody can check ("best"), no words about phones, a licence file the list does not name, a build
over 60 MB, answers marked SIMULATED.

## Why the last two lines are there
The first game made with the Director passed every test and still stopped at its start in the browser: a script used
something that small web builds leave out, and the build had been started only before that script came in.
`phone.mjs` finds exactly that build, and says why.

## Where the numbers come from
- itch.io: 1,000 files, 500 MB in all, 200 MB one file, 240 letters a name: from the skill `itch-publish` of Ghost Game Skills,
  read there on 2026-11-30. 630 x 500 for the list picture: from posts of itch.io users, December 2026.
  itch.io's own pages could not be opened from here, so **look at the site on the day**. The numbers are in `lib/build.mjs` and `lib/page.mjs`.

## What was learned from others
From [OpenGame](https://github.com/nexu-io/opengame) by nexu-io (Apache License 2.0, read on 2026-12-31), its guides for game portals: say every
rule of a store with the day it was read; start page on top and only paths beside it; keep helpers of the maker's computer out of the
package; never weaken a check to get through; say which checks did not run. The method only: no text and no code was copied.

## Not checked
Nothing was uploaded: whether itch.io takes the zip was not tried. `phone.mjs` ran on Linux only, and a window is not a phone.
