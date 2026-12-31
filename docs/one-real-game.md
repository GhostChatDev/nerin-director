# One real game, made with the Director

*Ilka and the Torn Sky*: a small sky mender with a giant needle. Every moth she beats comes undone, and its thread
becomes the bridge she needs. Made with Godot 4.7.2 on Linux, through the Director's own steps, with Remi Studio,
Comet Kit and Ghost Game Skills. The game lives outside this repository; here is a small proof of it.

![Room 1](one-real-game/room-1.png)

**Every yes and every mark below is SIMULATED.** No person played or judged. The marks were given by a second AI that
did not build the game and saw only the pictures and films. It was never told which mark was wanted.

## Where it stands
| Step | Marks, first to last (of 100) | State |
|---|---|---|
| Idea, plan | none | passed, yes SIMULATED |
| Gray boxes | weight 60 to 70, hits 70 to 70 | passed |
| Hero | clear 70 to 90, own idea 60 to 90 | passed, yes SIMULATED |
| Room 1 | hero 90, weight 70 to 90, hits 80 to 90, place 70 to 90, fair 70 to 90, own 80 to 90 | passed, yes SIMULATED |
| Look | place 90, fits together 80 to 90 | passed |
| Rooms 2 and 3 | weight 70 to 90, hits 70 to 90, place 80 to 90, fair 60 to 90 | passed |
| Boss | hero 80 to 90, weight 80 to 90, hits 80 to 90, place 80 to 90, fair 70 to 90, own 90 | passed, yes SIMULATED |
| Sound | none | passed; measured, heard by nobody |
| Robot test | 3193 checks, none failed | passed; a robot also plays all four rooms from the title in one go |
| Phone | none | passed in a phone-sized browser with two touches at once, yes SIMULATED |
| Players | none | passed with three logs of a robot, SIMULATED |
| Its page | list READY, package made, nothing uploaded | passed, yes SIMULATED |

**Finished: 13 of 13 steps.** Four rooms, a boss with three attacks, an ending, four tunes, a web build, a page ready to go up
([publishing.md](publishing.md)) and a trailer of 22 seconds ([trailers.md](trailers.md): hook 70 to 90, clear 80 to 90, own idea 80 to 90, words 70 to 90,
end 80 to 90, all SIMULATED).

![Rooms 2, 3 and the boss room, and the end](one-real-game/rooms-2-to-4.png)
![The boss, played by a test robot, two pictures a second](one-real-game/boss-film.jpg)
![In a phone-sized browser](one-real-game/phone.png)

## What broke in the Director, and was mended
1. `add_feel_tricks` changes the game, but was printed after the film and the test run: the proof was of another game.
   Now it comes right after the game is made.
2. A mend of weight or hits printed the film before the words "make your change", and two still pictures that show no
   movement. Now the change comes first, and the film is laid over the old one (`pair.png`).
3. The judge's brief did not say how to read a film that is a sheet of cells. The judge took the still cells before the
   button press for a slow start, and marked it down. Now the brief says it.
4. The 2D hero step showed the judge only a flat drawing, never the hero in the running game. Now it asks for both.
5. New proof left the judge's copies of the old proof in place. When the new proof was refused, a judge was shown the
   pictures of the day before (and noticed it). Now new proof takes the old copies away.
6. Only a file named exactly `film.png` counted as a film. A boss fight needs more than one sheet. Now `film-1.png`,
   `film-2.png` and so on count too.
7. The play log script used `Crypto`, which small web builds leave out. With the log switched on, the web build stopped
   at its start. The tests in Godot itself saw nothing; only starting the web build showed it. Now it uses plain chance, and the
   last step starts the newest web build once more.

## Mended after the game was finished (tests/four_faults.test.mjs)
- The boss step filmed the hero's own combo. Now the Director's robot goes into the room and plays it, and that is filmed:
  in a copy of this game the sheet shows the Ragmother's warning, the block and the answer. Also for every new room.
- The sound step passed with nobody listening. Now it waits for the person's yes after the film, and a film without a
  sound track is told at once.
- The robot knew only the first room. Now the Director puts `tests/test_every_room.gd` into the game, and the robot step
  passes only when it got through every room of the plan. In the copy: four rooms, 11 seconds, all won. Asked of the
  game: `enter_room(n)`, and hands of its own (`tests/bot_4.gd`) where a room needs them.
- Films filled the folder. Of all tries of a step the first and the newest film stay, and git leaves films out
  (`director/.gitignore`). A copy of this game's records went from 247 to 117 MB on the disk, and from 234 to 1.5 MB in git.
  What git holds already stays in it. A film is then only on your own disk.

## Found in other studios, not changed there
- Remi Studio has no LICENSE file, and its kit goes into every game made with it. Its owner should choose one.
- Remi Studio, `game/arm.gd`: a long weapon is turned by up to 120 degrees so that it does not dip into the ground. With
  something hanging from it, it spins in the middle of a blow.
- Remi Studio, `tools/pictures/arms.py` bakes all 14 weapons on one processor: about 3 minutes for a change of one.
- Remi Studio, side-action: the drawn hero in `art/` is not the one `game/hero_body.gd` describes until it is baked again.
- `look scene` and `test run` are as the Director prints them; the whole test run takes about 90 seconds in one piece.

## Not checked
Real players, a real phone, a Mac, whether it is fun, and how it sounds. A robot plays the films.
