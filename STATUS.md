# Status

## Built
- One local MCP server with eleven tools: start_game, check_plan, next_step, hand_in, judge, save_mark, person_says,
  player_numbers, make_page, learn, show_board. Code only: no AI call, no network, no packages.
- studio.mjs: the same eleven tools as one plain command, for Ghost Code and every agent with a terminal. SKILL.md tells it the way.
- connect.mjs puts all four studios into claude-code, claude-desktop, cursor or vscode, and takes them out again.
  connect update brings the fetched studios up to date, by fast forward only. A linked Node is written as the link.
  For ghost-code it writes director/STUDIOS.md; next_step in a terminal prints whole command lines.
- Thirteen or more steps from idea to the page of the game, each passed only with proof, marks and your yes where needed.
- The owner's page: director/board.html. A play log script for Godot 4.
- An endless runner plans road pieces, speed stages and what ends a run (director/ROAD.md), and is marked for feeling.
- In 3D and in a runner, every picture and film is of the run, past the title screen.
- New rooms and the boss are filmed where they are, by a robot that plays them, and it has to get through every room.
- The sound step waits for a person who listened. Films stay out of git, and old tries go from the disk.
- The last step gets the page for itch.io or the web ready (docs/publishing.md). phone.mjs starts the web build once.
  trailer.mjs cuts films of the game into a short trailer on the beat of its music, with ffmpeg only (docs/trailers.md).

## Two scans for bugs and false alarms (2026-12-31)
- tests/false_alarms.test.mjs and tests/second_scan.test.mjs hold what was found: about 20 right and normal things that were refused
  or called old (photos of an iPhone, titles in other scripts, ordinary names, line ends of Windows, files of the Finder), and
  the bugs: the robot asked for rooms that were not built yet, a trailer could be written over a film, two programs could write
  at once after a crash, connecting again threw away a person's settings.
- Windows and Mac were thought through and imitated on Linux, not tried.

## Tried by five AIs that had never seen it (2026-12-31)
Each got SKILL.md, an empty folder and the same task, and came as far as the first room. The marks are SIMULATED (an AI, no person), of 100.
What each tripped over was mended before the next; what the fifth found is mended too, and nobody marked it after that.

| | 1st | 2nd | 3rd | 4th | 5th |
|---|---|---|---|---|---|
| clear: what to do next | 72 | 80 | 84 | 84 | 82 |
| right: is it true | 74 | 78 | 76 | 86 | 86 |
| fair: refuses only what is wrong | 80 | 90 | 84 | 87 | 92 |
| safe: records, files, words | 85 | 86 | 82 | 90 | 87 |
| texts | 70 | 74 | 82 | 80 | 80 |

Then eight more, two at a time, one with a 2D and one with a 3D game (31 December 2026 and 1 January 2027). Average of the two, SIMULATED too:

| | round 1 | round 2 | round 3 | round 4 |
|---|---|---|---|---|
| clear | 85 | 85 | 88 | 87 |
| right | 82 | 84 | 86 | 82 |
| fair | 91 | 93 | 90 | 87 |
| safe | 90 | 88 | 90 | 87 |
| texts | 83 | 83 | 84 | 82 |

The owner settled for round 3. One and the same mark moves by up to 9 points between two testers, so a small step up or down says nothing.
What rounds 3 and 4 found is mended too, and nobody marked it after that. tests/numbered.test.mjs holds these mends.

tests/first_user.test.mjs holds what was mended.

## One real game
- docs/one-real-game.md: a small whole game through every step, what broke in the Director and was mended, what was not checked.

## Tried
- `npm test`: about 360 small tests. Those that need Godot, ffmpeg or the other studios skip themselves where these are not there.
- A real run with Godot 4.7 on Linux: Remi Studio made the game in godot/, the feel tricks went in, its tests were
  green, a film frame sheet was handed in and judged, and the board was made.

## A whole game, walked (tests/whole_game.test.mjs)
A ninja who saves the lanterns of a village, from an empty folder to a web build for a phone, with the real Comet Kit,
Remi Studio, Ghost Game Skills and Godot 4.7.2 on Linux. Every yes, mark and player number was SIMULATED.
- Terminal only, printed commands unchanged: 2D all 13 steps (web build 39 MB), 3D all 13 steps (40 MB), on 2026-12-31.
- MCP with the four servers: the first five steps, 2D and 3D. The sixth is given.
- The changes to the game are few and small. One stretch of ledge or one lantern stands for "one more room".
- Both web builds started in Chromium at 390 x 844 and took a key, with no error.
- Run it: NERIN_WHOLE=1 node --test tests/whole_game.test.mjs, about 22 minutes. In parts: see the top of the file.

Found and mended here: 2D pictures and moving films showed the title screen; the phone and players steps printed the
yes before the proof, so they never passed; a long terminal answer could be cut inside a command; the 3D hero step
did not say over MCP to move Remi's starter hero aside; an empty heading; one move's film passed for rooms and boss.

Found in other studios, not changed:
- Remi Studio, 3D web build on a phone held upright (project export preset=Web to=build/index.html, 390 x 844): the
  title and a button are cut at both sides. The 2D build is a small band in the middle of the screen.
- Remi Studio has no tool that moves or removes a file, so an MCP app without a file tool stops at the 3D hero.
- Comet Kit make_hero leaves out words it does not know (lantern, hood): it says so only under "unknown".
- Remi Studio test playtest times=20 plays 25 rounds, and the 2D starter came out "TOO EASY".

Not proven:
- Whether a game is good. No judge looked; the marks were made up and say so.
- No real person, phone, Mac, Ghost Code task or AI app. A test script did the maker's work, not a model.
- Only the kinds action (2D) and adventure (3D). Runner, castle, duel, run-shoot and rhythm were not walked.
- The robot that goes through every room is a machine: it shows that a room can be finished, not that it is fair or fun.
  It was tried in all six starters the Director uses and in a copy of a game with four rooms and a boss. Not in a runner.
- Over MCP past step five.
- The walk needs Godot's web export template. Without it the two terminal walks are skipped.

## Weak
- Code cannot know who really judged, whether a yes was really said, or whether a picture shows this game.
- Proof goes stale when the game changes, committed or not. Not a change: committing the very same game, changing something and
  changing it back, and what is not the game: everything beside the Godot project, notes (`.md`), films, logs, hidden files,
  what Godot, Windows and editors write by themselves, `film.png` and `shots/`. So a rule that only stands in a `.md` file is not seen.
- What `.gitignore` hides is not seen either (without git: folders with `.gdignore`).
- A new file inside the Godot project after `hand_in` makes the proof stale, so hand in last.
- A film that comes out byte for byte the same after an unrelated change cannot be marked a second time.
- The hero step asks for designs labelled A, B, C. Code does not check that the labels are there.
- Only a runner has a mark for the feeling. In the other kinds only the plan step asks about it.
- Gray boxes start from Remi Studio's drawn stand-in hero, not from plain boxes.
- The art styles offered are the two Comet Kit can draw. Another style is warned about, with no tool for it.
- connect update moves only the studios connect fetched, not the Director itself (git pull). Its settings hold full paths of one computer; do not commit them or their .bak.
- One project folder per game: godot/ inside the game folder.

## Not checked
- Ghost Code has not used studio.mjs in a real task yet.
- No real AI app has loaded the four. Nothing was tried on a Mac, iPhone or iPad.
- No download from GitHub was done. This repository has to be pushed, and the other three have to be there.
- Past the walk above, no whole game was built with it.
- Windows was not tried.
