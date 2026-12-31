# Design

Node 22 standard library only. No AI call, no network. Writes only inside the `--game` folder.

## Files

| File | What |
|---|---|
| `server.mjs` | stdio MCP server; loads every `tools/*.mjs` by itself |
| `lib/ctx.mjs` `lib/paths.mjs` `lib/state.mjs` | what a tool gets, safe paths, state.json |
| `lib/records.mjs` | marks, proof, yes, complaints |
| `lib/lock.mjs` `lib/project.mjs` | one writer at a time; where the Godot project is (`godot/` in the game) |
| `lib/steps.mjs` `steps.json` | the steps as data |
| `lib/plan.mjs` | the questions, GAME.md and ROOMS.md |
| `lib/road.mjs` | a runner's ROAD.md: road pieces and speed stages, and their checks |
| `lib/board.mjs` `lib/board_page.mjs` `lib/own.mjs` | the owner's page; files replaced only while unedited |
| `lib/robot.mjs` `robot/*.gd` | the robot next_step puts into the game: it enters a room (`enter_room(n)`), plays it to film it, and tests every room |
| `docs/index.html` `docs/page/` | the public page, for GitHub Pages from the folder `docs`; loads nothing from other places (`docs/page/NOTICE.md`) |
| `lib/words.mjs` | text as people and Windows save it; what a claim nobody can check sounds like |
| `lib/tidy.mjs` | what of the films stays on the disk and in git |
| `tools/*.mjs` | the eleven tools |
| `player_log.gd` | the play log script for a Godot 4 game |
| `connect.mjs` `lib/connect_apps.mjs` `lib/connect_get.mjs` | puts the four studios into an app's settings |
| `lib/update.mjs` | `connect.mjs update`: fast forward only, a clean folder on its own branch, nothing removed |

Each tool has its own test file, `tests/<tool>.test.mjs`. `tests/end_to_end.test.mjs` plays a whole game through
the server, `tests/joins.test.mjs` holds the faults found between the parts, `tests/mend.test.mjs` and
`tests/guards.test.mjs` those found by attacking it. `tests/real_godot.test.mjs` runs the real Remi Studio with the
entries connect writes (set `NERIN_GODOT` to Godot 4.7).

## A tool

```js
export default {
  name: "hand_in",                  // the file's name
  description: "...",               // short: description plus property descriptions at most 600 characters
  inputSchema: { type: "object", properties: {} },
  run(args, ctx) { return "text"; } // or { text, isError: true }; may be async; throw an Error to say what is wrong
};
```
Check every argument yourself: the server only makes sure `args` is an object.

## ctx

| | |
|---|---|
| `ctx.game` | real path of the game folder |
| `ctx.path(rel)` | safe absolute path; throws on "..", signs and control letters, links that lead out. Use it for EVERY file |
| `ctx.readText(rel, max)` | the text, or null |
| `ctx.writeNew(rel, text)` | writes a new file; false if one is there (never replaced) |
| `ctx.writeOwn(rel, text)` | replaces a file the Director makes itself, only in `director/` |
| `ctx.read()` | the state, to look at |
| `ctx.change(fn)` | `fn(state)` changes it, then it is saved whole; a throw saves nothing. Do not nest, do not await inside |
| `ctx.sameGame(then)` | is the game still what it was at `then`, a value of `ctx.commit()`? Also after it was only committed |
| `ctx.commit(arriving)` | which game this is: the newest git commit (commits that touch nothing of the game are passed over), then `~` and a digest of what is not committed (`lib/changes.mjs`). Without git, a digest of the Godot project's files. `arriving`: proof files being handed in now |
| `ctx.now()` | time as ISO text |

Binary files: `fs.readFileSync(ctx.path(rel))`.

## The state (director/state.json)

```
{ "version": 1,
  "idea":    { title, hero, tool, world, feeling, style, kind, dimension, jobs[], foes[], boss, ending, rooms[] },
  "written": { "director/GAME.md": sha256 },          what start_game wrote
  "plan":    null | { passedAt, hash, rooms },        check_plan
  "step":    null | "hero",                           the open step, set by next_step
  "opened":  { "hero": time },                        when each step was first given
  "done":    [ { id, at } ],                          only next_step adds
  "proof":   [ { step, at, by, commit, failed, files: [ { path, type, bytes, sha256 } ] } ],
  "marks":   [ { step, at, judge, proof, marks: { hero: 8 }, note } ],
  "says":    [ { id, at, words, kind, about, closed } ],
  "numbers": [], "lessons": [] }
```
One server does one call at a time, and `ctx.change` takes `director/state.lock`, so two apps lose nothing.
An entry of the wrong shape counts as a damaged file. `idea.suggested` lists the fields the AI only suggested.
A mark also holds `commit` and `sameGame` (better than a low mark with the same commit: only the film changed).

## The contract of each tool

**hand_in** `{ files: [rel], test_output, by }` (files, test_output or both)
- `test_output` is the pasted text of a test run. It is written to `director/proof/` under a new name and read like
  any test file. It is never a picture or a film.
- A file from a folder with `.gdignore` or from `shots/`, and any `film.png`, is copied to `director/proof/` and the copy is the
  proof, because filming again writes over it. Of one step the first and the newest copy stay (`dropOld`); the records keep every
  fingerprint. `director/.gitignore` keeps copies, `judge-view/` and `page/` out of git, unless the person has one of their own.
