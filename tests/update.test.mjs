// "node connect.mjs update" brings the fetched studios up to date: real git repositories, all on this computer.
import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { STUDIOS } from "../lib/connect_apps.mjs";
import { hasVersion } from "../lib/connect_get.mjs";
import { ROOT, tmpGame } from "./helpers.mjs";

const FETCHED = ["skills", "comet", "remi"].map((id) => STUDIOS[id]);
const git = (dir, ...args) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" }).trim();
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const read = (file) => fs.readFileSync(file, "utf8");
const head = (dir) => git(dir, "rev-parse", "--short", "HEAD");

function commit(dir, file, text) {
  put(path.join(dir, file), text);
  git(dir, "add", "-A", "-f");
  git(dir, "commit", "-qm", `${file}: ${text}`);
  return head(dir);
}

// Three upstream repositories, and a shallow clone of each as connect fetches them.
function world(t) {
  const top = tmpGame(t), into = path.join(top, "studios"), up = {}, at = {};
  for (const s of FETCHED) {
    up[s.repo] = path.join(top, "github", s.repo);
    at[s.repo] = path.join(into, s.repo);
    fs.mkdirSync(up[s.repo], { recursive: true });
    git(up[s.repo], "init", "-q", "-b", "main");
    commit(up[s.repo], s.server, "// one\n");
    execFileSync("git", ["clone", "-q", "--depth", "1", pathToFileURL(up[s.repo]).href, at[s.repo]]);
  }
  return { top, into, up, at };
}
const newer = (w, repo, file = "news.txt", text = "two\n") => commit(w.up[repo], file, text);
const update = (w, ...more) => spawnSync(process.execPath, [path.join(ROOT, "connect.mjs"), "update", "--into", w.into, ...more], { encoding: "utf8", timeout: 60000, env: { ...process.env, HOME: w.top, USERPROFILE: w.top } });
const lineOf = (out, title) => out.split("\n").find((l) => l.startsWith(`${title}:`)) ?? "";

test("a studio that is behind is brought up to date, and says what it was and is now", (t) => {
  const w = world(t);
  const was = head(w.at["comet-kit"]), now = (newer(w, "comet-kit"), newer(w, "comet-kit", "more.txt"));
  const got = update(w);
  assert.equal(got.status, 0, got.stdout + got.stderr);
  assert.equal(head(w.at["comet-kit"]), now);
  assert.match(lineOf(got.stdout, "Comet Kit"), new RegExp(`was ${was}.*now ${now}`));
  assert.match(lineOf(got.stdout, "Ghost Game Skills"), /up to date/);
  assert.match(lineOf(got.stdout, "Remi Studio"), /up to date/);
  assert.match(update(w).stdout, /Comet Kit: already up to date/);
});

test("an edited studio is left alone and said, the others are still brought up to date", (t) => {
  const w = world(t);
  for (const repo of Object.keys(w.up)) newer(w, repo);
  put(path.join(w.at["comet-kit"], STUDIOS.comet.server), "// my own change\n");
  put(path.join(w.at["remi-studio-light"], "my-notes.txt"), "mine\n");
  const was = [head(w.at["comet-kit"]), head(w.at["remi-studio-light"])];
  const got = update(w);
  assert.equal(got.status, 0, got.stdout + got.stderr);
  for (const title of ["Comet Kit", "Remi Studio"]) assert.match(lineOf(got.stdout, title), /left alone.*changes/);
  assert.deepEqual([head(w.at["comet-kit"]), head(w.at["remi-studio-light"])], was);
  assert.equal(read(path.join(w.at["comet-kit"], STUDIOS.comet.server)), "// my own change\n");
  assert.equal(read(path.join(w.at["remi-studio-light"], "my-notes.txt")), "mine\n");
  assert.ok(fs.existsSync(path.join(w.at["ghost-game-skills"], "news.txt")));
});

test("another branch, a loose commit or commits of your own: left alone", (t) => {
  const w = world(t);
  for (const repo of Object.keys(w.up)) newer(w, repo);
  git(w.at["ghost-game-skills"], "checkout", "-qb", "mine");
  git(w.at["comet-kit"], "checkout", "-q", "--detach");
  const own = commit(w.at["remi-studio-light"], "own.txt", "mine\n");
  const got = update(w);
  assert.equal(got.status, 0, got.stdout + got.stderr);
  assert.match(lineOf(got.stdout, "Ghost Game Skills"), /left alone.*branch mine/);
  assert.match(lineOf(got.stdout, "Comet Kit"), /left alone.*no branch/);
  assert.match(lineOf(got.stdout, "Remi Studio"), /left alone.*commits of its own/);
  assert.equal(head(w.at["remi-studio-light"]), own);
  assert.ok(!fs.existsSync(path.join(w.at["ghost-game-skills"], "news.txt")));
});

