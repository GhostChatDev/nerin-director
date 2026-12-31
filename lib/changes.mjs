// What is changed or new in the game and not committed, so that old proof goes stale when the game is mended or broken.
// Never counted: what running the tests, filming, opening Godot or handing in leave behind.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { sha256 } from "./records.mjs";

const MOST = 200 * 1024 * 1024; // a bigger file is told by its size only
// Records and play logs, hidden files, what Godot, Python, Windows and editors write by themselves, notes, and films and logs, which Godot cannot load.
const LEFT_BEHIND = /^director\/|(^|\/)(\.|__pycache__\/|node_modules\/|film(-\d{1,2})?\.png$)|(^|\/)(Thumbs\.db|desktop\.ini|trailer-sheet\.jpg)$|~$|\.(import|uid|translation|pyc|tmp|bak|orig|blend\d+|md|log|jsonl|gif|mp4|webm|mov|avi)$/i;

export const leftBehind = (name) => LEFT_BEHIND.test(name);

export const git = (dir, ...args) => execFileSync("git", ["-C", dir, "--no-optional-locks", ...args], { encoding: "utf8", stdio: "pipe", timeout: 10000, maxBuffer: 1 << 27 });

const isFolder = (file) => { try { return fs.statSync(file).isDirectory(); } catch { return false; } };

// A folder that git names is a repository of its own inside this one: all of its files, committed there or not.
function inFolder(dir, name) {
  const at = name.replace(/\/$/, "");
  if (!fs.existsSync(path.join(dir, at, ".git"))) return [name];
  return git(path.join(dir, at), "ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0").filter(Boolean).flatMap((f) => inFolder(dir, `${at}/${f}`));
}

// The changed, new and gone files under `dir`, seen from `dir`. What .gitignore hides is not listed.
// `apart` is a folder whose history is read by itself.
export function uncommitted(dir, apart) {
  const prefix = git(dir, "rev-parse", "--show-prefix").trim();
  const rows = git(dir, "status", "--porcelain", "-z", "--untracked-files=all", "--no-renames", "--", ".").split("\0");
  return rows.filter(Boolean).map((row) => row.slice(3 + prefix.length)).filter((name) => name.replace(/\/$/, "") !== apart).flatMap((name) => inFolder(dir, name));
}

// Is this file in a folder that holds .gdignore? Godot does not see it as part of the game: shots, builds, film frames.
export function ignored(game, name) {
  const folders = name.split("/").slice(0, -1);
  return folders.some((_, n) => fs.existsSync(path.join(game, ...folders.slice(0, n + 1), ".gdignore")));
}

// Without git: every file of the Godot project, seen from the game folder. Linked folders are read too, as Godot does.
export function projectFiles(game, under, seen = new Set()) {
  const here = fs.realpathSync(path.join(game, under));
  // Read once. A link back to a folder that holds the game goes in a circle.
  if (seen.has(here) || (under && `${fs.realpathSync(game)}${path.sep}`.startsWith(`${here}${path.sep}`))) return [];
  seen.add(here);
  return fs.readdirSync(here, { withFileTypes: true }).flatMap((e) => {
    const name = under ? `${under}/${e.name}` : e.name;
    if (!e.isDirectory() && !(e.isSymbolicLink() && isFolder(path.join(game, name)))) return [name];
    return LEFT_BEHIND.test(`${name}/`) ? [] : projectFiles(game, name, seen);
  });
}

function contentOf(file) {
  try {
    const stat = fs.lstatSync(file);
    if (stat.isSymbolicLink()) return `link ${fs.readlinkSync(file)}`;
    if (stat.isDirectory()) return null; // a submodule
    return stat.size > MOST ? `size ${stat.size}` : sha256(fs.readFileSync(file));
  } catch { return "gone"; }
}

// One digest of these files (names seen from the game folder), or "" when none counts.
// `handed` holds "path sha256" of every proof file: it arrives after the change, so it is none while it stays as handed in.
export function digest(game, names, handed) {
  const rows = [];
  for (const name of [...new Set(names)].sort()) {
    if (LEFT_BEHIND.test(name) || ignored(game, name)) continue;
    const content = contentOf(path.join(game, name));
    if (content !== null && !handed.has(`${name} ${content}`)) rows.push(`${name}\0${content}`);
  }
  return rows.length ? sha256(rows.join("\n")) : "";
}
