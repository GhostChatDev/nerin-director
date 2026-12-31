import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { APPS, appFile, STUDIOS } from "../lib/connect_apps.mjs";
import { tmpGame } from "./helpers.mjs";

const CONNECT = fileURLToPath(new URL("../connect.mjs", import.meta.url));
const HERE = path.dirname(CONNECT);
const NAMES = ["ghost-game-skills", "comet-kit", "remi", "nerin-director"];

// Everything a test run may write lies in scratch folders: a home of its own, so no real setting is touched.
function scratch(t) {
  const home = tmpGame(t), game = tmpGame(t);
  const env = { ...process.env, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: path.join(home, ".config"), APPDATA: path.join(home, "AppData/Roaming") };
  delete env.GODOT;
  return { home, game, env };
}
const connect = (box, args) => spawnSync(process.execPath, [CONNECT, ...args], { env: box.env, encoding: "utf8", timeout: 60000 });
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };

// Four small stand-ins, so these tests need no studio on the computer.
function fakes(t) {
  const top = tmpGame(t);
  for (const s of Object.values(STUDIOS)) put(path.join(top, s.repo, s.server), "// stand-in\n");
  return top;
}

test("knows where each app keeps its settings on each system", () => {
  assert.equal(appFile("claude-desktop", "darwin", "/Users/a", {}, "/g"), "/Users/a/Library/Application Support/Claude/claude_desktop_config.json");
  assert.equal(appFile("claude-desktop", "win32", "C:\\Users\\a", {}, "C:\\g"), "C:\\Users\\a\\AppData\\Roaming\\Claude\\claude_desktop_config.json");
  assert.equal(appFile("claude-desktop", "linux", "/home/a", {}, "/g"), "/home/a/.config/Claude/claude_desktop_config.json");
  assert.equal(appFile("claude-code", "linux", "/home/a", {}, "/g"), "/g/.mcp.json");
  assert.equal(appFile("cursor", "linux", "/home/a", {}, "/g"), "/g/.cursor/mcp.json");
  assert.equal(appFile("vscode", "linux", "/home/a", {}, "/g"), "/g/.vscode/mcp.json");
});

for (const app of ["claude-code", "claude-desktop", "cursor", "vscode"]) {
  test(`${app}: shows first, writes with --write, keeps others, twice, off`, (t) => {
    const box = scratch(t), from = fakes(t);
    const file = appFile(app, process.platform, box.home, box.env, box.game);
    const key = APPS[app].key;
    const old = JSON.stringify({ theme: "dark", [key]: { mine: { command: "x", args: ["y"] } } });
    put(file, old);
    const args = [app, "--game", box.game, "--from", from];

    const shown = connect(box, args);
    assert.equal(shown.status, 0, shown.stderr + shown.stdout);
    assert.match(shown.stdout, /--write/);
    for (const name of NAMES) assert.match(shown.stdout, new RegExp(name));
    assert.equal(fs.readFileSync(file, "utf8"), old);
    assert.equal(fs.existsSync(file + ".bak"), false);

    const first = connect(box, [...args, "--write"]);
    assert.equal(first.status, 0, first.stderr + first.stdout);
    const got = read(file);
    assert.equal(got.theme, "dark");
    assert.deepEqual(got[key].mine, { command: "x", args: ["y"] });
    assert.deepEqual(Object.keys(got[key]).sort(), ["mine", ...NAMES].sort());
    assert.equal(got[key].remi.type, app === "vscode" ? "stdio" : undefined);
    assert.equal(got[key].remi.env.REMI_GAMES, box.game);
    assert.equal(fs.readFileSync(file + ".bak", "utf8"), old);

    const text = fs.readFileSync(file, "utf8");
    assert.match(connect(box, [...args, "--write"]).stdout, /nothing to change/i);
    assert.equal(fs.readFileSync(file, "utf8"), text);
    assert.equal(fs.existsSync(file + ".bak2"), false);

    assert.equal(connect(box, ["off", app, "--game", box.game]).status, 0);
    assert.equal(fs.readFileSync(file, "utf8"), text);
    const off = connect(box, ["off", app, "--game", box.game, "--write"]);
    assert.equal(off.status, 0, off.stderr + off.stdout);
    assert.deepEqual(read(file), JSON.parse(old));
    assert.equal(fs.readFileSync(file + ".bak", "utf8"), old);
    assert.equal(fs.readFileSync(file + ".bak2", "utf8"), text);
  });
}

