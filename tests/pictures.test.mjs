// A picture proof shows the game being played, never the title screen. Remi's 3D starter and its endless run wait
// on a title screen, and `look scene` pictures exactly that: a judge would mark a title.
import assert from "node:assert/strict";
import { test } from "node:test";
import { commandsFor } from "../lib/commands.mjs";
import { STUDIOS } from "../lib/connect_apps.mjs";
import { fitted, special, stepList } from "../lib/steps.mjs";
import { IDEA, PLAN, tmpGame } from "./helpers.mjs";

const idea3d = { ...IDEA, dimension: "3d" };
const every = (idea) => [
  ...stepList({ idea, plan: PLAN }),
  ...["hero", "weight", "hits", "place", "fair", "own"].map((n) => fitted({ id: "look", proof: ["picture"], marks: [n], ...special("mend")[n] }, idea)),
  fitted({ id: "rooms-2-3", proof: ["film"], marks: ["weight"], ...special("two") }, idea),
  fitted({ id: "fix-1", ...special("fix") }, idea),
];
const commands = (t, row, idea) => commandsFor(row, { game: tmpGame(t), roots: Object.fromEntries(Object.keys(STUDIOS).map((k) => [k, `/s/${k}`])), title: "Isle", dimension: idea.dimension, kind: idea.kind })
  .split("\n").filter((l) => l.includes("/s/remi/")).map((l) => l.trim());

// The title is left by a jump after step 30; a shot before that jump is a picture of the title.
function shotsArePlayed(lines, where) {
  let running = false, left = false, count = 0;
  for (const l of lines) {
    if (l.includes(" game start")) { running = true; left = false; }
    if (l.includes(" game input ") && l.includes("tap jump at 40")) left = running;
    if (l.includes(" game shot ") || l.includes(" game strip ")) { assert.ok(left, `${where}: before the title is left: ${l}`); count++; }
  }
  return count;
}

test("no 3D step pictures a scene by itself: the pictures are of the running game", (t) => {
  let shots = 0;
  for (const row of every(idea3d)) {
    assert.ok(!(row.use.remi || []).includes("look op=scene"), `${row.id}: look op=scene shows the title screen`);
    const lines = commands(t, row, idea3d);
    assert.ok(!lines.some((l) => l.includes(" look scene ")), `${row.id}: ${lines.join("\n")}`);
    shots += shotsArePlayed(lines, row.id);
  }
  assert.ok(shots > 5);
});

test("before and after are two starts of the game, so the change is in the second one", (t) => {
  const look = every(idea3d).find((r) => r.id === "look");
  const lines = commands(t, look, idea3d);
  const at = (part) => lines.findIndex((l) => l.includes(part));
  const before = at("game shot to=shots/before.png"), after = at("game shot to=shots/after.png");
  assert.ok(before >= 0 && after > before, lines.join("\n"));
  assert.ok(lines.slice(before + 1, after).some((l) => l.includes(" game start")), lines.join("\n"));
  assert.ok(at("look compare") > after, lines.join("\n"));
});

test("a room picture is taken before the fight of the film", (t) => {
  const lines = commands(t, every(idea3d).find((r) => r.id === "first-room"), idea3d);
  const at = (part) => lines.findIndex((l) => l.includes(part));
  assert.ok(at("shots/room.png") >= 0 && at("shots/room.png") < at(" game strip "), lines.join("\n"));
  assert.equal(shotsArePlayed(lines, "first-room"), 4);
});

// `look scene` of a 2D starter is a picture of its title screen: seen with the real side-action starter.
test("a 2D game that is not a runner takes its pictures of the playing game too", (t) => {
  const lines = commands(t, every(IDEA).find((r) => r.id === "first-room"), IDEA);
  assert.ok(lines.some((l) => l.includes(" game shot to=shots/room.png")), lines.join("\n"));
  assert.ok(!lines.some((l) => l.includes(" look scene ")));
});