test("one that cannot be reached or is missing does not stop the others", (t) => {
  const w = world(t);
  const now = newer(w, "remi-studio-light");
  const was = head(w.at["comet-kit"]);
  git(w.at["comet-kit"], "remote", "set-url", "origin", pathToFileURL(path.join(w.top, "gone")).href);
  fs.rmSync(w.at["ghost-game-skills"], { recursive: true });
  const got = update(w);
  assert.equal(got.status, 1, got.stdout + got.stderr);
  assert.match(lineOf(got.stdout, "Comet Kit"), /could not reach/);
  assert.equal(head(w.at["comet-kit"]), was);
  assert.match(lineOf(got.stdout, "Ghost Game Skills"), /not fetched/);
  assert.ok(!fs.existsSync(w.at["ghost-game-skills"]), "update does not fetch a missing one");
  assert.equal(head(w.at["remi-studio-light"]), now);
});

test("a folder that is no repository of its own, or a link to yours, is not touched", (t) => {
  const w = world(t);
  for (const repo of Object.keys(w.up)) newer(w, repo);
  // A repository around the studios must never be pulled through a plain folder inside it.
  execFileSync("git", ["clone", "-q", "--depth", "1", pathToFileURL(w.up["comet-kit"]).href, path.join(w.top, "around")]);
  w.into = path.join(w.top, "around", "studios");
  put(path.join(w.into, "comet-kit", "file.txt"), "plain folder\n");
  const mine = path.join(w.top, "studios", "remi-studio-light");
  fs.symlinkSync(mine, path.join(w.into, "remi-studio-light"), "junction");
  const before = [head(path.join(w.top, "around")), head(mine)];
  newer(w, "comet-kit", "again.txt");
  const got = update(w);
  assert.match(lineOf(got.stdout, "Comet Kit"), /left alone.*not a repository/);
  assert.match(lineOf(got.stdout, "Remi Studio"), /left alone.*link/);
  assert.deepEqual([head(path.join(w.top, "around")), head(mine)], before);
});

test("a file you keep that git ignores is not written over", (t) => {
  const w = world(t);
  newer(w, "comet-kit", ".gitignore", "keep.txt\n");
  update(w);
  put(path.join(w.at["comet-kit"], "keep.txt"), "mine\n");
  newer(w, "comet-kit", "keep.txt", "theirs\n");
  const got = update(w);
  assert.equal(read(path.join(w.at["comet-kit"], "keep.txt")), "mine\n");
  assert.match(lineOf(got.stdout, "Comet Kit"), /left alone/);
});

test("update goes alone, without an app or a game", (t) => {
  const w = world(t);
  const got = update(w, "cursor");
  assert.equal(got.status, 1);
  assert.match(got.stdout, /update goes by itself/);
});

// The path of Node is written into app settings. A Homebrew upgrade removes the versioned folder, not the link.
const nodeIn = (t, { onPath, run }) => {
  const game = tmpGame(t), from = tmpGame(t);
  for (const s of Object.values(STUDIOS)) put(path.join(from, s.repo, s.server), "// stand-in\n");
  const got = spawnSync(run, [path.join(ROOT, "connect.mjs"), "claude-code", "--game", game, "--from", from, "--write"], { encoding: "utf8", timeout: 60000, env: { ...process.env, HOME: game, PATH: onPath } });
  assert.equal(got.status, 0, got.stdout + got.stderr);
  return { command: JSON.parse(read(path.join(game, ".mcp.json"))).mcpServers.remi.command, out: got.stdout };
};
const linked = (t) => {
  const top = tmpGame(t), real = path.join(top, "Cellar", "node", "22.1.0", "bin"), bin = path.join(top, "bin");
  fs.mkdirSync(real, { recursive: true });
  fs.mkdirSync(bin);
  fs.symlinkSync(process.execPath, path.join(bin, "node"));
  return { top, bin, node: path.join(bin, "node") };
};
const posix = { skip: process.platform === "win32" && "links need a right on Windows" };

test("a symlinked node is written as it is, not as the folder it leads to", posix, (t) => {
  const { bin, node } = linked(t);
  assert.equal(nodeIn(t, { onPath: `${bin}${path.delimiter}${process.env.PATH}`, run: process.execPath }).command, node);
  // Started through the link, with no node on PATH at all.
  assert.equal(nodeIn(t, { onPath: "/usr/bin:/bin", run: node }).command, node);
});

