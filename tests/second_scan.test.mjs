// What a second pair of eyes proved wrong: ways to be stuck, files and records that got lost, and more false alarms.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { commandsFor } from "../lib/commands.mjs";
import { change } from "../lib/connect_apps.mjs";
import { weak } from "../lib/cut.mjs";
import { ROBOT, TEST } from "../lib/robot.mjs";
import { stepList } from "../lib/steps.mjs";
import check from "../tools/check_plan.mjs";
import learn from "../tools/learn.mjs";
import next from "../tools/next_step.mjs";
import numbers from "../tools/player_numbers.mjs";
import start from "../tools/start_game.mjs";
import { ctxFor, IDEA, PLAN, ROOT, tmpGame } from "./helpers.mjs";
import { atGrayboxes, put } from "./proofs.mjs";

function at(t, id, bot = true) {
  const ctx = atGrayboxes(t);
  put(ctx, "godot/project.godot", "[application]");
  if (bot) put(ctx, "godot/tests/bot.gd", "extends RefCounted");
  goto(ctx, id);
  return ctx;
}
const goto = (ctx, id) => ctx.change((s) => { for (const r of stepList(s)) { if (r.id === id) break; if (!s.done.some((d) => d.id === r.id)) s.done.push({ id: r.id, at: ctx.now() }); } });
const read = (ctx, rel) => fs.readFileSync(ctx.path(rel), "utf8");

test("the robot asks only for the rooms that are to be there by now", (t) => {
  const ctx = at(t, "rooms-2-3");
  for (const [id, rooms] of [["rooms-2-3", 3], ["rooms-4", 4], ["boss", 5], ["robot-test", 5]]) {
    goto(ctx, id);
    next.run({}, ctx);
    assert.match(read(ctx, `godot/${TEST}`), new RegExp(`ROOMS: int = ${rooms} `), id);
  }
});

test("a game without a test player gets no robot, no commands for one, and is told so", (t) => {
  for (const id of ["rooms-2-3", "boss", "robot-test"]) {
    const ctx = Object.assign(at(t, id, false), { terminal: true });
    const text = next.run({}, ctx);
    assert.match(text, /tests\/bot\.gd is not there/, id);
    assert.doesNotMatch(text, /robot\.gd|every_room/, id);
    if (id !== "robot-test") assert.match(text, /hand_in .*shots\/film\.png/, id);
  }
});

test("many writers and a lock that a dead program left: nothing is lost", async (t) => {
  const dir = tmpGame(t), lock = path.join(dir, "l.lock"), count = path.join(dir, "n");
  const code = `import { locked } from ${JSON.stringify(new URL("../lib/lock.mjs", import.meta.url).href)}; import fs from "node:fs";
    while (Date.now() < Number(process.argv[1])) ;
    locked(${JSON.stringify(lock)}, () => { const n = Number(fs.readFileSync(${JSON.stringify(count)}, "utf8")); const e = Date.now() + 3; while (Date.now() < e) ; fs.writeFileSync(${JSON.stringify(count)}, String(n + 1)); });`;
  const dead = spawnSync(process.execPath, ["-e", "console.log(process.pid)"], { encoding: "utf8" }).stdout.trim();
  for (let round = 0; round < 8; round++) {
    fs.writeFileSync(count, "0"); fs.writeFileSync(lock, dead);
    const go = Date.now() + 400;
    await Promise.all(Array.from({ length: 6 }, () => new Promise((done) => { spawn(process.execPath, ["--input-type=module", "-e", code, String(go)], { stdio: "inherit" }).on("exit", done); })));
    assert.equal(fs.readFileSync(count, "utf8"), "6", `round ${round}`);
    assert.deepEqual(fs.readdirSync(dir).filter((f) => f.startsWith("l.lock")), []);
  }
});

