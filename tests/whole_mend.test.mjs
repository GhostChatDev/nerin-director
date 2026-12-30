// What a walk through a whole game found (tests/whole_game.test.mjs), kept here so that it stays mended.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { commandsFor } from "../lib/commands.mjs";
import { stepList } from "../lib/steps.mjs";
import { IDEA, ROOT, tmpGame } from "./helpers.mjs";

// Stand-ins: only the words of the commands are read, nothing is run.
const roots = { director: ROOT, skills: ROOT, comet: ROOT, remi: ROOT };
const idea = (dimension, kind = "action") => ({ ...IDEA, style: "pixel art", dimension, kind });
function printed(t, what, id) {
  const game = tmpGame(t);
  fs.mkdirSync(path.join(game, "godot"));
  fs.writeFileSync(path.join(game, "godot/project.godot"), "");
  const row = stepList({ idea: what, plan: { rooms: 5 } }).find((r) => r.id === id);
  return commandsFor(row, { game, roots, title: what.title, dimension: what.dimension, kind: what.kind, style: what.style });
}
const lines = (text, word) => text.split("\n").filter((l) => l.startsWith("  node ") && l.includes(word));

test("a 2D picture or moving film is never of the title screen", (t) => {
  for (const kind of ["action", "castle", "duel"]) {
    const two = idea("2d", kind);
    for (const row of stepList({ idea: two, plan: { rooms: 5 } })) {
      const text = printed(t, two, row.id);
      assert.deepEqual(lines(text, " look scene "), [], `${kind} ${row.id}`);
      for (const movie of lines(text, " look movie ")) assert.match(movie, / do='tap jump at 40,/, `${kind} ${row.id}`);
    }
  }
  const room = printed(t, idea("2d"), "first-room");
  const order = [" game start ", " game input ", " game step ", " game shot to=shots/room.png"].map((w) => room.indexOf(w));
  assert.ok(order.every((at, n) => at > 0 && at > (order[n - 1] ?? 0)), room);
  assert.match(room, /hand_in .*godot\/shots\/room\.png/);
  const look = printed(t, idea("2d"), "look");
  assert.ok(look.indexOf("shots/before.png") < look.indexOf("shots/after.png"));
  assert.match(look, /Make your change before the second game start/);
});

test("the person's yes is asked after the proof is handed in, or it counts for nothing", (t) => {
  for (const dimension of ["2d", "3d"]) {
    for (const row of stepList({ idea: idea(dimension), plan: { rooms: 5 } }).filter((r) => r.yes && r.proof?.length)) {
      const text = printed(t, idea(dimension), row.id);
      const hand = text.indexOf("studio.mjs hand_in "), yes = text.indexOf("studio.mjs person_says ");
      assert.ok(hand > 0 && yes > hand, `${dimension} ${row.id}\n${text}`);
    }
  }
});

test("a studio with nothing to run gets no empty heading", (t) => {
  assert.doesNotMatch(printed(t, idea("2d"), "hero"), /Remi Studio:/);
});

test("2D: the film of one move is not passed off as the new rooms or the boss", (t) => {
  for (const id of ["rooms-2-3", "boss"]) assert.match(printed(t, idea("2d"), id), /look move films the hero's own blows, not your new room or boss.*game op=strip/, id);
  assert.doesNotMatch(printed(t, idea("3d"), "boss"), /look move films/);
});