test("another node on PATH, or a per-shell link of fnm, is not written", posix, (t) => {
  const { top, bin } = linked(t);
  const other = path.join(top, "other");
  put(path.join(other, "node"), "#!/bin/sh\n");
  fs.chmodSync(path.join(other, "node"), 0o755);
  assert.equal(nodeIn(t, { onPath: `${other}:/usr/bin:/bin`, run: process.execPath }).command, process.execPath);
  const shell = path.join(top, "fnm_multishells", "1", "bin");
  fs.mkdirSync(shell, { recursive: true });
  fs.symlinkSync(path.join(bin, "node"), path.join(shell, "node"));
  assert.equal(nodeIn(t, { onPath: `${shell}:/usr/bin:/bin`, run: process.execPath }).command, process.execPath);
});

test("a Node path with its version in it is said, a link that stays is not", () => {
  for (const p of ["/opt/homebrew/Cellar/node/22.1.0/bin/node", "/Users/a/.nvm/versions/node/v22.1.0/bin/node", "C:\\Users\\a\\AppData\\Roaming\\nvm\\v22.1.0\\node.exe", "/home/a/.local/share/fnm/node-versions/v22.0.0/installation/bin/node", "/home/a/.asdf/installs/nodejs/22.1.0/bin/node", "/home/a/.volta/tools/image/node/22.1.0/bin/node"]) assert.ok(hasVersion(p), p);
  for (const p of ["/opt/homebrew/bin/node", "/opt/homebrew/opt/node/bin/node", "/Users/a/.nvm/current/bin/node", "/usr/bin/node", "C:\\Program Files\\nodejs\\node.exe"]) assert.ok(!hasVersion(p), p);
});

test("two updates at once both end well", async (t) => {
  const w = world(t);
  const go = () => promisify(execFile)(process.execPath, [path.join(ROOT, "connect.mjs"), "update", "--into", w.into], { timeout: 80000 })
    .catch((err) => assert.fail(err.stdout));
  for (let round = 1; round <= 4; round++) {
    const now = FETCHED.map((s) => newer(w, s.repo, `news${round}.txt`));
    await Promise.all([go(), go()]);
    assert.deepEqual(FETCHED.map((s) => head(w.at[s.repo])), now, `round ${round}`);
  }
  assert.deepEqual(fs.readdirSync(w.into).sort(), FETCHED.map((s) => s.repo).sort(), "no lock is left behind");
});

test("a lock that git left behind is named, and is not taken for a file of yours", (t) => {
  const w = world(t);
  newer(w, "comet-kit");
  const was = head(w.at["comet-kit"]), lock = path.join(w.at["comet-kit"], ".git", "index.lock");
  put(lock, "");
  const got = update(w);
  assert.equal(got.status, 1, got.stdout);
  assert.ok(lineOf(got.stdout, "Comet Kit").includes(lock), got.stdout);
  assert.doesNotMatch(lineOf(got.stdout, "Comet Kit"), /file of yours/);
  assert.equal(head(w.at["comet-kit"]), was);
  assert.ok(fs.existsSync(lock), "a lock is not ours to remove");
});

test("a merge that git refuses for another reason is not called a file of yours", (t) => {
  const w = world(t);
  newer(w, "comet-kit");
  put(path.join(w.at["comet-kit"], ".git", "refs", "heads", "main.lock"), "");
  const got = update(w);
  assert.equal(got.status, 1, got.stdout);
  assert.doesNotMatch(lineOf(got.stdout, "Comet Kit"), /file of yours/);
  assert.match(lineOf(got.stdout, "Comet Kit"), /git could not bring it forward/);
});

test("a copy of Remi Studio from the old place keeps working: it is never brought forward, and connect gets the new one", (t) => {
  const w = world(t), { repo, was, server } = STUDIOS.remi;
  const old = path.join(w.into, was);
  fs.renameSync(w.at[repo], old); // what somebody has who connected before the tools moved
  newer(w, repo, server, "// gone from the old place\n");
  const before = head(old);
  const got = update(w);
  assert.equal(got.status, 0, got.stdout + got.stderr);
  assert.match(lineOf(got.stdout, "Remi Studio"), /old place.*keeps working.*connect again/);
  assert.equal(head(old), before);
  assert.equal(read(path.join(old, server)), "// one\n");
  // The game remembers where that copy is. connect still fetches the new studio instead of staying on it.
  const game = path.join(w.top, "game");
  put(path.join(game, ".git", "HEAD"), "ref: refs/heads/main\n");
  put(path.join(game, "director", "studios.json"), JSON.stringify({ remi: old }));
  const plan = spawnSync(process.execPath, [path.join(ROOT, "connect.mjs"), "claude-code", "--game", game, "--into", w.into], { encoding: "utf8", timeout: 60000, env: { ...process.env, HOME: w.top, USERPROFILE: w.top } });
  assert.match(plan.stdout, new RegExp(`GhostChatDev/${repo}`), plan.stdout + plan.stderr);
});