test("a new file is made when there is none", (t) => {
  const box = scratch(t);
  assert.equal(connect(box, ["claude-code", "cursor", "--game", box.game, "--from", fakes(t), "--write"]).status, 0);
  assert.equal(Object.keys(read(path.join(box.game, ".mcp.json")).mcpServers).length, 4);
  assert.equal(Object.keys(read(path.join(box.game, ".cursor/mcp.json")).mcpServers).length, 4);
});

test("leaves a file it cannot read and a server of the same name that is someone's own", (t) => {
  const box = scratch(t), from = fakes(t), file = path.join(box.game, ".mcp.json");
  put(file, "// a comment\n{}\n");
  const bad = connect(box, ["claude-code", "--game", box.game, "--from", from, "--write"]);
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /changed nothing/);
  assert.equal(fs.readFileSync(file, "utf8"), "// a comment\n{}\n");

  put(file, JSON.stringify({ mcpServers: { remi: { command: "node", args: ["/elsewhere/own.js"] } } }));
  const own = connect(box, ["claude-code", "--game", box.game, "--from", from, "--write"]);
  assert.match(own.stdout, /remi.*left alone/i);
  assert.deepEqual(read(file).mcpServers.remi.args, ["/elsewhere/own.js"]);
  assert.equal(Object.keys(read(file).mcpServers).length, 4);
  connect(box, ["off", "claude-code", "--game", box.game, "--write"]);
  assert.deepEqual(Object.keys(read(file).mcpServers), ["remi"]);
});

test("refuses a settings file that is a link out of the game", { skip: process.platform === "win32" }, (t) => {
  const box = scratch(t), outside = path.join(tmpGame(t), "other.json");
  put(outside, "{}");
  fs.symlinkSync(outside, path.join(box.game, ".mcp.json"));
  const got = connect(box, ["claude-code", "--game", box.game, "--from", fakes(t), "--write"]);
  assert.equal(got.status, 1);
  assert.equal(fs.readFileSync(outside, "utf8"), "{}");
});

test("says what is wrong in plain words", (t) => {
  const box = scratch(t);
  assert.match(connect(box, ["zed", "--game", box.game]).stdout, /claude-code, claude-desktop, cursor, vscode/);
  assert.match(connect(box, ["cursor"]).stdout, /--game/);
  const none = connect(box, ["cursor", "--game", box.game, "--from", tmpGame(t), "--write"]);
  assert.equal(none.status, 1);
  assert.match(none.stdout, /Ghost Game Skills.*not/i);
  assert.equal(fs.existsSync(path.join(box.game, ".cursor")), false);
});

test("says which programs are missing", (t) => {
  const box = scratch(t);
  box.env.PATH = tmpGame(t);
  delete box.env.PYTHON;
  const out = connect(box, ["cursor", "--game", box.game, "--from", fakes(t)]).stdout;
  assert.match(out, /Python 3 is missing/);
  assert.match(out, /git is missing/);
  assert.match(out, /Godot is missing/);
});

// Stand-ins for gh and git in front of the PATH: they write down how they were asked and copy a studio.
function tools(t, box, { gh }) {
  const bin = tmpGame(t), notes = path.join(bin, "notes.txt"), from = fakes(t);
  const fake = (name, body) => fs.writeFileSync(path.join(bin, name), `#!${process.execPath}
const fs = require("fs"), path = require("path"), a = process.argv.slice(2);
if (a[0] === "--version") process.exit(0);
fs.appendFileSync(${JSON.stringify(notes)}, ${JSON.stringify(name)} + " " + a.join(" ") + " prompt=" + process.env.GIT_TERMINAL_PROMPT + "\\n");
${body}`, { mode: 0o755 });
  const copy = (repo, into) => `const repo = ${repo}; fs.cpSync(path.join(${JSON.stringify(from)}, repo), ${into}, { recursive: true });`;
  if (gh) fake("gh", `if (a[0] === "auth") process.exit(0);\n${copy('a[2].split("/")[1]', "a[3]")}`);
  fake("git", `console.error("fatal: https://tok123@github.com failed"); if (!a.includes("clone")) process.exit(0);\n${gh ? "process.exit(1);" : copy('a.at(-2).split("/").pop().replace(".git", "")', "a.at(-1)")}`);
  box.env.PATH = bin;
  return () => (fs.existsSync(notes) ? fs.readFileSync(notes, "utf8") : "");
}

