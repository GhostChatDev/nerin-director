// What connect.mjs knows: the four studios, where each app keeps its settings, and how to change such a file safely.
import fs from "node:fs";
import path from "node:path";
import { inside } from "./paths.mjs";
import { FOLDER, godotDir } from "./project.mjs";

export const OWNER = "GhostChatDev";
const MARK = "NERIN_CONNECT"; // in the env of every entry made here, so that "off" takes out only those
const BEFORE = "NERIN_BEFORE"; // the person's own entry of the same studio, kept so that "off" gives it back
// Only an entry that holds nothing but these is changed: nothing private is ever copied around.
const PLAIN = ["REMI_GAMES", "GODOT", "GODOT_PROJECT", "PYTHON", "STUDIO", "FFMPEG"];

// "was": where a studio was fetched from before. The tools of Remi Studio left that repository for Remi Studio Light, so a copy from there is
// never brought forward (that would take its tools away): it keeps working as it is, and connect fetches the new one.
// Remi Studio Light's own installer puts it in the home folder ("own") and writes a "remi" entry that starts its mcp.mjs:
// that one is Remi too, not a stranger's. It is known by light/tools.mjs, which the old full studio there does not have.
const LIGHTS_OWN = /\/\.remi-studio\/studio\/mcp\.mjs$/;

export const STUDIOS = {
  skills: { title: "Ghost Game Skills", name: "ghost-game-skills", repo: "ghost-game-skills", server: "mcp/server.mjs", door: "studio.mjs", args: (game, p, project) => ["--game", project] },
  comet: { title: "Comet Kit", name: "comet-kit", repo: "comet-kit", server: "mcp/server.mjs", door: "studio.mjs", args: (game, p, project) => ["--out", p.join(game, "comet"), "--project", project] },
  remi: { title: "Remi Studio", name: "remi", repo: "remi-studio-light", was: "remi-2d-and-3d-studio", own: ".remi-studio/studio", mark: "light/tools.mjs", server: "tools/godot/server.mjs", door: "tools/godot/cli.mjs", args: () => [] },
  director: { title: "Nerin Director", name: "nerin-director", repo: "nerin-director", server: "server.mjs", door: "studio.mjs", args: (game) => ["--game", game] },
};

export const APPS = {
  "claude-code": { title: "Claude Code", key: "mcpServers", file: ".mcp.json", after: "Start it in your game folder and allow the servers when it asks." },
  "claude-desktop": { title: "Claude Desktop", key: "mcpServers", after: "Quit the app completely and open it again. It has one settings file for all games: these tools now work on this game. Run this again for another game." },
  cursor: { title: "Cursor", key: "mcpServers", file: ".cursor/mcp.json", after: "Open your game folder again and switch the four on under Tools and MCP." },
  vscode: { title: "VS Code", key: "servers", file: ".vscode/mcp.json", type: "stdio", after: "Open your game folder again and start the servers." },
  // No settings file: an agent with a terminal reads a page of commands.
  "ghost-code": { title: "Ghost Code", page: "director/STUDIOS.md", after: "You are the coding agent with the terminal? Read director/STUDIOS.md now and run next_step. Else tell Ghost Code to do that." },
};

export function appFile(app, system, home, env, game) {
  const p = system === "win32" ? path.win32 : path.posix;
  if (APPS[app].file) return p.join(game, APPS[app].file);
  const base = system === "win32" ? env.APPDATA || p.join(home, "AppData", "Roaming")
    : system === "darwin" ? p.join(home, "Library", "Application Support")
      : env.XDG_CONFIG_HOME || p.join(home, ".config");
  return p.join(base, "Claude", "claude_desktop_config.json");
}

// Where the Godot project is, or will be.
export function projectOf(game) {
  const dir = fs.existsSync(game) ? godotDir(game) : null;
  return dir === "" ? game : path.join(game, dir ?? FOLDER);
}

export function entriesFor(app, roots, { game, python, godot, node = process.execPath }) {
  const project = projectOf(game);
  return Object.fromEntries(Object.entries(STUDIOS).map(([id, s]) => {
    const env = { [MARK]: "1" };
    if (id === "skills" && python) env.PYTHON = python;
    if (id === "remi") Object.assign(env, { REMI_GAMES: game, GODOT_PROJECT: project }, godot ? { GODOT: godot } : {});
    const entry = { command: node, args: [path.join(roots[id], s.server), ...s.args(game, path, project)], env };
    if (APPS[app].type) entry.type = APPS[app].type;
    return [s.name, entry];
  }));
}