test("connecting again keeps what a person added to an entry of ours", (t) => {
  const mine = path.join(tmpGame(t), "godot"); fs.writeFileSync(mine, "");
  const entries = Object.fromEntries(["ghost-game-skills", "comet-kit", "remi", "nerin-director"].map((n) => [n, { command: "node", args: ["/new/x.mjs"], env: { NERIN_CONNECT: "1", ...(n === "remi" ? { GODOT: "/found/godot" } : {}) } }]));
  const first = JSON.parse(change("", "mcpServers", entries).text);
  assert.equal(change(JSON.stringify(first), "mcpServers", entries).text, null);
  Object.assign(first.mcpServers.remi, { disabled: true, args: ["/old/x.mjs"] });
  Object.assign(first.mcpServers.remi.env, { MY_KEY: "a", GODOT: mine });
  const { remi } = JSON.parse(change(JSON.stringify(first), "mcpServers", entries).text).mcpServers;
  assert.deepEqual([remi.disabled, remi.env.MY_KEY, remi.env.GODOT, remi.args], [true, "a", mine, ["/new/x.mjs"]]);
  first.mcpServers.remi.env.GODOT = "/gone/godot";
  assert.equal(JSON.parse(change(JSON.stringify(first), "mcpServers", entries).text).mcpServers.remi.env.GODOT, "/found/godot", "a Godot that is gone is found anew");
});

test("connecting a game again finds the studios it was connected to, without --from", (t) => {
  const base = tmpGame(t), game = path.join(base, "game"), there = {};
  fs.mkdirSync(path.join(game, "director"), { recursive: true });
  for (const [id, server] of [["skills", "mcp/server.mjs"], ["comet", "mcp/server.mjs"], ["remi", "tools/godot/server.mjs"]]) {
    there[id] = path.join(base, id);
    fs.mkdirSync(path.dirname(path.join(there[id], server)), { recursive: true }); fs.writeFileSync(path.join(there[id], server), "");
  }
  fs.writeFileSync(path.join(game, "director/studios.json"), JSON.stringify(there));
  const said = spawnSync(process.execPath, [path.join(ROOT, "connect.mjs"), "claude-code", "--game", game], { encoding: "utf8", env: { ...process.env, HOME: base } }).stdout;
  assert.doesNotMatch(said, /from GitHub/);
  assert.ok(said.includes(path.join(there.remi, "tools/godot/server.mjs")), said);
});

test("update does not take a file of the Finder for a change, and names what was changed", (t) => {
  const base = tmpGame(t), from = path.join(base, "from"), into = path.join(base, "into");
  const git = (dir, ...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { stdio: "pipe" });
  fs.mkdirSync(path.join(from, "mcp"), { recursive: true }); fs.mkdirSync(into);
  fs.writeFileSync(path.join(from, "mcp/server.mjs"), "1"); git(from, "init", "-qb", "main"); git(from, "add", "-A"); git(from, "commit", "-qm", "a");
  const own = path.join(into, "comet-kit"); execFileSync("git", ["clone", "-q", from, own], { stdio: "pipe" });
  fs.writeFileSync(path.join(from, "mcp/server.mjs"), "2"); git(from, "commit", "-qam", "b");
  const run = () => spawnSync(process.execPath, [path.join(ROOT, "connect.mjs"), "update", "--into", into], { encoding: "utf8", env: { ...process.env, HOME: base } }).stdout;
  fs.writeFileSync(path.join(own, ".DS_Store"), "x"); fs.writeFileSync(path.join(own, "mcp/.DS_Store"), "x");
  assert.match(run(), /Comet Kit: was .*, now /);
  assert.equal(fs.readFileSync(path.join(own, "mcp/server.mjs"), "utf8"), "2");
  fs.writeFileSync(path.join(own, "notes.txt"), "x");
  assert.match(run(), /Comet Kit: left alone, it has changes or new files of yours \(notes\.txt\)/);
});

test("the name at the end may be a picture", () => {
  const shots = [{ film: "a", from: 0, beats: 16, kind: "special" }];
  assert.ok(!weak({ bpm: 120, fps: 30, shots, end: { title: "", picture: "logo.png", beats: 16 } }).some((w) => /No name/.test(w)));
  assert.ok(weak({ bpm: 120, fps: 30, shots, end: { title: "", picture: "", beats: 16 } }).some((w) => /No name/.test(w)));
});

test("rooms of any language stay apart in a play log", (t) => {
  const ctx = atGrayboxes(t);
  put(ctx, "a.jsonl", ["Грот", "洞窟", "Höhle"].map((room, n) => JSON.stringify({ run: "a", room, event: "fall", seconds: n })).join("\n"));
  const said = numbers.run({ files: ["a.jsonl"] }, ctx);
  for (const room of ["Грот", "洞窟", "Höhle"]) assert.ok(said.includes(`"${room}": 1 fall`), said);
  assert.match(fs.readFileSync(path.join(ROOT, "player_log.gd"), "utf8"), /\\\\p\{L\}/);
});

