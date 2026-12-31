// What making one real game from start to finish found (docs/one-real-game.md), kept here so that it stays mended.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { commandsFor } from "../lib/commands.mjs";
import { fitted, special, stepList } from "../lib/steps.mjs";
import { reading } from "../tools/judge.mjs";
import { IDEA, ROOT, tmpGame } from "./helpers.mjs";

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
