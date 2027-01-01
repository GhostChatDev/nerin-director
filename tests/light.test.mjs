// Remi Studio Light in place of the full Remi Studio. Stand-ins only, so no studio is needed on this computer.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { appFile, STUDIOS } from "../lib/connect_apps.mjs";
import { ROOT, tmpGame } from "./helpers.mjs";

const FULL = STUDIOS.remi.repo, LIGHT = "remi-studio-light";
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

function box(t) {
  const home = tmpGame(t), game = tmpGame(t);
  const env = { ...process.env, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: path.join(home, ".config"), APPDATA: path.join(home, "AppData/Roaming") };
  delete env.GODOT;
  return { home, game, env };
}
const connect = (b, ...args) => spawnSync(process.execPath, [path.join(ROOT, "connect.mjs"), ...args], { env: b.env, encoding: "utf8", timeout: 60000 });
const ok = (got) => { assert.equal(got.status, 0, got.stdout + got.stderr); return got.stdout; };

// A stand-in for a studio in `dir`. Light is known by its own tools beside the Godot ones.
function studio(dir, id, light = false) {
  put(path.join(dir, STUDIOS[id].server), "// stand-in\n");
  if (light) put(path.join(dir, "light/tools.mjs"), "// stand-in\n");
  return dir;
}
function folder(t, ...remis) {
  const top = tmpGame(t);
  for (const id of ["skills", "comet"]) studio(path.join(top, STUDIOS[id].repo), id);
  for (const repo of remis) studio(path.join(top, repo), "remi", repo === LIGHT);
  return top;
}
const server = (b) => read(path.join(b.game, ".mcp.json")).mcpServers.remi.args[0];
const in_ = (top, repo) => path.join(top, repo, STUDIOS.remi.server);

test("with both there the full studio is taken, --light takes the small one", (t) => {
  const from = folder(t, FULL, LIGHT), b = box(t);
  ok(connect(b, "claude-code", "--game", b.game, "--from", from, "--write"));
  assert.equal(server(b), in_(from, FULL));
  ok(connect(b, "claude-code", "--game", b.game, "--from", from, "--light", "--write"));
  assert.equal(server(b), in_(from, LIGHT));
});

test("with only Light there, it is taken without a word", (t) => {
  const from = folder(t, LIGHT), b = box(t);
  ok(connect(b, "claude-code", "--game", b.game, "--from", from, "--write"));
  assert.equal(server(b), in_(from, LIGHT));
});

test("--light fetches Light when it is nowhere, also where the full studio was fetched", (t) => {
  const into = folder(t, FULL), b = box(t);
  const said = ok(connect(b, "claude-code", "--game", b.game, "--into", into, "--light"));
  assert.match(said, /GhostChatDev\/remi-studio-light +into/);
  assert.doesNotMatch(said, /remi-2d-and-3d-studio/);
});

test("ghost-code: --light does not keep the full studio that was written before", (t) => {
  const from = folder(t, FULL), into = folder(t, LIGHT), b = box(t);
  ok(connect(b, "ghost-code", "--game", b.game, "--from", from, "--write"));
  ok(connect(b, "ghost-code", "--game", b.game, "--into", into, "--light", "--write"));
  assert.equal(read(path.join(b.game, "director/studios.json")).remi, path.join(into, LIGHT));
});

test("a Light that its own installer put there is used, not fetched a second time", (t) => {
  const into = folder(t), b = box(t);
  const own = studio(path.join(b.home, ".remi-studio/studio"), "remi", true);
  const said = ok(connect(b, "claude-code", "--game", b.game, "--into", into, "--write"));
  assert.doesNotMatch(said, /Getting|With --write I get/);
  assert.equal(server(b), path.join(own, STUDIOS.remi.server));
});

test("the entry Light's installer wrote is taken over, and off gives it back", (t) => {
  const from = folder(t, LIGHT), b = box(t);
  const file = appFile("claude-desktop", process.platform, b.home, b.env, b.game);
  const theirs = { command: "/usr/local/bin/node", args: [path.join(b.home, ".remi-studio/studio/mcp.mjs")], env: { REMI_GAMES: path.join(b.home, "games") } };
  put(file, JSON.stringify({ mcpServers: { remi: theirs } }));
  const said = ok(connect(b, "claude-desktop", "--game", b.game, "--from", from, "--write"));
  assert.match(said, /remi: you have this one already/);
  assert.equal(read(file).mcpServers.remi.args[0], in_(from, LIGHT));
  ok(connect(b, "off", "claude-desktop", "--write"));
  assert.deepEqual(read(file).mcpServers, { remi: theirs });
});

test("update brings a fetched Light up to date", (t) => {
  const top = tmpGame(t), up = path.join(top, "github"), into = path.join(top, "studios");
  const git = (...args) => execFileSync("git", ["-C", up, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" });
  studio(up, "remi", true);
  git("init", "-q", "-b", "main");
  git("add", "-A", "-f");
  git("commit", "-qm", "one");
  execFileSync("git", ["clone", "-q", "--depth", "1", pathToFileURL(up).href, path.join(into, LIGHT)]);
  put(path.join(up, "news.txt"), "two\n");
  git("add", "-A", "-f");
  git("commit", "-qm", "two");
  const b = box(t);
  const said = ok(connect(b, "update", "--into", into));
  assert.match(said, /^Remi Studio Light: was .* now /m);
  assert.doesNotMatch(said, /^Remi Studio: /m);
  assert.ok(fs.existsSync(path.join(into, LIGHT, "news.txt")));
});

test("update takes no --light", (t) => {
  const got = connect(box(t), "update", "--light");
  assert.equal(got.status, 1);
  assert.match(got.stdout, /update goes by itself/);
});
