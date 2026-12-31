// A whole tiny game, played through the MCP server the way an AI app would: only tool calls and files.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { IDEA, PLAN, SERVER, serve, tmpGame } from "./helpers.mjs";
import { put } from "./proofs.mjs";

const at = (env, ...places) => [process.env[env], ...places].find((p) => p && fs.existsSync(p));
const OTHERS = {
  "Ghost Game Skills": [at("NERIN_SKILLS", path.resolve("../ghost-game-skills")), "mcp/server.mjs", (dir) => ["--game", dir]],
  "Comet Kit": [at("NERIN_COMET", path.resolve("../comet-kit")), "mcp/server.mjs", (dir) => ["--out", dir]],
  "Remi Studio": [at("NERIN_REMI", path.resolve("../remi-2d-and-3d-studio")), "tools/godot/server.mjs", () => []],
};
const EXT = { picture: "png", film: "gif", test: "txt" };
const ORDER = ["grayboxes", "hero", "first-room", "look", "rooms-2-3", "rooms-4", "boss", "sound", "robot-test", "phone", "players", "publish"];

test("a tiny game from the first words to the board", async (t) => {
  const game = tmpGame(t);
  const git = (...a) => execFileSync("git", ["-C", game, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { stdio: "pipe" });
  git("init", "-q");
  put({ game }, "main.gd", "extends Node");
  git("add", "main.gd");
  git("commit", "-qm", "start");

  const ask = serve(t, SERVER, ["--game", game]);
  await ask("initialize", { protocolVersion: "2025-03-26" });
  assert.equal((await ask("tools/list")).result.tools.length, 11);
  const call = async (name, args = {}) => {
    const got = (await ask("tools/call", { name, arguments: args })).result;
    return { text: got.content[0].text, error: !!got.isError };
  };
  const ok = async (name, args) => {
    const got = await call(name, args);
    assert.equal(got.error, false, `${name}: ${got.text}`);
    return got.text;
  };
  const no = async (name, args, why) => {
    const got = await call(name, args);
    assert.equal(got.error, true, `${name} should refuse: ${got.text}`);
    assert.match(got.text, why);
  };
  const seen = [];
  const next = async (id) => {
    const text = await ok("next_step");
    seen.push(text);
    if (id) assert.match(text, new RegExp(`\\[id ${id}\\]`), text);
    return text;
  };
  let n = 0;
  const make = (type) => put({ game }, `proof/${++n}.${EXT[type]}`, type === "test" ? `All green: 2, ${n} checks, 1 s` : `${type} ${n}`);
  const hand = (files) => ok("hand_in", { files, by: "builder" });
  const judge = (marks) => ok("save_mark", { judge: "second pair of eyes", marks });
  const age = (rel) => { const past = new Date(Date.now() - 3600_000); fs.utimesSync(path.join(game, rel), past, past); return rel; };

  // the idea, with parts missing
  await next("idea");
  const { kind, world, ...part } = IDEA;
  const questions = await ok("start_game", part);
  assert.match(questions, /What kind of game\?/);
  assert.match(questions, /Where does it happen\?/);
  assert.ok((questions.match(/^\d\. /gm) || []).length <= 3);
  assert.equal(fs.existsSync(path.join(game, "director/GAME.md")), false);
  assert.match(await ok("start_game", { kind, world }), /Wrote director\/GAME\.md/);

  // a plan that fails, then one that passes
  await next("plan");
  await ok("start_game", { ...PLAN, jobs: ["hits"], rooms: PLAN.rooms.map((r) => ({ ...r, trick: "same", minutes: 4 })) });
  const fail = await ok("check_plan");
  assert.match(fail, /^FAIL/);
  for (const why of [/at least 3 jobs/, /same trick/, /at most 10 minutes/]) assert.match(fail, why);
  await next("plan");
  await ok("start_game", PLAN);
  assert.match(await ok("check_plan"), /^PASS/);
  assert.match(await next("plan"), /Still missing: the person's yes/);
  await ok("person_says", { words: "yes, build that", kind: "yes" });

  // gray boxes: no next step without proof, old proof refused, a low mark, a mend
  await next("grayboxes");
  await next("grayboxes");
  await no("hand_in", { files: [age(make("film"))], by: "builder" }, /older than this step/);
  const spare = make("film");
  await hand([make("film"), make("test")]);
  assert.match(await next("grayboxes"), /Still missing: a mark/);
  const brief = await ok("judge");
  assert.match(brief, /calm, then brave/);
  assert.doesNotMatch(brief, /long hook pole|Lamp Road|windy hill town/);
  await no("save_mark", { judge: "Builder", marks: { weight: 9, hits: 9 } }, /may not mark/);
  age(spare);
  await judge({ weight: 4, hits: 8 });
  assert.match(await next("grayboxes"), /Mend the weakest: movement has weight \(4 of 10\)/);
  await no("save_mark", { judge: "a third", marks: { weight: 9, hits: 9 } }, /already/);
  await no("hand_in", { files: [spare], by: "builder" }, /older than|before the low mark/);
  await hand([make("film"), make("test")]);
  await judge({ weight: 8, hits: 8 });

  // the hero: a yes is needed, and a complaint goes first
  await next("hero");
  await hand([make("picture")]);
  await judge({ hero: 8, own: 8 });
  assert.match(await next("hero"), /Still missing: the person's yes/);
  const words = "the jump feels floaty, i dont like it";
  await ok("person_says", { words, kind: "complaint" });
  assert.ok((await next("fix-2")).includes(words));
  assert.match(await ok("show_board"), /Mending/);
  put({ game }, "main.gd", "extends Node # jump mended");
  git("commit", "-qam", "mend the jump");
  await hand([make("film")]);
  assert.match(await next("hero"), /no longer counts, the game has a new commit/);
  await hand([make("picture")]);
  await judge({ hero: 8, own: 8 });
  await ok("person_says", { words: "yes, the second one", kind: "yes" });

  // the Director's own records may be committed without losing anything
  git("add", "director");
  git("commit", "-qm", "records");

  // every other step, in order, each with what it asks for
  const order = ["grayboxes", "hero"];
  for (let text = await next("first-room"); !text.startsWith("FINISHED"); text = await next()) {
    const id = /\[id ([\w-]+)\]/.exec(text)[1];
    assert.ok(!order.includes(id), `${id} is given again:\n${text}`);
    order.push(id);
    const types = /^Proof to hand in: ([a-z, ]+) \(/m.exec(text)[1].split(", ");
    if (types.includes("data")) {
      assert.match(await ok("player_numbers"), /nerin\/player_log\.gd/);
      const log = [["a", 5, "enter"], ["a", 40, "fall"], ["a", 90, "end"], ["b", 6, "enter"], ["b", 50, "fall"], ["c", 7, "enter"]]
        .map(([run, seconds, event]) => JSON.stringify({ run, room: "room2", event, seconds })).join("\n");
      put({ game }, "logs/friends.jsonl", log);
      const numbers = await ok("player_numbers", { files: ["logs/friends.jsonl"] });
      assert.match(numbers, /stand on 3 runs/);
      assert.match(numbers, /"room2": 2 falls in 2 of 3 runs/);
      await hand(["logs/friends.jsonl"]);
    } else await hand(types.map(make));
    const marks = /^Marks: ([a-z, ]+)\./m.exec(text)?.[1].split(", ");
    if (marks) await judge(Object.fromEntries(marks.map((m) => [m, 8])));
    if (/person's yes is needed/.test(text)) {
      assert.match(await next(id), /Still missing: the person's yes/);
      await ok("person_says", { words: `yes, ${id} is good`, kind: "yes" });
    }
  }
  assert.deepEqual(order, ORDER);

  // the lesson, only with proof
  const lesson = { step: "grayboxes", lesson: "a wind up before the strike gives weight", measure: "weight", before: 4 };
  await no("learn", { ...lesson, after: 10 }, /did not keep it/);
  assert.match(await ok("learn", { ...lesson, after: 8 }), /proposal/);
  assert.match(fs.readFileSync(path.join(game, "director/LESSONS.md"), "utf8"), /weight 4 then 8/);

  // the board and the person's words
  assert.match(await ok("show_board"), /Now: Finished/);
  const board = fs.readFileSync(path.join(game, "director/board.html"), "utf8");
  for (const has of ["Lamp Road", "14 of 14 steps done", "a wind up before the strike", "yes, players is good"]) assert.match(board, new RegExp(has));
  assert.doesNotMatch(board, /<script|https?:\/\//);
  assert.ok(fs.readFileSync(path.join(game, "director/PERSON.md"), "utf8").includes(`> ${words}`));

  // every studio, tool, op and skill that next_step named is real
  const text = seen.join("\n");
  for (const [studio, [dir, server, args]] of Object.entries(OTHERS)) {
    const named = [...text.matchAll(new RegExp(`^${studio} tools(?: and ops)?: (.+)$`, "gm"))].flatMap((m) => m[1].split("; "));
    assert.ok(named.length, `no step named ${studio}`);
    if (!dir) { t.diagnostic(`${studio} is not on this computer: its names are not checked`); continue; }
    const other = serve(t, path.join(dir, server), args(tmpGame(t)));
    await other("initialize", { protocolVersion: "2025-03-26" });
    const tools = (await other("tools/list")).result.tools;
    for (const use of new Set(named)) {
      const [name, ...more] = use.split(" ");
      const tool = tools.find((x) => x.name === name);
      assert.ok(tool, `${studio} has no tool for "${use}"`);
      for (const [key, value] of more.map((w) => w.split("="))) {
        const allowed = tool.inputSchema.properties[key]?.enum;
        if (allowed) assert.ok(allowed.includes(value), `${studio}: ${use}`);
      }
    }
    if (studio !== "Ghost Game Skills") continue;
    const skills = (await other("tools/call", { name: "list_skills", arguments: {} })).result.content[0].text;
    const read = [...text.matchAll(/^Read first \(Ghost Game Skills, get_skill\): (.+)\.$/gm)].flatMap((m) => m[1].split(", "));
    for (const skill of new Set(read)) assert.match(skills, new RegExp(`^${skill}:`, "m"), skill);
  }
});