test("line ends of Windows make no file a person's own, and keep a PASS", (t) => {
  const ctx = ctxFor(tmpGame(t));
  start.run({ ...IDEA, ...PLAN }, ctx);
  assert.match(check.run({}, ctx), /^PASS/);
  const crlf = (rel) => fs.writeFileSync(ctx.path(rel), read(ctx, rel).replaceAll("\n", "\r\n"));
  for (const f of ["director/GAME.md", "director/ROOMS.md"]) crlf(f);
  assert.match(next.run({}, ctx), /Still missing: the person's yes/);
  assert.doesNotMatch(start.run({ boss: "the bell diver's sister" }, ctx), /I kept your/);
  assert.match(read(ctx, "director/GAME.md"), /sister/);
  const game = at(t, "rooms-2-3");
  next.run({}, game);
  for (const f of [ROBOT, TEST]) fs.writeFileSync(game.path(`godot/${f}`), read(game, `godot/${f}`).replaceAll("\n", "\r\n"));
  goto(game, "boss");
  assert.doesNotMatch(next.run({}, game), /left it/);
  assert.match(read(game, `godot/${TEST}`), /ROOMS: int = 5 /);
});

test("studio.mjs reads a JSON file of Windows, and an empty --game is not the folder one is in", (t) => {
  const dir = tmpGame(t), file = path.join(dir, "idea.json");
  const run = (...a) => spawnSync(process.execPath, [path.join(ROOT, "studio.mjs"), ...a], { cwd: dir, encoding: "utf8" });
  for (const data of [Buffer.from('\ufeff{"hero":"a cook"}'), Buffer.from('\ufeff{"hero":"a cook"}', "utf16le")]) {
    fs.writeFileSync(file, data);
    assert.match(run("start_game", `@${file}`).stdout, /What kind of game/);
  }
  const got = run("next_step", "--game", "");
  assert.equal(got.status, 1);
  assert.match(got.stdout, /--game/);
});

test("8 before and 8 after teach nothing", (t) => {
  const ctx = atGrayboxes(t);
  ctx.change((s) => { s.marks.push(...["a", "b"].map((proof) => ({ step: "grayboxes", at: ctx.now(), judge: "j", proof, marks: { weight: 8 } }))); });
  assert.throws(() => learn.run({ step: "grayboxes", lesson: "x", measure: "weight", before: 8, after: 8 }, ctx), /same/);
});

const ff = spawnSync("ffmpeg", ["-version"]).status === 0;
test("trailer.mjs never writes over a film of the person, and keeps the old trailer when a cut fails", { skip: !ff && "no ffmpeg" }, (t) => {
  const ctx = ctxFor(tmpGame(t));
  fs.mkdirSync(ctx.path("films"));
  spawnSync("ffmpeg", ["-loglevel", "error", "-f", "lavfi", "-i", "testsrc=s=320x180:r=30", "-t", "6", "-pix_fmt", "yuv420p", ctx.path("films/a.mp4")]);
  const plan = (more) => put(ctx, "director/trailer.json", JSON.stringify({ size: [320, 180], fps: 30, music: "", bpm: 120, out: "store/trailer.mp4", shots: [{ kind: "special", film: "films/a.mp4", from: 0, beats: 4 }], end: { title: "A", beats: 4 }, ...more }));
  const run = () => spawnSync(process.execPath, [path.join(ROOT, "trailer.mjs"), "--game", ctx.game], { encoding: "utf8" });
  const film = fs.readFileSync(ctx.path("films/a.mp4"));
  plan({ out: "films/a.mp4" });
  assert.match(run().stderr, /films\/a\.mp4/);
  assert.ok(fs.readFileSync(ctx.path("films/a.mp4")).equals(film));
  put(ctx, "store/trailer.mp4", "my own cut");
  plan();
  assert.match(run().stderr, /I did not make/);
  assert.equal(read(ctx, "store/trailer.mp4"), "my own cut");
  fs.rmSync(ctx.path("store/trailer.mp4"));
  assert.match(run().stdout, /^CUT/);
  assert.match(run().stdout, /^CUT/, "its own trailer it may make again");
  const good = fs.readFileSync(ctx.path("store/trailer.mp4"));
  put(ctx, "bad.ogg", "no music"); plan({ music: "bad.ogg" });
  assert.notEqual(run().status, 0);
  assert.ok(fs.readFileSync(ctx.path("store/trailer.mp4")).equals(good));
  assert.deepEqual(fs.readdirSync(ctx.path("store")), ["trailer-sheet.jpg", "trailer.mp4"], "nothing else is left beside it");
});
