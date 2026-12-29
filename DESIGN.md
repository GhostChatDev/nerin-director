# Design

Node 22 standard library only. No AI call, no network. Writes only inside the `--game` folder.

## Files

| File | What |
|---|---|
| `server.mjs` | stdio MCP server; loads every `tools/*.mjs` by itself |
| `lib/ctx.mjs` `lib/paths.mjs` `lib/state.mjs` | what a tool gets, safe paths, state.json |
| `lib/records.mjs` | marks, proof, yes, complaints |
| `lib/steps.mjs` `steps.json` | the steps as data |
| `lib/plan.mjs` | the questions, GAME.md and ROOMS.md |
| `lib/board.mjs` `lib/board_page.mjs` `lib/own.mjs` | the owner's page; files replaced only while unedited |
| `tools/*.mjs` | the ten tools |
| `player_log.gd` | the play log script for a Godot 4 game |
| `connect.mjs` `lib/connect_apps.mjs` `lib/connect_get.mjs` | puts the four studios into an app's settings |

Each tool has its own test file, `tests/<tool>.test.mjs`. `tests/end_to_end.test.mjs` plays a whole game through
the server, and `tests/joins.test.mjs` holds the faults found between the parts.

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
| `ctx.path(rel)` | safe absolute path; throws on "..", odd letters, links that lead out. Use it for EVERY file |
| `ctx.readText(rel, max)` | the text, or null |
| `ctx.writeNew(rel, text)` | writes a new file; false if one is there (never replaced) |
| `ctx.writeOwn(rel, text)` | replaces a file the Director makes itself, only in `director/` |
| `ctx.read()` | the state, to look at |
| `ctx.change(fn)` | `fn(state)` changes it, then it is saved whole; a throw saves nothing. Do not nest, do not await inside |
| `ctx.commit()` | the game's newest git commit, or null; commits that touch only `director/` are passed over |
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
One server does one call at a time. Two apps working on the same game at the same moment can lose a change.

## The contract of each tool

**hand_in** `{ files: [rel], by }`
- Refuse when `state.step` is null (say: call next_step).
- Each file: `ctx.path`, a real file, not empty, modified after `state.opened[state.step]` (allow 2 seconds).
  `type = fileType(rel)` (records.mjs); refuse null. `sha256 = sha256(bytes)`.
- A test file with a line that starts with `not ok`, `FAIL` or `RED`, `# fail` above 0, or zero tests or checks: set
  `failed: true`.
- After a low mark, a file made before that mark is refused.
- Push `{ step: state.step, at, by, commit: ctx.commit(), failed, files }`. All files of one step go in ONE call,
  because only the newest entry of a step counts. `by` is the name of whoever built it.

**judge** `{}`
- Takes the open step, `latestProof`, and refuses when there is none or `proofProblem` is not null.
- Gives a brief for a judge who did not build it: the proof paths (pictures and films only), the feeling
  (`state.idea.feeling`), and the questions for the step's `marks` (`stepList(state)` row; names and words in `MARKS`;
  a `fix-` step has none). Never the builder's words, names, notes or the person's words.

**save_mark** `{ judge, marks: { hero: 8, ... }, note }`
- Refuse an empty judge name, and a name equal to the proof's `by` (ignore case and spaces). Say that code cannot
  know who really judged. Marks are numbers 0 to 10, names from `MARKS`.
- Push `{ step: state.step, at, judge, proof: proofKey(latestProof(...)), marks, note }`. A mark counts only for
  that exact proof. A proof with no file that was not judged before is refused. next_step does the rest: the weakest counts, under 7 it says to mend, twice less than 0.3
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

**learn** `{ step, lesson, measure, before, after }`
- Keep only with proof: two marks or numbers that are in the state. Add to `state.lessons` and `director/LESSONS.md`.
  Proposes only; never changes `steps.json`.

**show_board** `{}`
- `director/board.html` with `ctx.writeOwn`: no script or file from outside, readable on a phone. Idea, steps
  (`stepList(state)`, `state.done`, `state.step`), newest pictures, marks, what waits for the person. Escape all text.
  Pictures as `data:` URLs or relative paths after `ctx.path`. Also return a short text.

**connect.mjs**: it starts this server with `node <folder>/server.mjs --game <game>`.
The other servers: skills `mcp/server.mjs --game <game>`, Comet Kit `mcp/server.mjs --out <folder in the game>`,
Remi `tools/godot/server.mjs` (its own `tools/connect.js` shows how it is entered).

## Steps

`steps.json`: one row per step (`id, title, what, why, studio, use, read, done, proof, marks, yes, check`).
`variants` by kind or `2d`/`3d`: `read` is added, `use` replaces that studio's list, `add` is added to `what`,
anything else replaces. `repeat: "rooms"` becomes one row for every two rooms between room 1 and the boss room.
`mend` is used when the weakest mark is under 7, `two` when two rounds gained under 0.3, `fix` for a complaint.
`tests/real_tools.test.mjs` checks every named tool and skill against the three real servers
(set `NERIN_SKILLS`, `NERIN_COMET`, `NERIN_REMI` to their folders).
