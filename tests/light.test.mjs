// A Remi Studio Light that its own installer put on the computer. Stand-ins only, so no studio is needed on this computer.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { appFile, STUDIOS } from "../lib/connect_apps.mjs";
import { ROOT, tmpGame } from "./helpers.mjs";

const LIGHT = STUDIOS.remi.repo;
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

test("the full studio that an installer left there is not taken for Light", (t) => {
  const into = folder(t), b = box(t);
  studio(path.join(b.home, ".remi-studio/studio"), "remi");
  assert.match(ok(connect(b, "claude-code", "--game", b.game, "--into", into)), /GhostChatDev\/remi-studio-light +into/);
});