for (const gh of [true, false]) {
  test(`gets the studios with the person's own ${gh ? "gh" : "git"} sign-in, only with --write`, { skip: process.platform === "win32" }, (t) => {
    const box = scratch(t), notes = tools(t, box, { gh }), into = path.join(box.home, "studios");
    const args = ["claude-code", "--game", box.game, "--into", into];
    const shown = connect(box, args);
    assert.match(shown.stdout, /GhostChatDev\/comet-kit/);
    assert.equal(notes(), "");
    assert.equal(fs.existsSync(into), false);
    // The director is here already; the other three are fetched.
    const got = connect(box, [...args, "--write"]);
    assert.equal(got.status, 0, got.stderr + got.stdout);
    assert.equal(notes().match(gh ? /gh repo clone/g : /clone --depth 1 https:\/\/github\.com\//g).length, 3);
    if (!gh) assert.match(notes(), /prompt=0/);
    assert.doesNotMatch(got.stdout + got.stderr, /tok123/);
    assert.ok(read(path.join(box.game, ".mcp.json")).mcpServers["comet-kit"].args[0].startsWith(into));
    assert.equal(read(path.join(box.game, ".mcp.json")).mcpServers["nerin-director"].args[0], path.join(HERE, "server.mjs"));
  });
}

test("a failed download is said plainly and shows no key", { skip: process.platform === "win32" }, (t) => {
  const box = scratch(t);
  tools(t, box, { gh: false });
  const bin = box.env.PATH;
  fs.writeFileSync(path.join(bin, "git"), `#!${process.execPath}\nif (process.argv[2] === "--version") process.exit(0);\nconsole.error("fatal https://tok123@github.com"); process.exit(128);\n`, { mode: 0o755 });
  const got = connect(box, ["claude-code", "--game", box.game, "--into", path.join(box.home, "s"), "--write"]);
  assert.equal(got.status, 1);
  assert.match(got.stdout, /could not get/i);
  assert.doesNotMatch(got.stdout + got.stderr, /tok123/);
});

// ---- the four real studios: every entry that was written really starts and lists its tools ----
const at = (...places) => places.find((p) => p && fs.existsSync(p));
const REAL = {
  skills: at(process.env.NERIN_SKILLS, path.join(HERE, "../ghost-game-skills")),
  comet: at(process.env.NERIN_COMET, path.join(HERE, "../comet-kit")),
  remi: at(process.env.NERIN_REMI, path.join(HERE, "../remi-2d-and-3d-studio")),
};

// A small MCP client: start exactly what the entry says, shake hands, ask for the tools.
function listTools(t, entry, cwd) {
  const child = spawn(entry.command, entry.args, { cwd, env: { ...process.env, ...entry.env }, stdio: ["pipe", "pipe", "pipe"] });
  t.after(() => child.kill());
  let errors = "";
  child.stderr.on("data", (d) => { errors += d; });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no answer. ${errors}`)), 30000);
    child.on("exit", (code) => { clearTimeout(timer); reject(new Error(`stopped with ${code}. ${errors}`)); });
    const send = (m) => child.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
    readline.createInterface({ input: child.stdout }).on("line", (line) => {
      const msg = JSON.parse(line);
      if (msg.id === 1) { send({ method: "notifications/initialized" }); send({ id: 2, method: "tools/list" }); }
      if (msg.id === 2) { clearTimeout(timer); resolve(msg.result.tools.map((x) => x.name)); }
    });
    send({ id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1" } } });
  });
}

const missing = Object.keys(REAL).filter((k) => !REAL[k]);
test("all four real studios start from the written entries and list their tools", { skip: missing.length ? `not on this computer: ${missing}` : false }, async (t) => {
  const box = scratch(t);
  const from = [...Object.entries(REAL), ["director", HERE]].flatMap(([k, p]) => ["--from", `${k}=${p}`]);
  const apps = Object.keys(APPS).filter((app) => APPS[app].key); // ghost-code has no servers to start
  for (const app of apps) {
    const got = connect(box, [app, "--game", box.game, ...from, "--write"]);
    assert.equal(got.status, 0, got.stderr + got.stdout);
  }
  const seen = new Map();
  for (const app of apps) {
    const entries = read(appFile(app, process.platform, box.home, box.env, box.game))[APPS[app].key];
    for (const name of NAMES) {
      const what = JSON.stringify([entries[name].command, entries[name].args, entries[name].env]);
      if (!seen.has(what)) seen.set(what, { name, tools: await listTools(t, entries[name], box.home) });
    }
  }
  const count = Object.fromEntries([...seen.values()].map((s) => [s.name, s.tools.length]));
  t.diagnostic(`tools listed: ${JSON.stringify(count)}`);
  assert.equal(count["ghost-game-skills"], 9);
  assert.equal(count["comet-kit"], 17);
  assert.ok([...seen.values()].find((s) => s.name === "comet-kit").tools.includes("make_hero"));
  assert.ok(count.remi > 0);
  assert.ok([...seen.values()].find((s) => s.name === "nerin-director").tools.includes("next_step"));
});
