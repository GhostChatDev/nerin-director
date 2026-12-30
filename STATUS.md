# Status

## Built
- One local MCP server with ten tools: start_game, check_plan, next_step, hand_in, judge, save_mark, person_says,
  player_numbers, learn, show_board. Code only: no AI call, no network, no packages.
- studio.mjs: the same ten tools as one plain command, for Ghost Code and every agent with a terminal. SKILL.md tells it the way.
- connect.mjs puts all four studios into claude-code, claude-desktop, cursor or vscode, and takes them out again.
  connect update brings the fetched studios up to date, by fast forward only. A linked Node is written as the link.
  For ghost-code it writes director/STUDIOS.md; next_step in a terminal prints whole command lines.
- Twelve or more steps from idea to players, each passed only with proof, marks and your yes where needed.
- The owner's page: director/board.html. A play log script for Godot 4.
- An endless runner plans road pieces, speed stages and what ends a run (director/ROAD.md), and is marked for feeling.
- In 3D and in a runner, every picture and film is of the run, past the title screen.

## Tried
- 133 tests: 132 pass, 1 skipped. The skipped one needs Godot 4.7 (NERIN_GODOT). It passed when run.
- A real run with Godot 4.7 on Linux: Remi Studio made the game in godot/, the feel tricks went in, its tests were
  green, a film frame sheet was handed in and judged, and the board was made.

## Weak
- Code cannot know who really judged, whether a yes was really said, or whether a picture shows this game.
- A change that is not committed makes proof stale. Not seen: `.import` and `.uid` files (Godot writes them), films,
  `.log` and `.jsonl` files, hidden files, and what `.gitignore` hides (without git: folders with `.gdignore`), `film.png`
  and the `shots/` folder of the Godot project.
- A new file in the game after `hand_in` (a saved screenshot, a new Comet design) makes the proof stale, so hand in last.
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
- No whole game was built with it. Past the hero step the flow ran only in tests with small stand-in files.
- Moving films (ffmpeg) through the Director, Windows, and 3D games were not tried with the real studios.
