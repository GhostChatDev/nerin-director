// The command door (studio.mjs): the same tools as the server, from a read-only studio, with short answers.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { IDEA, PLAN, ROOT, serve, SERVER, tmpGame } from "./helpers.mjs";

const run = (cwd, args, studio = ROOT) => {
  const got = spawnSync(process.execPath, [path.join(studio, "studio.mjs"), ...args], { cwd, encoding: "utf8", timeout: 30000 });
  return { out: got.stdout, code: got.status, err: got.stderr };
};
const files = (dir) => fs.readdirSync(dir, { recursive: true }).map(String).sort();

test("both doors have the same tools, and the list is short", async (t) => {
  const game = tmpGame(t), ask = serve(t, SERVER, ["--game", game]);
  await ask("initialize", { protocolVersion: "2025-03-26" });
  const names = (await ask("tools/list")).result.tools.map((x) => x.name);
  const { out, code } = run(game, []);
  assert.equal(code, 0);
  assert.deepEqual([...out.matchAll(/^- (\w+): /gm)].map((m) => m[1]), names);
  assert.ok(out.length < 4000, String(out.length));
  for (const n of names) assert.match(run(game, ["help", n]).out, /"type":"object"/);
  assert.deepEqual(files(game), [], "asking for help writes nothing");
});

test("a game is begun from a studio nobody can write in, and only the game folder changes", (t) => {
  const box = tmpGame(t), studio = path.join(box, "refs/GhostChatDev/nerin-director"), game = path.join(box, "my game");
  fs.mkdirSync(game);
  fs.cpSync(ROOT, studio, { recursive: true, filter: (f) => !/[\\/]\.git([\\/]|$)/.test(f) });
  const before = files(studio);
  for (const f of ["", ...before]) fs.chmodSync(path.join(studio, f), fs.statSync(path.join(studio, f)).mode & 0o555);
  try {
    assert.match(run(game, ["next_step"], studio).out, /idea/i);
    fs.writeFileSync(path.join(game, "idea.json"), JSON.stringify({ ...IDEA, ...PLAN }));
    const made = run(game, ["start_game", "@idea.json"], studio);
    assert.equal(made.code, 0, made.out + made.err);
    assert.match(made.out, /Wrote director\/GAME\.md/);
    assert.match(made.out, /Commit them with the game/);
    assert.ok(fs.existsSync(path.join(game, "director/ROOMS.md")));
    assert.deepEqual(files(studio), before);
  } finally { for (const f of ["", ...before]) fs.chmodSync(path.join(studio, f), 0o755); } // so the folder can be removed
});

test("a wrong call says what to do, on one line, with exit code 1", (t) => {
  const game = tmpGame(t);
  for (const [args, says] of [
    [["nex_step"], /There is no tool "nex_step"\. There are: start_game/],
    [["start_game", "{hero: a}"], /not JSON.*@args\.json/],
    [["start_game", "[1]"], /one JSON object/],
    [["start_game", "@none.json"], /none\.json/],
    [["start_game", "{}", "x"], /Too many words/],
    [["next_step", "--game", path.join(game, "nowhere")], /does not exist/],
  ]) {
    const { out, code } = run(game, args);
    assert.equal(code, 1, args.join(" "));
    assert.match(out, says);
    assert.doesNotMatch(out, /\n {4}at /);
  }
  assert.match(run(ROOT, ["next_step"]).out, /studio's own folder/);
  assert.ok(!fs.existsSync(path.join(ROOT, "director")));
});

test("a very long answer is cut, and the whole of it is in a file", (t) => {
  const box = tmpGame(t), studio = path.join(box, "s"), game = path.join(box, "g");
  fs.mkdirSync(game);
  fs.cpSync(ROOT, studio, { recursive: true, filter: (f) => !/[\\/](\.git|tests)([\\/]|$)/.test(f) });
  fs.writeFileSync(path.join(studio, "tools/long.mjs"), 'export default { name: "long", description: "x", inputSchema: { type: "object" }, run: () => "a".repeat(20000) + "END" };');
  const { out } = run(game, ["long"], studio), file = /the rest is in (\S+)/.exec(out)[1];
  t.after(() => fs.rmSync(path.dirname(file), { recursive: true, force: true }));
  assert.ok(out.length < 6000);
  assert.match(fs.readFileSync(file, "utf8"), /END/);
});
