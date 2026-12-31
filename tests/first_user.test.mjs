// What somebody who used the Director for the first time tripped over: the printed commands have to do what the step asks for.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { stepList } from "../lib/steps.mjs";
import check from "../tools/check_plan.mjs";
import hand from "../tools/hand_in.mjs";
import judge from "../tools/judge.mjs";
import next from "../tools/next_step.mjs";
import mark from "../tools/save_mark.mjs";
import say from "../tools/person_says.mjs";
import board from "../tools/show_board.mjs";
import start from "../tools/start_game.mjs";
import { ctxFor, IDEA, PLAN, ROOT, tmpGame } from "./helpers.mjs";
import { atGrayboxes, put, said } from "./proofs.mjs";

const GREEN = "All green: 3, 41 checks, 2 s";
// In a terminal, at the step `id` of a game from Remi Studio's 2D starter.
function at(t, id, more = {}) {
  const ctx = Object.assign(atGrayboxes(t), { terminal: true });
  for (const f of ["godot/project.godot", "godot/tests/bot.gd", "godot/kit/draw/tools/draw.gd", "godot/game/hero_body.gd"]) put(ctx, f, "x");
  for (const f of ["s/comet/studio.mjs", "s/skills/studio.mjs", "s/remi/tools/godot/cli.mjs"]) put(ctx, f);
  put(ctx, "director/studios.json", JSON.stringify(Object.fromEntries(["comet", "skills", "remi"].map((id) => [id, ctx.path(`s/${id}`)]))));
  ctx.change((s) => { Object.assign(s.idea, { style: "pixel art" }, more); for (const r of stepList(s)) { if (r.id === id) break; s.done.push({ id: r.id, at: ctx.now() }); } });
  return ctx;
}
const files = (text) => JSON.parse(/ hand_in '(.*?)' --game/.exec(text)[1]).files;

test("an example never writes over what is already made", (t) => {
  const ctx = at(t, "hero");
  assert.match(next.run({}, ctx), /"as":"hero_design"/);
  put(ctx, "godot/art/hero_design.png");
  assert.doesNotMatch(next.run({}, ctx), /"as":"hero_design"/);
  const sound = at(t, "sound");
  put(sound, "godot/sound/sword.wav", "mine");
  assert.doesNotMatch(next.run({}, sound), /"as":"sword"/);
  assert.match(next.run({}, sound), /"as":"song"/);
});

