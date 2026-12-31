// What making one real game from start to finish found (docs/one-real-game.md), kept here so that it stays mended.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { commandsFor } from "../lib/commands.mjs";
import { fitted, special, stepList } from "../lib/steps.mjs";
import { fileType } from "../lib/records.mjs";
import hand from "../tools/hand_in.mjs";
import judge, { reading } from "../tools/judge.mjs";
import { IDEA, ROOT, tmpGame } from "./helpers.mjs";
import { atGrayboxes, put } from "./proofs.mjs";

const roots = { director: ROOT, skills: ROOT, comet: ROOT, remi: ROOT };
const two = { ...IDEA, style: "pixel art", dimension: "2d", kind: "action" };
function printed(t, row, made = true) {
  const game = tmpGame(t);
  if (made) {
    fs.mkdirSync(path.join(game, "godot"));
    fs.writeFileSync(path.join(game, "godot/project.godot"), "");
  }
  return commandsFor(row, { game, roots, title: two.title, dimension: "2d", kind: "action", style: two.style });
}
const row = (id) => stepList({ idea: two, plan: { rooms: 5 } }).find((r) => r.id === id);
const mend = (name) => fitted({ ...row("grayboxes"), ...special("mend")[name] }, two);

test("what changes the game is printed before the film and the tests, or the proof is of another game", (t) => {
  for (const made of [false, true]) {
    const text = printed(t, row("grayboxes"), made);
    const feel = text.indexOf(" add_feel_tricks "), film = text.indexOf(" look move "), tests = text.indexOf(" test run ");
    assert.ok(feel > 0 && feel < film && feel < tests, text);
    if (!made) assert.ok(text.indexOf(" studio new ") < feel, "the game has to be there first");
  }
  const hits = printed(t, mend("hits"));
  assert.ok(hits.indexOf(" add_feel_tricks ") < hits.indexOf(" look move "), hits);
});

test("a mended move is filmed after the change, and compared as a film, not as two still pictures", (t) => {
  for (const name of ["weight", "hits"]) {
    const text = printed(t, mend(name));
    assert.match(text, /Make your change first/, name);
    assert.ok(text.indexOf("Make your change first") < text.indexOf(" look move "), name);
    assert.doesNotMatch(text, /shots\/before\.png/, name);
    assert.match(mend(name).what, /pair\.png/, name);
  }
});

test("a judge is told how to read a film that is a sheet of cells", () => {
  assert.match(reading([{ type: "film", path: "director/proof/x/film.png" }]).join(" "), /cell.*before the button/s);
  assert.deepEqual(reading([{ type: "film", path: "a/move.mp4" }, { type: "picture", path: "a/room.png" }]), []);
});

test("2D hero: the three designs and the hero in the running game are both shown", () => {
  assert.match(row("hero").what, /all three designs/);
  assert.match(row("hero").what, /running game/);
});

test("a long fight takes more than one sheet: film-1.png and film-2.png are films too, and kept like film.png", (t) => {
  for (const name of ["film.png", "a/film-1.png", "shots/film-12.png"]) assert.equal(fileType(name), "film", name);
  for (const name of ["myfilm.png", "film-.png", "a/film-1/room.png", "film-123.png"]) assert.equal(fileType(name), "picture", name);
  const ctx = atGrayboxes(t);
  hand.run({ files: [put(ctx, "godot/film-1.png", "one"), put(ctx, "godot/film-2.png", "two")], test_output: "All green: 3, 41 checks, 2 s", by: "b" }, ctx);
  const files = ctx.read().proof.at(-1).files;
  assert.deepEqual(files.map((f) => f.type), ["film", "film", "test"]);
  assert.ok(files.every((f) => f.path.startsWith("director/proof/")));
});

test("new proof takes the judge's old copies away, also when it does not count, and nothing else", (t) => {
  const ctx = atGrayboxes(t);
  const files = () => [put(ctx, "godot/shots/film.png", `${Math.random()}`)];
  hand.run({ files: files(), test_output: "All green: 3, 41 checks, 2 s", by: "b" }, ctx);
  judge.run({}, ctx);
  const old = ctx.path("director/judge-view/grayboxes-film-1.png");
  const others = ["director/judge-view/hero-picture-1.png", "director/judge-view/grayboxes-notes.txt"].map((f) => ctx.path(put(ctx, f, "mine")));
  assert.ok(fs.existsSync(old));
  hand.run({ files: files(), test_output: "RED: 1 of 3", by: "b" }, ctx);
  assert.ok(!fs.existsSync(old), "a judge would mark the pictures of yesterday");
  assert.ok(others.every((f) => fs.existsSync(f)));
});

test("the play log uses nothing that a small web build leaves out: with Crypto in it the whole game stopped at its start", () => {
  const code = fs.readFileSync(path.join(ROOT, "player_log.gd"), "utf8").replace(/#.*$/gm, "");
  assert.doesNotMatch(code, /\b(Crypto|CryptoKey|HMACContext|AESContext|HTTPRequest|HTTPClient)\b/);
  assert.match(code, /RandomNumberGenerator\.new\(\)/);
});
