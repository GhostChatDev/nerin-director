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

## Known in the Director, not mended
- The boss step still prints a film of the hero's combo; only a note says to film the boss instead.
- The sound step asks that somebody heard every sound, but nothing asks for that yes.
- The robot step prints Remi Studio's `test playtest`, which knows only the first room. This game brought a robot of its
  own for the others.
- Every film handed in is copied into the records. With the records in git, this small game's folder grew to 220 MB.

## Found in other studios, not changed there
- Remi Studio has no LICENSE file, and its kit goes into every game made with it. Its owner should choose one.
- Remi Studio, `game/arm.gd`: a long weapon is turned by up to 120 degrees so that it does not dip into the ground. With
  something hanging from it, it spins in the middle of a blow.
- Remi Studio, `tools/pictures/arms.py` bakes all 14 weapons on one processor: about 3 minutes for a change of one.
- Remi Studio, side-action: the drawn hero in `art/` is not the one `game/hero_body.gd` describes until it is baked again.
- `look scene` and `test run` are as the Director prints them; the whole test run takes about 90 seconds in one piece.

## Not checked
Real players, a real phone, a Mac, whether it is fun, and how it sounds. A robot plays the films.
