// Guards that could be taken out without any test noticing.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { change, writeSettings } from "../lib/connect_apps.mjs";
import { fetchStudio } from "../lib/connect_get.mjs";
import { planPart, line } from "../lib/plan.mjs";
import hand from "../tools/hand_in.mjs";
import next from "../tools/next_step.mjs";
import save from "../tools/save_mark.mjs";
import { ctxFor, tmpGame } from "./helpers.mjs";
import { atGrayboxes, put } from "./proofs.mjs";

const CONNECT = fileURLToPath(new URL("../connect.mjs", import.meta.url));
const green = (ctx) => put(ctx, "out.txt", "All green: 1, 1 check, 0 s");

test("a mark counts only for the proof it judged", (t) => {
  const ctx = atGrayboxes(t);
  hand.run({ files: [put(ctx, "a.gif", "a"), green(ctx)], by: "b" }, ctx);
  save.run({ judge: "other", marks: { weight: 9, hits: 9 } }, ctx);
  hand.run({ files: [put(ctx, "b.gif", "unjudged"), green(ctx)], by: "b" }, ctx);
  assert.match(next.run({}, ctx), /\[id grayboxes\][\s\S]*Still missing: a mark/);
});

test("empty and huge proof files are refused", (t) => {
  const ctx = atGrayboxes(t);
  put(ctx, "empty.txt", "");
  assert.throws(() => hand.run({ files: ["empty.txt"], by: "b" }, ctx), /empty/);
  put(ctx, "huge.gif");
  fs.truncateSync(path.join(ctx.game, "huge.gif"), 200 * 1024 * 1024 + 1);
  assert.throws(() => hand.run({ files: ["huge.gif"], by: "b" }, ctx), /too big/);
});

test("a file too big to read is not read", (t) => {
  const ctx = ctxFor(tmpGame(t));
  put(ctx, "a.txt", "12345");
  assert.throws(() => ctx.readText("a.txt", 4), /too big/);
});

test("the state file is put in place whole, never written into", { skip: process.platform === "win32" }, (t) => {
  const ctx = ctxFor(tmpGame(t));
  ctx.change((s) => { s.idea.hero = "one"; });
  fs.linkSync(ctx.path("director/state.json"), path.join(ctx.game, "kept.json"));
  ctx.change((s) => { s.idea.hero = "two"; });
  assert.match(fs.readFileSync(path.join(ctx.game, "kept.json"), "utf8"), /"one"/);
});

test("a pipe cannot break the room table, and control characters leave a line", () => {
  assert.equal(planPart({ rooms: [{ what: "a|b", trick: "c|d", foes: "e", minutes: 1 }] }).rooms[0].what, "a/b");
  assert.equal(line("a\n# b\u2028c\x1b"), "a # b c");
});

test("a settings file of an unknown shape is left alone", () => {
  for (const old of ["[]", '{"mcpServers": []}', '{"mcpServers": "x"}']) assert.throws(() => change(old, "mcpServers", null), /changed nothing/, old);
});

test("a settings link that leads nowhere is refused, and a file keeps its mode", { skip: process.platform === "win32" }, (t) => {
  const dir = tmpGame(t);
  fs.symlinkSync(path.join(dir, "gone"), path.join(dir, "link.json"));
  assert.throws(() => writeSettings(path.join(dir, "link.json"), null, "{}"), /nowhere/);
  assert.ok(fs.lstatSync(path.join(dir, "link.json")).isSymbolicLink());
  const file = path.join(dir, "s.json");
  fs.writeFileSync(file, "{}");
  fs.chmodSync(file, 0o640);
  writeSettings(file, "{}", "{}\n");
  assert.equal(fs.statSync(file).mode & 0o777, 0o640);
});

test("a comet folder that is a link out of the game stops connect", { skip: process.platform === "win32" }, (t) => {
  const game = tmpGame(t), outside = tmpGame(t), from = tmpGame(t);
  for (const f of ["ghost-game-skills/mcp/server.mjs", "comet-kit/mcp/server.mjs", "remi-2d-and-3d-studio/tools/godot/server.mjs"]) put({ game: from }, f, "x");
  fs.symlinkSync(outside, path.join(game, "comet"));
  const got = spawnSync(process.execPath, [CONNECT, "cursor", "--game", game, "--from", from, "--write"], { encoding: "utf8" });
  assert.equal(got.status, 1);
  assert.match(got.stdout, /leads outside/);
  assert.equal(fs.existsSync(path.join(game, ".cursor")), false);
});

test("a download never touches a folder that is there, and never stops to ask for a password", { skip: process.platform === "win32" }, (t) => {
  const dir = tmpGame(t), bin = tmpGame(t), seen = path.join(dir, "env.txt");
  fs.writeFileSync(path.join(bin, "git"), `#!/bin/sh\necho "$GIT_TERMINAL_PROMPT $@" >> "${seen}"\nexit 1\n`, { mode: 0o755 });
  fs.writeFileSync(path.join(bin, "gh"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  const old = process.env.PATH;
  t.after(() => { process.env.PATH = old; });
  process.env.PATH = bin;
  delete process.env.GIT_TERMINAL_PROMPT; // this computer may set it itself
  const studio = { repo: "x", server: "s.mjs" };
  fs.mkdirSync(path.join(dir, "there"));
  assert.equal(fetchStudio(studio, path.join(dir, "there")), false);
  assert.equal(fs.existsSync(seen), false, "nothing was run for a folder that is there");
  assert.equal(fetchStudio(studio, path.join(dir, "new")), false);
  assert.match(fs.readFileSync(seen, "utf8"), /^0 clone/);
});
