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
  hand.run({ files: files(text).map((f, n) => put(ctx, f, `${n}`)), by: "b" }, ctx);
  assert.match(judge.run({}, ctx), /look-picture-1\.png \(before the change\)[^]*look-picture-2\.png \(after the change\)/);
});

test("the first room is filmed where a foe warns and strikes, and so is a mend of it", (t) => {
  const ctx = at(t, "first-room"), text = next.run({}, ctx);
  assert.match(text, /robot\.gd"\)\.play\(scene, 1\)/);
  assert.match(text, / look move move=combo/);
  assert.deepEqual(files(text), ["godot/shots/room.png", "godot/look_film/combo/film.png", "godot/shots/film-1.png", "godot/shots/film-2.png"]);
  hand.run({ files: files(text).map((f, n) => put(ctx, f, `${n}`)), by: "b" }, ctx);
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
  assert.match(next.run({}, ctx), /Mended: "the jump feels floaty"\. Show the person/);
  assert.doesNotMatch(next.run({}, ctx), /Mended:/);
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
