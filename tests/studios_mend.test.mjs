// What next_step prints must hold together: every file hand_in names is made by a command of the same step, no
// pasted line changes the picked hero, made files land in the game, and no text names a tool with no command.
import assert from "node:assert/strict";
import { test } from "node:test";
import { commandsFor } from "../lib/commands.mjs";
import { fitted, special, stepList } from "../lib/steps.mjs";
import { IDEA, PLAN, tmpGame } from "./helpers.mjs";

const lines = (text) => text.split("\n").filter((l) => /^ {2}(node|mv) /.test(l)).map((l) => l.trim());
const roots = { director: "/s/director", comet: "/s/comet", remi: "/s/remi", skills: "/s/skills" };
const KINDS = [["2d", "pixel art"], ["2d", "smooth 3d shapes"], ["3d", "pixel art"]];
// Every step, and every way next_step can turn it into a mend, a two-ideas round or a complaint.
function every(dimension, style) {
  const idea = { ...IDEA, dimension, style };
  const rows = stepList({ idea, plan: PLAN });
  const mends = rows.filter((r) => r.marks).flatMap((row) =>
    [...r2(row.marks).map((m) => special("mend")[m]), special("two")].map((how) => fitted({ ...row, ...how }, idea)));
  return [...rows, ...mends, fitted({ ...special("fix"), id: "fix-1" }, idea)];
}
const r2 = (marks) => marks.filter((m) => special("mend")[m]);
const printed = (t, row, dimension, style) => lines(commandsFor(row, { game: tmpGame(t), roots, title: "T", dimension, style }));

// Does this command line write that file?
function writes(line, file) {
  const rel = file.replace(/^godot\//, "");
  if (rel === "director/test.txt") return / test run .*> \S*director\/test\.txt$/.test(line);
  if (rel === "director/robot.txt") return / test run words=every_room .*> \S*director\/robot\.txt$/.test(line);
  if (rel === "director/page/CHECK.txt") return line.includes(" make_page ");
  const move = /^look_film\/(\w+)\/film\.png$/.exec(rel)?.[1];
  if (move) return line.includes(`look move move=${move} `);
  if (rel === "art/hero_design.png") return /make_(pixel|sheet) .*"into":"art","as":"hero_design"/.test(line);
  return line.includes(` to=${rel} `);
}

test("every file a printed hand_in names is made by a command of the same step", (t) => {
  for (const [dimension, style] of KINDS) {
    for (const row of every(dimension, style)) {
      const all = printed(t, row, dimension, style);
      const handed = all.map((l) => / hand_in '(.*)' --game /.exec(l)?.[1]).find(Boolean);
      // The phone picture comes from the person.
      if (!handed || row.id === "phone") continue;
      for (const file of JSON.parse(handed).files) {
        assert.ok(all.some((l) => writes(l, file)), `${dimension} ${style} ${row.id} "${row.title}": ${file}\n${all.join("\n")}`);
      }
      const strip = all.findIndex((l) => l.includes(" game strip "));
      if (strip >= 0) {
        const at = (words) => all.findIndex((l) => l.includes(words));
        assert.ok(at(" game start ") >= 0 && at(" game start ") < at(" game input ") && at(" game input ") < strip, all.join("\n"));
      }
    }
  }
});

test("made files go into the game, and no pasted change_hero touches the picked hero", (t) => {
  for (const [dimension, style] of KINDS) {
    for (const row of every(dimension, style)) {
      const all = printed(t, row, dimension, style);
      for (const name of ["make_sound", "make_song", "make_sheet", "make_sprite", "make_3d", "make_pixel"]) {
        const mine = all.filter((l) => l.includes(` ${name} `));
        assert.ok(!mine.length || mine.some((l) => /"into":"(art|sound)","as":"\w+"/.test(l)), `${row.id}: ${mine.join("\n")}`);
      }
      for (const l of all.filter((l) => l.includes(" change_hero "))) assert.doesNotMatch(l, /"into"/);
    }
  }
});

test("the step texts name only what gets a command, and say nothing false", (t) => {
  for (const [dimension, style] of KINDS) {
    for (const row of every(dimension, style)) {
      const all = printed(t, row, dimension, style).join("\n");
      const text = `${row.what} ${row.why}`;
      assert.doesNotMatch(text, /every move will use this sheet/);
      for (const [name] of text.matchAll(/\bmake_hero\b|\bchange_hero\b|\blist_heroes\b/g)) assert.ok(all.includes(` ${name} `), `${dimension} ${row.id}: ${name}`);
      for (const [, name, op] of text.matchAll(/\b(game|look|test) op=(input|strip|movie)\b/g)) {
        if (op !== "movie") assert.ok(all.includes(` ${name} ${op} `), `${dimension} ${row.id}: ${name} op=${op}`);
      }
    }
  }
  const robot = stepList({ idea: { ...IDEA, dimension: "3d" }, plan: PLAN }).find((r) => r.id === "robot-test");
  assert.doesNotMatch(`${robot.title} ${robot.what}`, /let (the )?robots?|robot play the/i);
});