- In the sound step a film without a sound track is said. The step then waits for the person's yes.
- Refuse when `state.step` is null (say: call next_step).
- Each file: `ctx.path`, a real file, not empty, modified after `state.opened[state.step]` (allow 2 seconds; in the steps phone and players it is only said, those files come from other devices).
  `type = fileType(rel)` (records.mjs; `film.png`, the frame sheet of Remi Studio, is a film); refuse null. `sha256 = sha256(bytes)`.
- A test file passes only with a line `All green: n, m checks` (n, m above 0) or `RESULT: PASS`, and no line that
  starts with `not ok`, `FAIL` or `RED`; else `failed: true`. Colour codes and UTF-16 are read.
- After a low mark, a file made before that mark is refused.
- Push `{ step: state.step, at, by, commit: ctx.commit(files), failed, files }`. All files of one step go in ONE call,
  because only the newest entry of a step counts. `by` is the name of whoever built it.

**judge** `{}`
- Takes the open step, `latestProof`, and refuses when there is none or `proofProblem` is not null.
- Gives a brief for a judge who did not build it: copies with plain names in `director/judge-view/`, the feeling
  (as GAME.md says it now, quoted, at most 80 letters), and the questions for the step's `marks` (`stepList(state)` row; names and words in `MARKS`;
  a `fix-` step has none). Never the builder's words, names, notes or the person's words.

**save_mark** `{ judge, marks: { hero: 8, ... }, note }`
- Refuse an empty judge name, and a name equal to or holding the proof's `by` (ignore case and spaces). Say that code cannot
  know who really judged. Marks are numbers 0 to 10, names from `MARKS`.
- Push `{ step: state.step, at, judge, proof: proofKey(latestProof(...)), marks, note }`. A mark counts only for
  that exact proof. A proof with no new picture or film is refused. next_step does the rest: the weakest counts, under 7 it says to mend, twice less than 0.3
  better it says to try two other ideas.

**person_says** `{ words, kind: "yes" | "no" | "complaint" | "note", about }`
- `words` word for word, never tidied; refuse empty. `about` defaults to `state.step`.
- Push `{ id: state.says.length + 1, at, words, kind, about, closed: null }`. Also write the log
  `director/PERSON.md` from the state, newest on top (`ctx.writeOwn`).
- The description and the answer tell the AI: never write a yes the person did not say.
- next_step does the rest: a yes counts only if it is the last yes or no about the step and newer than its proof;
  an open complaint becomes the step `fix-<id>` and is closed by proof handed in after it.

**player_numbers** `{ files: [rel] }`
- Log lines: `{"run": "...", "room": "...", "event": "...", "seconds": 12.5}`. Skip and count bad lines.
  Say in plain words where players fall, stop and how long they play, and on how many runs it stands.
- The GDScript is copied into the game with `ctx.writeNew`; it writes only on the device: no name, no sending.

**make_page** `{}`
- First call: writes `director/page.json` (`starter` in `lib/page.mjs`). Later calls check it: `lib/page.mjs` (words, pictures, age, AI, licences),
  `lib/build.mjs` (the web build, its number, is it older than the game), `director/phone/phone.json` (written by `phone.mjs`, for that very build).
- Nothing missing: lays the package in `director/page` (`lib/zip.mjs`, no package needed) and `CHECK.txt`, which is the proof of the step.
  One thing missing: no package, and an old `CHECK.txt` goes. Never a network call. docs/publishing.md.
- `phone.mjs` and `trailer.mjs` are programs of their own, never loaded by the server. The first drives a browser of this computer over 127.0.0.1,
  the second calls ffmpeg (`lib/cut.mjs` holds the sums: beats to frames, order, the beat of music). docs/trailers.md.

**learn** `{ step, lesson, measure, before, after }`
- Keep only with proof: two marks, or two sets of numbers read at two commits of the game, for a step that was built. Add to `state.lessons` and `director/LESSONS.md`.
  Proposes only; never changes `steps.json`.

**show_board** `{}`
- `director/board.html` with `ctx.writeOwn`: no script or file from outside, readable on a phone. Idea, steps
  (`stepList(state)`, `state.done`, `state.step`), newest pictures, marks, what waits for the person. Escape all text.
  Pictures as `data:` URLs or relative paths after `ctx.path`. Also return a short text.

**plan**: passed by a PASS of check_plan AND the person's yes about `plan`, said after that PASS.

**connect.mjs**: it starts this server with `node <folder>/server.mjs --game <game>`.
The other servers: skills `mcp/server.mjs --game <game>/godot` (the game folder if `project.godot` is there), Comet Kit `mcp/server.mjs --out <folder in the game>`,
Remi `tools/godot/server.mjs` with `REMI_GAMES` = the game and `GODOT_PROJECT` = that same project folder.
A person's own entry of a studio is changed only if it holds nothing private, and `off` brings it back.

## Steps

`steps.json`: one row per step (`id, title, what, why, studio, use, read, done, proof, marks, yes, check`).
`variants` by kind or `2d`/`3d` (a step can have its own): `own: true` is a whole new step. Else `read` is added, `use` replaces that studio's list, `add` is added to `what`,
anything else replaces. `repeat: "rooms"` becomes one row for every two rooms between room 1 and the boss room, `"pieces"` one for
every two road pieces after the first.
Remi's 3D starter and endless run wait on a title screen, so there `look op=scene` (and, in them, `look op=move`)
becomes pictures of the running game: game op=start, input, step, shot or strip.
`mend` is used when the weakest mark is under 7, `two` when two rounds gained under 0.3, `fix` for a complaint.
`tests/real_tools.test.mjs` checks every named tool and skill against the three real servers
(set `NERIN_SKILLS`, `NERIN_COMET`, `NERIN_REMI` to their folders).
