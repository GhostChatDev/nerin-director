---
name: nerin-director
description: Leads the making of a Godot game from one idea to players - plan, one step at a time, proof, marks from a judge, the person's yes. Use when the person wants a new game, a boss, a level, a trailer or a page for their game, asks what the next step of their game is, or says that something in it feels wrong.
---
# Make a game with Nerin Director
Run it from the game's folder (`git init` there first; git may ask once for `git config user.name` and `user.email`). NERIN stands for the folder this file is in; it may be read-only.

## Once per computer
Also in a fresh clone of the game, because paths differ: `node NERIN/connect.mjs ghost-code --game . --write` fetches the other studios and writes `director/STUDIOS.md`,
the command of each one. Already have them? Add `--from skills=FOLDER`, `--from comet=FOLDER`, `--from remi=FOLDER`.

## The round, again and again
1. `node NERIN/studio.mjs next_step` says the one thing to do now, with the command line of every tool it names.
   Do only that step, its numbered parts in their order. `node director/go.mjs remi ...` is a short word for a studio on this game,
   and `node director/go.mjs film` takes the films and pictures of the step (`film show` prints its single commands; a mend may have `film before` and `film after`). `node director/go.mjs bake` paints what the step names.
2. Build with the other studios: Ghost Game Skills (how), Comet Kit (art, sound), Remi Studio (the game).
3. Look at your picture or film yourself and mend what is wrong. When it is good: commit the game, make the films and tests of
   it, and `hand_in` all files of the step in ONE call. A test run may be pasted as `test_output`.
4. `judge` writes a brief. Someone who did not build it reads it, looks, and gives the marks with `save_mark`.
   No second agent here? Then ask the person for the marks. Never mark your own work.
5. Under 7: mend the weakest thing, film again. 7 or more: `next_step`.
6. When `next_step` has given you a new step, show the person `director/board.html` (`show_board` makes it), then commit everything,
   `director/` too. Git keeps the plan, the words and the marks. The board and the films handed in stay only on this disk (they are big):
   to keep them, copy `director/proof/` somewhere safe.

## What the steps ask of you
- **New game:** ask the person who the hero is, what they use, the world, the feeling. Then
  `start_game @director/idea.json` and `check_plan`. What you made up goes into `suggested`.
- **New rooms and the boss:** give the game `func enter_room(n: int) -> void` in `game/main.gd` (1 is the first). The Director's
  robot goes into that room and plays it; that is what you film. A room that needs other hands gets `tests/bot_<n>.gd`.
- **The hero:** ask for the pick (A, B, C) before you paint it into the game, and for the yes when it is seen there.
- **Robots play it:** the robot has to get through every room (`test op=run words=every_room`), besides the whole test run.
- **Sound:** a film with a sound track, and the person has listened to it. You cannot hear it for them.
- **Phone and players:** only the person and real players can do these. Ask, and wait.
- **The page:** `phone.mjs`, `make_page`, and `trailer.mjs` if they want a trailer. Never upload, never make an account: the person
  does that. Never answer for them what is in the game or where AI was used.

## The person's words
- Anything that costs money or goes public needs their yes first.
- Write a yes with `person_says` only when the person really wrote it, in their own words, after they saw the proof.
- A no counts too: `next_step` says it again until something new is handed in.
- "I do not like the jump" is a complaint: keep it with `person_says` and `"kind":"complaint"`, word for word, and mend that before anything new.

## When it says no
| It says | Do |
|---|---|
| the proof no longer counts | the game changed after it. Make the pictures and tests again, then hand in. Only committing the same game is fine |
| older than this step, or than your last change | film and test again now; an old film shows an old game |
| shows a fail, or no passed run | hand in the whole text that `test op=run` printed. Fix the game, never the test |
| these files already have their marks | mend the game first; the same film is judged once |
| built it, so may not mark it | someone else judges, under their own name |

`node NERIN/studio.mjs` lists all tools, `node NERIN/studio.mjs help TOOL` says what one takes.
A failed try is normal: read what it said, change one thing, try again. Never weaken a test to pass. A test of the starter that only
knows the starter's own map may follow the plan the person agreed to: change what it expects, take nothing out, and say so.
A long input goes into a file: `TOOL @file.json` (Comet Kit and Ghost Game Skills take that too).
