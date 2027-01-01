// "node connect.mjs update": the studios that connect fetched are brought up to date. Only by fast forward, only a clean
// folder on its own branch. An edited one is left alone and said. Nothing is removed and nothing missing is fetched.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { STUDIOS } from "./connect_apps.mjs";
import { locked } from "./lock.mjs";

function gitIn(dir) {
  const env = { ...process.env, LC_ALL: "C", GIT_TERMINAL_PROMPT: "0", GH_PROMPT_DISABLED: "1", GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND || "ssh -oBatchMode=yes" };
  for (const key of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"]) delete env[key];
  return (...args) => {
    const got = spawnSync("git", ["-C", dir, ...args], { env, encoding: "utf8", stdio: "pipe", timeout: 300000, windowsHide: true });
    return { ok: got.status === 0, out: (got.stdout || "").trim(), err: (got.stderr || "").trim() };
  };
}

// A private studio fetched with gh needs gh's sign-in again. git prints nothing of it, and nothing is stored.
const fetched = (git, branch) => git("fetch", "--quiet", "origin", branch).ok
  || (spawnSync("gh", ["auth", "status"], { stdio: "pipe", timeout: 20000, windowsHide: true }).status === 0
    && git("-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "fetch", "--quiet", "origin", branch).ok);

// One studio: { text, failed }.
function one(dir, server) {
  const alone = (why) => ({ text: `left alone, ${why}. It is in ${dir}` });
  const there = fs.lstatSync(dir, { throwIfNoEntry: false });
  if (!there) return { text: `not fetched, so there is nothing to update (connect with --write gets it)` };
  if (there.isSymbolicLink()) return alone("it is a link to a folder of your own");
  const git = gitIn(dir);
  const top = git("rev-parse", "--show-toplevel");
  if (!top.ok || fs.realpathSync(top.out) !== fs.realpathSync(dir) || !fs.existsSync(path.join(dir, server))) return alone("it is not a repository of this studio");
  const branch = git("symbolic-ref", "--quiet", "--short", "HEAD");
  const own = git("symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD");
  const main = own.ok ? own.out.replace(/^origin\//, "") : "main";
  if (!branch.ok) return alone(`it is on no branch, not on ${main}`);
  if (branch.out !== main) return alone(`it is on the branch ${branch.out}, not on ${main}`);
  const lock = path.resolve(dir, git("rev-parse", "--git-path", "index.lock").out);
  if (fs.existsSync(lock)) return { text: `not updated, a git is at work in it, or one was cut off and left its lock. If none is running, delete ${lock} and run this again`, failed: true };
  const status = git("status", "--porcelain", "--untracked-files=all");
  const yours = status.out.split("\n").filter((row) => row && !/^\?\? "?(.*\/)?(\.DS_Store|Thumbs\.db|desktop\.ini)"?$/i.test(row)).map((row) => row.trim().replace(/^\S+\s+/, ""));
  if (!status.ok || yours.length) return alone(`it has changes or new files of yours${yours.length ? ` (${yours.slice(0, 3).join(", ")}${yours.length > 3 ? " ..." : ""})` : ""}`);
  const at = () => git("log", "-1", "--format=%h (%cs)").out;
  const was = at();
  if (!fetched(git, main)) return { text: `could not reach where it came from (offline, or no right to read it), left as it was: ${was}`, failed: true };
  if (git("merge-base", "--is-ancestor", "FETCH_HEAD", "HEAD").ok) {
    return git("rev-parse", "HEAD").out === git("rev-parse", "FETCH_HEAD").out ? { text: `already up to date: ${was}` } : alone("it has commits of its own");
  }
  if (!git("merge-base", "--is-ancestor", "HEAD", "FETCH_HEAD").ok) return alone("it has commits of its own, or the history it came from was rewritten");
  const merged = git("merge", "--ff-only", "--no-overwrite-ignore", "--quiet", "FETCH_HEAD");
  if (!merged.ok) {
    if (/would be (overwritten|removed)/.test(merged.err)) return alone("git would not bring it forward without writing over a file of yours");
    return { text: `git could not bring it forward, left as it was: ${was}. Git said: ${merged.err.split("\n")[0]}`, failed: true };
  }
  return { text: `was ${was}, now ${at()}`, updated: true };
}

// Prints one line for each studio that connect fetches into `into`. Returns the exit code.
export function update(into, here, say) {
  // Remi Studio may be there as the full one, as Light, or both: every one that was fetched is looked at.
  const fetchedAs = (s) => {
    const both = [s, ...(s.light ? [{ ...s, repo: s.light, title: `${s.title} Light` }] : [])];
    const there = both.filter((one) => fs.existsSync(path.join(into, one.repo)));
    return there.length ? there : [s];
  };
  const all = Object.entries(STUDIOS).filter(([id]) => id !== "director").flatMap(([, s]) => fetchedAs(s)).map((s) => {
    let got;
    const dir = path.join(into, s.repo), go = () => one(dir, s.server);
    // One update at a time in a studio: two fetches in one repository trip over each other.
    try { got = fs.existsSync(dir) ? locked(`${dir}.update.lock`, go, 15 * 60_000) : go(); } catch (err) { got = { text: `not updated: ${err.message}`, failed: true }; }
    say(`${s.title}: ${got.text}`);
    return got;
  });
  if (all.some((g) => g.updated)) say("Restart your AI app, so that it loads the new studios.");
  say(`Nerin Director itself is not fetched by connect: to update it, run git pull in ${here}`);
  return all.some((g) => g.failed) ? 1 : 0;
}
