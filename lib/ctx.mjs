// What a tool gets: the game folder, safe files and the state. See DESIGN.md.
import fs from "node:fs";
import path from "node:path";
import { digest, git, projectFiles, uncommitted } from "./changes.mjs";
import { locked } from "./lock.mjs";
import { gameRoot, inside } from "./paths.mjs";
import { godotDir } from "./project.mjs";
import { load, save, writeWhole } from "./state.mjs";

export function makeCtx(folder) {
  const game = gameRoot(folder);
  const notices = [];
  // The newest commit of the repository that holds `dir`, or null. Commits that touch only director/ (the records) are passed over.
  // A repository that ignores the whole folder does not hold it.
  const head = (dir) => {
    try {
      try { git(dir, "check-ignore", "-q", "."); return null; } catch { /* not ignored */ }
      const log = git(dir, "log", "-n", "200", "--relative", "--name-only", "--format=%x01%H", "HEAD");
      for (const entry of log.split("\x01").slice(1)) {
        const [hash, ...names] = entry.split("\n").filter(Boolean);
        if (!names.length || names.some((n) => !n.startsWith("director/"))) return hash;
      }
    } catch { /* no git here */ }
    return null;
  };
  const ctx = {
    game,
    notices,
    now: () => new Date().toISOString(),
    path: (rel) => inside(game, rel),
    read: () => load(game, notices),
    change(fn) {
      return locked(inside(game, "director/state.lock"), () => {
        const state = load(game, notices);
        const out = fn(state);
        save(game, state);
        return out;
      });
    },
    readText(rel, max = 1_000_000) {
      const file = inside(game, rel);
      let stat;
      try { stat = fs.statSync(file); } catch (err) {
        if (err.code === "ENOENT") return null;
        throw err;
      }
      if (!stat.isFile()) throw new Error(`${rel} is not a file.`);
      if (stat.size > max) throw new Error(`${rel} is too big to read (${stat.size} bytes).`);
      return fs.readFileSync(file, "utf8");
    },
    // A new file anywhere in the game. A file that is there stays: returns false.
    writeNew(rel, text) {
      const file = inside(game, rel);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      try { fs.writeFileSync(file, text, { flag: "wx" }); } catch (err) {
        if (err.code === "EEXIST") return false;
        throw err;
      }
      return true;
    },
    // Only for files the Director makes itself, in director/.
    writeOwn(rel, text) {
      if (!/^director\/[^/]/.test(rel)) throw new Error("writeOwn is only for files in director/.");
      writeWhole(inside(game, rel), text);
    },
    // Which game this is: the newest git commit (a Godot project with a history of its own counts too), then "~" and a
    // digest of what is not committed. Without git, a digest of the Godot project's files. Null with neither.
    // `arriving`: proof files being handed in right now, which are not in the records yet.
    commit(arriving = []) {
      const dir = godotDir(game);
      const own = dir && fs.existsSync(path.join(game, dir, ".git"));
      const outer = head(game);
      const inner = own ? head(path.join(game, dir)) : null;
      const under = (sub, names) => names.map((n) => (sub ? `${sub}/${n}` : n));
      const names = outer ? uncommitted(game, own ? dir : undefined) : [];
      if (inner) names.push(...under(dir, uncommitted(path.join(game, dir))));
      // No repository with a commit holds the Godot project: read it file by file.
      if (dir !== null && !(own ? inner : outer)) names.push(...projectFiles(game, dir));
      // Proof arrives after the change, so it is no change. What lies in the game's own folders is the game all the same.
      const kept = under(dir, ["art/", "game/"]);
      const proofs = [...load(game, notices).proof.flatMap((p) => p.files), ...arriving].filter((f) => !kept.some((k) => f.path.startsWith(k)));
      const handed = new Set(proofs.map((f) => `${f.path} ${f.sha256}`));
      const heads = inner ? `${outer || ""}+${inner}` : outer;
      // shots/ of the Godot project is where pictures are taken, never the game.
      const changed = digest(game, names.filter((n) => !n.startsWith(under(dir, ["shots/"])[0])), handed);
      return changed ? `${heads || ""}~${changed}` : heads;
    },
  };
  return ctx;
}
