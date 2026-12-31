// The programs connect.mjs looks for, and getting a studio from GitHub with the person's OWN sign-in (gh or git).
// It asks for no key, stores none, and shows nothing that gh or git print.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { OWNER } from "./connect_apps.mjs";

const run = (cmd, args, more = {}) => spawnSync(cmd, args, { encoding: "utf8", stdio: "pipe", timeout: 20000, windowsHide: true, ...more });
const works = (cmd) => run(cmd, ["--version"]).status === 0;

// The whole path of a program: an app with windows often does not know the paths of a terminal.
function where(name) {
  const ends = process.platform === "win32" ? [".exe", ""] : [""];
  for (const dir of (process.env.PATH || "").split(path.delimiter).filter(Boolean)) {
    for (const end of ends) {
      const file = path.join(dir, name + end);
      if (path.isAbsolute(file) && fs.existsSync(file) && fs.statSync(file).isFile()) return file;
    }
  }
  return null;
}

// Homebrew, nvm, fnm, asdf, volta and the like all keep each Node in a folder named by its number.
export const hasVersion = (file) => /[\\/](node-)?v?\d+\.\d+\.\d+[^\\/]*[\\/]/.test(file);

// Node as app settings should keep it. A link such as /opt/homebrew/bin/node stays over an upgrade, the folder with
// the version that it leads to does not. Only a path to this same Node; fnm's link of one shell is gone with the shell.
function nodePath() {
  const real = (file) => { try { return fs.realpathSync(file); } catch { return null; } };
  const mine = real(process.execPath);
  const started = process.argv0.includes(path.sep) ? path.resolve(process.argv0) : null;
  const same = [where("node"), started, process.execPath].filter((file) => file && !file.includes("fnm_multishells") && real(file) === mine);
  return same.find((file) => real(file) !== file) ?? same[0] ?? process.execPath;
}

const python = () => [process.env.PYTHON, where("python3"), where("python")].filter(Boolean)
  .find((p) => { const got = run(p, ["--version"]); return got.status === 0 && /Python 3/.test(got.stdout + got.stderr); }) || null;

function godot(remi) {
  const own = [];
  if (remi && fs.existsSync(path.join(remi, "tools"))) {
    for (const d of fs.readdirSync(path.join(remi, "tools")).filter((n) => /^godot-\d/.test(n))) {
      const at = path.join(remi, "tools", d);
      own.push(...fs.readdirSync(at).filter((n) => /^Godot_v.*(x86_64|arm64|exe)$/.test(n) && !n.includes("console")).map((n) => path.join(at, n)));
      own.push(path.join(at, "Godot.app/Contents/MacOS/Godot"));
    }
  }
  return [process.env.GODOT, where("godot"), ...own, "/Applications/Godot.app/Contents/MacOS/Godot"].find((g) => g && fs.existsSync(g) && works(g)) || null;
}

export function programs(remi) {
  const got = { python: python(), git: works("git"), godot: godot(remi), node: nodePath() };
  const ffmpeg = process.env.FFMPEG || where("ffmpeg");
  const version = got.godot ? /^(\d+)\.(\d+)/.exec(run(got.godot, ["--version"]).stdout || "") : null;
  const old = version && version[1] === "4" && Number(version[2]) < 7;
  const missing = [
    hasVersion(got.node) && `The path of Node has its version in it (${got.node}). After you upgrade or remove that Node, run this again.`,
    !got.python && "Python 3 is missing: two tools of Ghost Game Skills need it. Get it from python.org.",
    !got.git && "git is missing: it keeps the history of your game and ties proof to it. Get it from git-scm.com.",
    !got.godot && "Godot is missing: Remi Studio needs it to run your game (it uses 4.7). Get it from godotengine.org, or run: node tools/setup.mjs godot in the Remi Studio folder.",
    old && `Your Godot is ${version[0]}; Remi Studio uses 4.7, and its moving films may not start on an older one.`,
    !ffmpeg && "ffmpeg is missing (not needed to start): Remi Studio still makes frame pictures of a move (film.png), but no moving film. Get it from ffmpeg.org.",
  ].filter(Boolean);
  return { ...got, missing };
}

// True when the studio is in `into`. Nothing that is there already is removed.
export function fetchStudio(studio, into) {
  if (fs.existsSync(into)) return false;
  fs.mkdirSync(path.dirname(into), { recursive: true });
  const env = { ...process.env, GIT_TERMINAL_PROMPT: "0", GH_PROMPT_DISABLED: "1", GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND || "ssh -oBatchMode=yes" };
  const name = `${OWNER}/${studio.repo}`;
  const ways = [
    ...(run("gh", ["auth", "status"]).status === 0 ? [(to) => run("gh", ["repo", "clone", name, to, "--", "--depth", "1"], { env, timeout: 600000 })] : []),
    (to) => run("git", ["clone", "--depth", "1", `https://github.com/${name}.git`, to], { env, timeout: 600000 }),
  ];
  for (const way of ways) {
    const holder = fs.mkdtempSync(`${into}.new-`); // our own empty folder, so it is ours to remove
    const to = path.join(holder, studio.repo);
    try {
      if (way(to).status === 0 && fs.existsSync(path.join(to, studio.server))) {
        fs.renameSync(to, into);
        return true;
      }
    } finally {
      fs.rmSync(holder, { recursive: true, force: true });
    }
  }
  return false;
}