export class Stop extends Error {}

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const serverOf = (name) => Object.values(STUDIOS).find((s) => s.name === name).server;

// Our entry of last time, brought up to date. What a person added stays, and so does a program they chose, while it is there.
function again(there, fresh) {
  const env = { ...there.env, ...fresh.env };
  for (const key of ["GODOT", "PYTHON"]) {
    const chosen = there.env[key];
    if (chosen && fs.existsSync(chosen)) env[key] = chosen;
    else if (!fresh.env[key]) delete env[key];
  }
  return { ...there, ...fresh, env };
}

// The new text of a settings file, or null when nothing changes. entries null: take ours out.
export function change(old, key, entries) {
  let all = {};
  const plain = (old || "").replace(/^\uFEFF/, "");
  if (plain.trim()) {
    try { all = JSON.parse(plain); } catch { throw new Stop("it is not plain JSON (perhaps it has comments), so I changed nothing"); }
  }
  if (!isObject(all) || (all[key] !== undefined && !isObject(all[key]))) throw new Stop(`it looks different from what I know ("${key}"), so I changed nothing`);
  const servers = { ...all[key] };
  const before = JSON.stringify(servers);
  const alone = [], done = [], taken = [];
  for (const { name } of Object.values(STUDIOS)) {
    const there = servers[name];
    const mine = there?.env?.[MARK];
    if (!entries) {
      if (mine) {
        const own = there.env[BEFORE];
        if (own) servers[name] = JSON.parse(own); else delete servers[name];
        done.push(name);
      } else if (there !== undefined) alone.push(name);
      continue;
    }
    const first = String(there?.args?.[0] ?? "").replaceAll("\\", "/");
    const theirs = there !== undefined && !mine;
    const known = first.endsWith(`/${serverOf(name)}`) || (name === STUDIOS.remi.name && LIGHTS_OWN.test(first));
    if (theirs && !(known && Object.keys(there.env ?? {}).every((k) => PLAIN.includes(k)))) { alone.push(name); continue; }
    const own = theirs ? JSON.stringify(there) : null;
    const want = mine ? again(there, entries[name]) : own ? { ...entries[name], env: { ...entries[name].env, [BEFORE]: own } } : entries[name];
    if (theirs) taken.push(name);
    if (JSON.stringify(there) !== JSON.stringify(want)) { servers[name] = want; done.push(name); }
  }
  const text = JSON.stringify(servers) === before ? null : JSON.stringify({ ...all, [key]: servers }, null, 2) + "\n";
  return { text, done, alone, taken };
}

// The settings file of an app. Inside the game, a link that leads out is refused.
export function settingsPath(app, system, home, env, game) {
  return APPS[app].file ? inside(game, APPS[app].file) : appFile(app, system, home, env);
}

export function readSettings(file) {
  try { return fs.readFileSync(file, "utf8"); } catch (err) {
    if (err.code === "ENOENT") return null;
    throw new Stop(`I could not read it (${err.code})`);
  }
}

// Written whole. The file as it was is kept as .bak (then .bak2, .bak3): an older copy is never replaced.
export function writeSettings(file, old, text) {
  let real = file;
  if (old !== null) real = fs.realpathSync(file);
  else if (fs.lstatSync(file, { throwIfNoEntry: false })) throw new Stop("it is a link that leads nowhere, so I changed nothing");
  fs.mkdirSync(path.dirname(real), { recursive: true });
  const mode = old === null ? 0o600 : fs.statSync(real).mode & 0o777;
  let kept = null;
  for (let n = 1; old !== null && !kept; n++) {
    const name = `${real}.bak${n > 1 ? n : ""}`;
    try {
      fs.writeFileSync(name, old, { flag: "wx", mode });
      kept = name;
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
    }
  }
  const fresh = `${real}.${process.pid}.tmp`;
  fs.writeFileSync(fresh, text, { flag: "wx", mode });
  fs.renameSync(fresh, real);
  return kept;
}
