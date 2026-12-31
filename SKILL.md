---
name: nerin-director
description: Leads the making of a game from one idea to players - plan, one step at a time, proof, marks from a judge, the person's yes. Use when the person wants a new game, a boss, a level, or asks what the next step of their game is.
---
# Make a game with Nerin Director
Run it from the game's folder. STUDIO is the folder this file is in; it may be read-only.

0. Once per computer: `node STUDIO/connect.mjs ghost-code --game GAME --write` fetches the other studios
   and writes `director/STUDIOS.md`, the command of each one. Already have them? Add `--from FOLDER`.
1. `node STUDIO/studio.mjs next_step` says the one thing to do now, with the command line of every tool it names.
   Do only that step.
2. New game: ask the person who the hero is, what they use, the world, the feeling. Then
   `node STUDIO/studio.mjs start_game @idea.json` and `node STUDIO/studio.mjs check_plan`.
3. Build the step with the other studios: Ghost Game Skills (how), Comet Kit (art, sound), Remi Studio (the game).
4. Commit the game, make a picture or film, then `hand_in`. Look at it yourself first. For a test run you may
   paste its text as `test_output`.
5. `judge` writes a brief. Someone who did not build it reads it, looks, and gives the marks with `save_mark`.
   No second agent here? Then ask the person for the marks. Never mark your own work.
6. Under 7: mend the weakest thing, film again. 7 or more: `next_step`.
7. Write a yes with `person_says` only when the person really wrote it, in their own words.
8. The last step gets the page ready (`phone.mjs`, `make_page`). Never upload, never make an account: the person does that.
   Never answer for them what is in the game or where AI was used.
9. After every step commit `director/` too, and show the person `director/board.html`.

`node STUDIO/studio.mjs` lists all tools, `node STUDIO/studio.mjs help TOOL` says what one takes.
A failed try is normal: read what it said, change one thing, try again. Never weaken a test to pass.
