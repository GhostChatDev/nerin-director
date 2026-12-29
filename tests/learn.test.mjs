import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import tool from "../tools/learn.mjs";
import { ctxFor, tmpGame } from "./helpers.mjs";

const run = (game, args) => tool.run(args, ctxFor(game));
const mark = (step, proof, marks) => ({ step, at: `2027-01-01T00:00:0${proof}Z`, judge: "kim", proof: `p${proof}`, marks, note: "" });
const numbers = (id, sha, falls_per_run) => ({ id, at: `2027-01-02T00:00:0${id}Z`, step: "players", commit: `c${id}`, files: [{ path: "a", sha256: sha }], runs: 3, falls_per_run, finished_percent: 50, minutes: 4 });
function game(t) {
  const dir = tmpGame(t);
  ctxFor(dir).change((s) => {
    s.done.push({ id: "hero", at: "2027-01-01T00:00:00Z" });
    s.step = "players";
    s.marks.push(mark("hero", 1, { hero: 5 }), mark("hero", 2, { hero: 8 }));
    s.numbers.push(numbers(1, "x", 4), numbers(2, "y", 1.5));
  });
  return dir;
}
const file = (dir) => path.join(dir, "director/LESSONS.md");
const GOOD = { step: "hero", lesson: "Bigger head and one bright scarf made the hero clear.", measure: "hero", before: 5, after: 8 };

test("keeps a lesson whose two marks are in the records, and only proposes", async (t) => {
  const dir = game(t);
  const out = await run(dir, GOOD);
  assert.match(out, /proposal/i);
  assert.match(fs.readFileSync(file(dir), "utf8"), /Bigger head.*\n.*hero 5 then 8/);
  assert.equal(ctxFor(dir).read().lessons.length, 1);
});

test("keeps a lesson with players' numbers", async (t) => {
  const dir = game(t);
  await run(dir, { ...GOOD, step: "players", measure: "falls_per_run", before: 4, after: 1.5, lesson: "A wider ledge." });
  assert.match(fs.readFileSync(file(dir), "utf8"), /falls_per_run 4 then 1\.5/);
});

test("refuses without proof in the records", async (t) => {
  const dir = game(t);
  for (const bad of [
    { ...GOOD, after: 9 }, { ...GOOD, before: 8, after: 5 }, { ...GOOD, step: "boss" }, { ...GOOD, step: "nonsense" },
    { ...GOOD, measure: "weight" }, { ...GOOD, measure: "luck" }, { ...GOOD, lesson: "  " }, { ...GOOD, before: "5" },
    { step: "hero", lesson: "No numbers." }, { ...GOOD, step: "players", measure: "falls_per_run", before: 1.5, after: 4 },
  ]) {
    await assert.rejects(async () => run(dir, bad), Error, JSON.stringify(bad));
  }
  assert.equal(fs.existsSync(file(dir)), false);
});

test("numbers from the same logs are not before and after", async (t) => {
  const dir = game(t);
  ctxFor(dir).change((s) => { s.numbers = [numbers(1, "x", 4), numbers(2, "x", 4)]; });
  await assert.rejects(async () => run(dir, { ...GOOD, step: "players", measure: "falls_per_run", before: 4, after: 4 }));
});

test("never writes over a person's lessons, and keeps one lesson once", async (t) => {
  const dir = game(t);
  fs.mkdirSync(path.join(dir, "director"), { recursive: true });
  fs.writeFileSync(file(dir), "my own notes\n");
  await run(dir, GOOD);
  assert.match(fs.readFileSync(file(dir), "utf8"), /^my own notes\n[\s\S]*Bigger head/);
  assert.match(await run(dir, GOOD), /already/);
  assert.equal(ctxFor(dir).read().lessons.length, 1);
});

test("never changes the steps file and stays short", async (t) => {
  const steps = new URL("../steps.json", import.meta.url);
  const before = fs.readFileSync(steps, "utf8");
  await run(game(t), GOOD);
  assert.equal(fs.readFileSync(steps, "utf8"), before);
  const texts = tool.description + Object.values(tool.inputSchema.properties).map((p) => p.description || "").join("");
  assert.ok(texts.length <= 600);
});