test("once the proof is in, only what is still missing is printed", (t) => {
  const ctx = at(t, "hero");
  next.run({}, ctx);
  hand.run({ files: [put(ctx, "godot/shots/hero.png")], by: "b" }, ctx);
  let text = next.run({}, ctx);
  assert.match(text, / judge /); assert.match(text, / save_mark /);
  assert.doesNotMatch(text, /make_pixel|get_skill|hand_in '/);
  mark.run({ judge: "other", marks: { hero: 8, own: 8 } }, ctx);
  text = next.run({}, ctx);
  assert.match(text, / person_says /); assert.match(text, / next_step /);
  assert.doesNotMatch(text, /make_pixel| save_mark @| judge --/);
  assert.match(text, /director\/proof\/hero-.*hero\.png/, "what to show them");
});

test("2D hero: the text, the commands and the proof are one job", (t) => {
  const ctx = at(t, "hero"), text = next.run({}, ctx);
  assert.match(text, /draw\.gd -- body=res:\/\/game\/hero_body\.gd look=/);
  assert.match(text, /draw\.gd -- body=res:\/\/game\/hero_body\.gd out=res:\/\/art\/hero/);
  assert.match(text, / game shot to=shots\/hero\.png /);
  assert.deepEqual(files(text), ["godot/art/hero_design.png", "godot/shots/hero.png"]);
  assert.doesNotMatch(text, /front, side and back/);
  const one = hand.run({ files: [put(ctx, "godot/art/hero_design.png")], by: "b" }, ctx);
  assert.match(one, /only one picture/);
});

test("the look: before and after are both handed in, and the judge is told which is which", (t) => {
  const ctx = at(t, "look"), text = next.run({}, ctx);
  assert.deepEqual(files(text), ["godot/shots/before.png", "godot/shots/after.png"]);
  const both = files(text).map((f, n) => put(ctx, f, `${n}`)), soon = new Date(Date.now() + 500);
  assert.throws(() => hand.run({ files: both, by: "b" }, ctx), /show the same game: nothing in it was changed after/, "no change between them is no before and after");
  fs.utimesSync(ctx.path(put(ctx, "godot/game/place.gd", "bluer")), soon, soon);
  hand.run({ files: both, by: "b" }, ctx);
  assert.match(judge.run({}, ctx), /look-picture-1\.png \(before the change\)[^]*look-picture-2\.png \(after the change\)/);
});

test("the first room is filmed where a foe warns and strikes, and so is a mend of it", (t) => {
  const ctx = at(t, "first-room"), text = next.run({}, ctx);
  assert.match(text, /robot\.gd"\)\.play\(scene, 1\)/);
  assert.match(text, / look move move=combo/);
  assert.deepEqual(files(text), ["godot/shots/room.png", "godot/look_film/combo/film.png", "godot/shots/film-1.png", "godot/shots/film-2.png", "godot/shots/film-3.png", "director/test.txt"]);
  assert.match(text, /to=shots\/film-3\.png/, "the trick has a film, and its command");
  hand.run({ files: files(text).map((f, n) => put(ctx, f, f.endsWith(".txt") ? GREEN : `${n}`)), by: "b" }, ctx);
  mark.run({ judge: "other", marks: { hero: 8, weight: 8, hits: 8, place: 8, fair: 5, own: 8 } }, ctx);
  assert.match(next.run({}, ctx), /Mend the weakest: it is fair[^]*\.play\(scene, 1\)[^]*film-1\.png/);
});

test("after a low mark an old picture may stay beside a new one, but not alone, and never an old test", (t) => {
  const ctx = at(t, "grayboxes");
  next.run({}, ctx);
  const old = put(ctx, "a.gif", "old"), log = put(ctx, "old.txt", GREEN);
  hand.run({ files: [old, log], by: "b" }, ctx);
  mark.run({ judge: "other", marks: { weight: 4, hits: 8 } }, ctx);
  ctx.change((s) => { s.opened.grayboxes = new Date(Date.now() - 9e6).toISOString(); });
  const past = new Date(Date.now() - 6e6); for (const f of [old, log]) fs.utimesSync(ctx.path(f), past, past);
  assert.throws(() => hand.run({ files: [old], test_output: GREEN, by: "b" }, ctx), /before the low mark/);
  assert.throws(() => hand.run({ files: [put(ctx, "b.gif", "new"), log], by: "b" }, ctx), /before the low mark/);
  assert.match(hand.run({ files: [old, put(ctx, "b.gif", "new")], test_output: GREEN, by: "b" }, ctx), /Kept 3[^]*a\.gif is from before the low mark/);
  assert.match(judge.run({}, ctx), /BRIEF/);
});

test("hand_in says what makes proof old, and that committing the same game does not", (t) => {
  const ctx = at(t, "grayboxes");
  next.run({}, ctx);
  assert.match(hand.run({ files: [put(ctx, "a.gif")], test_output: GREEN, by: "b" }, ctx), /Committing the same game is fine/);
});

test("the step says what the plan says about these rooms", (t) => {
  assert.match(next.run({}, at(t, "rooms-2-3")), /The plan says: room 2: room 2 happens; its own trick: trick 2; foes: wet crows\. Room 3:/i);
  assert.match(next.run({}, at(t, "boss")), /The plan says: room 5: [^\n]*the bell diver/i);
});

test("a plan that fails says why, in next_step too, and a yes said too early is told", (t) => {
  const ctx = ctxFor(tmpGame(t));
  start.run({ ...IDEA, ...PLAN, foes: ["wet crows"] }, ctx);
  assert.match(next.run({}, ctx), /Still missing: a PASS from check_plan[^\n]*Name at least 2 kinds of foe/);
  assert.match(said(ctx, "yes", "yes"), /has not passed check_plan/);
});

test("a plan changed after the yes is said until the person has seen it", (t) => {
  const ctx = at(t, "hero");
  assert.doesNotMatch(next.run({}, ctx), /plan was changed/);
  assert.match(start.run({ ending: "the lamps go out for good" }, ctx), /Wrote director\/GAME/);
  assert.match(next.run({}, ctx), /The plan was changed after the person's yes/);
  check.run({}, ctx);
  assert.match(next.run({}, ctx), /The plan was changed after the person's yes/);
  said(ctx, "yes, that ending", "yes", "plan"); ctx.change((s) => { s.says.at(-1).about = "plan"; });
  assert.doesNotMatch(next.run({}, ctx), /plan was changed/);
});

test("a mended complaint is shown to the person again", (t) => {
  const ctx = at(t, "hero");
  next.run({}, ctx);
  said(ctx, "the jump feels floaty", "complaint");
  next.run({}, ctx);
  hand.run({ files: [put(ctx, "a.gif")], by: "b" }, ctx);
  assert.match(next.run({}, ctx), /Mended, but not yet seen: "the jump feels floaty"\. Show the person/);
});

test("the board knows a step that is done before next_step was asked", (t) => {
  const ctx = at(t, "robot-test");
  next.run({}, ctx);
  hand.run({ test_output: `${GREEN}\nok   tests/test_every_room.gd  8 checks`, by: "b" }, ctx);
  assert.match(board.run({}, ctx), /is done[^]*next step/i);
});

test("in a terminal the way to the end of a step is never cut off", (t) => {
  const ctx = at(t, "rooms-2-3"), deep = path.join(tmpGame(t), "a-folder-with-a-rather-long-name/and-one-more-of-them/my-game");
  fs.cpSync(ctx.game, deep, { recursive: true });
  const env = { ...process.env, HOME: tmpGame(t) };
  const { stdout } = spawnSync(process.execPath, [path.join(ROOT, "studio.mjs"), "next_step", "--game", deep], { encoding: "utf8", env });
  assert.ok(stdout.length < 6100, `${stdout.length}`);
  for (const word of [" hand_in ", " judge ", " save_mark ", " next_step "]) assert.ok(stdout.includes(word), word);
  const none = spawnSync(process.execPath, [path.join(ROOT, "studio.mjs"), "start_game", "@none.json"], { cwd: deep, encoding: "utf8" }).stdout;
  assert.match(none, /There is no file none\.json/);
});

// ---- what the second one tripped over ----

test("the judge's note and the person's no are said again until something new is there", (t) => {
  const ctx = at(t, "first-room");
  next.run({}, ctx);
  const proof = () => hand.run({ files: ["a.gif", "b.png"].map((f) => put(ctx, f, `${Math.random()}`)), test_output: GREEN, by: "b" }, ctx);
  const marks = (fair) => mark.run({ judge: "other", marks: { hero: 8, weight: 8, hits: 8, place: 8, fair, own: 8 }, note: "nobody says that the lamp must be struck" }, ctx);
  proof(); marks(5);
  assert.match(next.run({}, ctx), /The judge wrote: "nobody says that the lamp must be struck"/);
  proof(); marks(8);
  said(ctx, "nice, but I wanted crabs", "no");
  const text = next.run({}, ctx);
  assert.match(text, /The person said no: "nice, but I wanted crabs"/);
  assert.match(text, /Still missing: what the person asked for/);
  assert.match(text, / hand_in /, "it is work again, not only a yes that is missing");
  assert.doesNotMatch(text, /The judge wrote/);
  board.run({}, ctx);
  assert.match(fs.readFileSync(ctx.path("director/board.html"), "utf8"), /You said no:[^<]*I wanted crabs/);
  proof(); marks(8);
  assert.match(next.run({}, ctx), /Still missing: the person's yes/);
});

test("a first room or a boss with red tests, or none, does not pass", (t) => {
  for (const id of ["first-room", "boss"]) {
    const ctx = at(t, id);
    assert.match(next.run({}, ctx), /test run --project \S+ > \S+director\/test\.txt/);
    hand.run({ files: [put(ctx, "a.gif"), put(ctx, "b.png")], by: "b" }, ctx);
    assert.match(next.run({}, ctx), /Still missing: proof \(test\)/, id);
  }
});

test("the judge hears what was planned for the room", (t) => {
  const ctx = at(t, "first-room");
  next.run({}, ctx);
  hand.run({ files: [put(ctx, "a.gif"), put(ctx, "b.png")], test_output: GREEN, by: "b" }, ctx);
  assert.match(judge.run({}, ctx), /What was planned: room 1: room 1 happens; its own trick: trick 1; foes: wet crows/);
});

test("the pick of a hero before the proof is kept as a pick", (t) => {
  const ctx = at(t, "hero");
  next.run({}, ctx);
  assert.match(said(ctx, "A, the hood is the clearest", "yes"), /their pick, and it is kept/);
});

test("a complaint about the jump films the jump, gray boxes film run and jump too", (t) => {
  const ctx = at(t, "hero");
  next.run({}, ctx);
  said(ctx, "the jump feels floaty", "complaint");
  assert.deepEqual(files(next.run({}, ctx)).slice(0, 1), ["godot/look_film/jump/film.png"]);
  const gray = files(next.run({}, at(t, "grayboxes")));
  for (const m of ["combo", "jump", "run"]) assert.ok(gray.includes(`godot/look_film/${m}/film.png`));
});

test("tricks that are in the game are not put in again", (t) => {
  const ctx = at(t, "grayboxes");
  assert.match(next.run({}, ctx), / add_feel_tricks /);
  put(ctx, "godot/feel/tricks_hit.gd");
  assert.doesNotMatch(next.run({}, ctx), / add_feel_tricks --/);
});

test("the first room says where to change what, the hero where the weapon is", (t) => {
  const ctx = at(t, "first-room");
  for (const f of ["game/data.gd", "game/place.gd", "game/foe_body.gd"]) put(ctx, `godot/${f}`);
  assert.match(next.run({}, ctx), /game\/data\.gd: ROOM[^]*stage\.gd -- place=/);
  const hero = at(t, "hero");
  for (const f of ["game/arms.json", "tools/pictures/arms.py"]) put(hero, `godot/${f}`);
  assert.match(next.run({}, hero), /game\/arms\.json, not in hero_body\.gd[^]*arms\.py/);
});

test("from the game's folder the commands are short, and they run", (t) => {
  const ctx = at(t, "first-room");
  put(ctx, "s/remi/tools/godot/cli.mjs", "console.log('REMI', process.argv.slice(2).join(' ')); process.exit(process.argv[2] === 'bad' ? 3 : 0)");
  const run = (...a) => spawnSync(process.execPath, a, { cwd: ctx.game, encoding: "utf8" });
  const out = run(path.join(ROOT, "studio.mjs"), "next_step").stdout;
  assert.match(out, /^ {2}node director\/go\.mjs film$/m);
  assert.match(run("director/go.mjs", "film", "show").stdout, /^node director\/go\.mjs remi look move move=combo$/m, "one word for them all, and each can be seen");
  assert.match(out, /^ {2}node director\/go\.mjs remi test run > director\/test\.txt$/m);
  assert.match(out, /^ {2}node director\/go\.mjs director save_mark @director\/marks\.json$/m);
  assert.doesNotMatch(out, /left out here/, "short enough to be printed whole");
  assert.equal(run("director/go.mjs", "remi", "look", "move").stdout.trim(), `REMI look move --project ${ctx.path("godot")}`);
  assert.equal(run("director/go.mjs", "remi", "bad").status, 3);
  assert.match(run("director/go.mjs", "director", "next_step").stdout, /\[id first-room\]/);
  assert.equal(run("director/go.mjs", "nobody").status, 1);
  assert.match(fs.readFileSync(ctx.path("director/.gitignore"), "utf8"), /^\/go\.mjs$/m);
});

// ---- what the third one tripped over ----

const age = (ctx, rel, seconds) => { const d = new Date(Date.now() - seconds * 1000); fs.utimesSync(ctx.path(rel), d, d); return rel; };

test("a film or a test from before the last change of the game is no proof of the game", (t) => {
  const ctx = at(t, "grayboxes");
  next.run({}, ctx);
  ctx.change((s) => { s.opened.grayboxes = new Date(Date.now() - 9e6).toISOString(); });
  for (const f of ["godot/project.godot", "godot/game/hero_body.gd", "godot/tests/bot.gd", "godot/kit/draw/tools/draw.gd"]) age(ctx, f, 8000);
  const film = age(ctx, put(ctx, "godot/shots/film.png"), 600), log = age(ctx, put(ctx, "director/test.txt", GREEN), 600);
  assert.match(hand.run({ files: [film, log], by: "b" }, ctx), /Kept 2/, "nothing changed since");
  put(ctx, "godot/tests/test_mine.gd", "x"); put(ctx, "godot/shots/other.png");
  assert.match(hand.run({ files: [film, log], by: "b" }, ctx), /Kept 2/, "a new test or picture is no other game");
  put(ctx, "godot/game/arm.gd", "x");
  assert.throws(() => hand.run({ files: [film], test_output: GREEN, by: "b" }, ctx), /film\.png is older than your last change of the game \(godot\/game\/arm\.gd\)/);
  assert.throws(() => hand.run({ files: [put(ctx, "a.gif"), log], by: "b" }, ctx), /test\.txt is older than your last change/);
  assert.match(hand.run({ files: [put(ctx, "godot/shots/film.png")], test_output: GREEN, by: "b" }, ctx), /Kept 2/);
});

test("the picture from before the change may be older than the change", (t) => {
  const ctx = at(t, "look");
  next.run({}, ctx);
  ctx.change((s) => { s.opened.look = new Date(Date.now() - 9e6).toISOString(); });
  const before = age(ctx, put(ctx, "godot/shots/before.png"), 600);
  put(ctx, "godot/game/place.gd", "x");
  assert.match(hand.run({ files: [before, put(ctx, "godot/shots/after.png")], by: "b" }, ctx), /Kept 2/);
});

test("a mended complaint stays with the person until they answer", (t) => {
  const ctx = at(t, "hero");
  next.run({}, ctx);
  said(ctx, "the lantern hangs wrong", "complaint");
  next.run({}, ctx);
  hand.run({ files: [put(ctx, "a.gif")], by: "b" }, ctx);
  for (let n = 0; n < 3; n++) assert.match(next.run({}, ctx), /Mended, but not yet seen: "the lantern hangs wrong"/);
  assert.match(board.run({}, ctx), /the lantern hangs wrong/);
  assert.match(said(ctx, "yes, now it swings", "yes", "x"), /Kept/);
  assert.doesNotMatch(next.run({}, ctx), /not yet seen/);
});

test("hand_in says at once which kind of proof is missing", (t) => {
  const ctx = at(t, "first-room");
  next.run({}, ctx);
  assert.match(hand.run({ files: [put(ctx, "a.png")], test_output: GREEN, by: "b" }, ctx), /Still missing for this step: film\./);
  assert.doesNotMatch(hand.run({ files: [put(ctx, "a.png"), put(ctx, "b.gif")], test_output: GREEN, by: "b" }, ctx), /Still missing/);
});

test("a low mark is still the thing to mend after a complaint changed the game", (t) => {
  const ctx = at(t, "grayboxes");
  next.run({}, ctx);
  hand.run({ files: [put(ctx, "a.gif")], test_output: GREEN, by: "b" }, ctx);
  mark.run({ judge: "other", marks: { weight: 5, hits: 8 } }, ctx);
  put(ctx, "godot/game/hero.gd", "changed for the complaint");
  assert.match(next.run({}, ctx), /Mend the weakest: movement has weight \(5 of 10\)/);
});

test("an own idea is looked for in the room when a room is built", (t) => {
  const ctx = at(t, "first-room");
  for (const f of ["game/data.gd", "game/place.gd", "game/foe_body.gd"]) put(ctx, `godot/${f}`);
  next.run({}, ctx);
  hand.run({ files: [put(ctx, "a.gif"), put(ctx, "b.png")], test_output: GREEN, by: "b" }, ctx);
  mark.run({ judge: "other", marks: { hero: 8, weight: 8, hits: 8, place: 8, fair: 8, own: 5 } }, ctx);
  const text = next.run({}, ctx);
  assert.match(text, /the room, its trick or the foe/);
  assert.match(text, /Studio: Remi Studio/);
  assert.match(text, /game\/data\.gd: ROOM/);
  assert.doesNotMatch(text, /"gem"/);
});

test("a full plan prints no file to write again; a complaint hands in its test run; commit stands before the films", (t) => {
  const ctx = Object.assign(ctxFor(tmpGame(t)), { terminal: true });
  start.run({ ...IDEA, ...PLAN }, ctx); check.run({}, ctx);
  assert.doesNotMatch(next.run({}, ctx), /plan\.json/);
  const fix = at(t, "hero");
  next.run({}, fix); said(fix, "the jump feels floaty", "complaint");
  assert.deepEqual(files(next.run({}, fix)), ["godot/look_film/jump/film.png", "director/test.txt"]);
  const text = next.run({}, at(t, "rooms-2-3"));
  assert.ok(text.indexOf("git commit") > 0 && text.lastIndexOf("git commit") < text.indexOf(" game start "));
});

test("the short word works beside a variable of the same name, and the style is asked first", (t) => {
  const ctx = at(t, "hero", { style: "ink lines, warm light, and a lot more words about it than anybody needs" });
  put(ctx, "s/remi/tools/godot/cli.mjs", "console.log('S', process.env.STUDIO ?? 'none')");
  assert.match(next.run({}, ctx), /What: First ask the person: Comet Kit draws pixel art or smooth 3D shapes/);
  spawnSync(process.execPath, [path.join(ROOT, "studio.mjs"), "next_step"], { cwd: ctx.game });
  assert.equal(spawnSync(process.execPath, ["director/go.mjs", "remi", "x"], { cwd: ctx.game, encoding: "utf8", env: { ...process.env, STUDIO: "/wrong" } }).stdout.trim(), "S none");
});

// ---- what the fourth one tripped over ----

test("an answer about a mended complaint can name it", (t) => {
  const ctx = at(t, "hero");
  next.run({}, ctx);
  said(ctx, "the lantern hangs wrong", "complaint");
  const id = `fix-${ctx.read().says.at(-1).id}`;
  next.run({}, ctx);
  hand.run({ files: [put(ctx, "a.gif")], by: "b" }, ctx);
  assert.match(next.run({}, ctx), new RegExp(`"about":"${id}"`));
  assert.match(say.run({ words: "good now", kind: "yes", about: id }, ctx), /Kept/);
  assert.equal(ctx.read().says.at(-1).about, id);
  assert.throws(() => say.run({ words: "x", kind: "yes", about: "fix-99" }, ctx), /There is no step/);
});

test("a yes to proof that no longer counts is told at once", (t) => {
  const ctx = at(t, "first-room");
  next.run({}, ctx);
  hand.run({ files: [put(ctx, "a.gif"), put(ctx, "b.png")], test_output: "RED: 1 of 3", by: "b" }, ctx);
  assert.match(said(ctx, "nice", "yes"), /does not count \(the test output shows a fail\), so this yes passes nothing/);
});

test("a red test says also what to do when only the starter's map is meant", (t) => {
  const ctx = at(t, "first-room");
  next.run({}, ctx);
  assert.match(hand.run({ test_output: "RED: 1 of 3", by: "b" }, ctx), /never the test[^]*starter[^]*agreed plan/);
});

test("a kind is understood out of a sentence, and what is still open is named", (t) => {
  const ctx = ctxFor(tmpGame(t)), { style, ...most } = IDEA;
  start.run({ ...most, kind: "SIMULATED: action, with fights and jumps", dimension: "2D please" }, ctx);
  assert.deepEqual([ctx.read().idea.kind, ctx.read().idea.dimension], ["action", "2d"]);
  assert.match(next.run({}, ctx), /Still missing: the whole idea \(start_game\)[^\n]*Art style/);
  assert.match(start.run({ kind: "a runner or a duel" }, ctxFor(tmpGame(t))), /exactly one of these words/);
});

test("in a terminal the text leaves out what the commands say, and gray boxes say where the tool is drawn", (t) => {
  const ctx = at(t, "grayboxes");
  for (const f of ["game/arms.json", "tools/pictures/arms.py", "game/armory.gd"]) put(ctx, `godot/${f}`);
  const text = next.run({}, ctx);
  assert.doesNotMatch(text, /tools and ops:|Read first/);
  assert.match(text, /game\/arms\.json[^]*game\/armory\.gd/);
  ctx.terminal = false;
  assert.match(next.run({}, ctx), /tools and ops:[^]*Read first/);
});

// ---- what the fifth one tripped over ----

test("gray boxes say how a weapon is made before there is a game, and how long its baking takes", (t) => {
  const ctx = Object.assign(atGrayboxes(t), { terminal: true });
  ctx.change((s) => { s.idea.style = "pixel art"; });
  assert.match(next.run({}, ctx), /game\/arms\.json[^]*minutes[^]*game\/armory\.gd[^]*SIGNS/);
});

test("what was understood by the kind is said", (t) => {
  const ctx = ctxFor(tmpGame(t));
  assert.match(start.run({ ...IDEA, kind: "action platformer" }, ctx), /I read "action platformer" as the kind action/);
  assert.doesNotMatch(start.run({ kind: "action" }, ctx), /I read/);
});

test("a board on a computer without the films keeps the pictures it had, and says so", (t) => {
  const ctx = at(t, "grayboxes");
  next.run({}, ctx);
  hand.run({ files: [put(ctx, "godot/shots/film.png")], test_output: GREEN, by: "b" }, ctx);
  board.run({}, ctx);
  const page = () => fs.readFileSync(ctx.path("director/board.html"), "utf8");
  assert.match(page(), /data:image\/png/);
  fs.rmSync(ctx.path("director/proof"), { recursive: true });
  assert.match(board.run({}, ctx), /films are not on this computer/);
  assert.match(page(), /data:image\/png/);
  assert.match(page(), /not on this computer/);
});

test("the 2D hero step is a numbered list, and the pick is kept and shown", (t) => {
  const ctx = at(t, "hero");
  let text = next.run({}, ctx);
  for (const n of [1, 2, 3, 4, 5]) assert.match(text, new RegExp(`\\n  ${n}\\. `));
  assert.match(text, /"kind":"note"/);
  assert.match(said(ctx, "B, the round one", "note"), /Kept/);
  text = next.run({}, ctx);
  assert.match(text, /The person's pick: "B, the round one"/);
});

test("a hand-in that does not count says so first, with exit code 1", (t) => {
  const ctx = at(t, "grayboxes");
  next.run({}, ctx);
  put(ctx, "red.txt", "RED: 1 of 3");
  const got = spawnSync(process.execPath, [path.join(ROOT, "studio.mjs"), "hand_in", '{"files":["red.txt"],"by":"b"}'], { cwd: ctx.game, encoding: "utf8" });
  assert.match(got.stdout, /^NOT COUNTED/);
  assert.equal(got.status, 1);
});

test("the look: the change stands between the two pictures", (t) => {
  const text = next.run({}, at(t, "look"));
  const [before, change, after] = ["shots/before.png", "Make your change before", "to=shots/after.png"].map((w) => text.indexOf(w));
  assert.ok(before > 0 && before < change && change < after, text);
});
