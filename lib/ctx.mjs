// What a tool gets: the game folder, safe files and the state. See DESIGN.md.
import fs from "node:fs";
import path from "node:path";
import { digest, git, leftBehind, projectFiles, uncommitted } from "./changes.mjs";
import { locked } from "./lock.mjs";
import { gameRoot, inside } from "./paths.mjs";
import { godotDir } from "./project.mjs";
import { load, save, writeWhole } from "./state.mjs";

export function makeCtx(folder) {
  const game = gameRoot(folder);
  const notices = [];
  const under = (sub, names) => names.map((n) => (sub ? `${sub}/${n}` : n));
  // Folders beside the project that a link in it brings into the game, as Godot follows them.
  const linked = (dir) => fs.readdirSync(path.join(game, dir), { withFileTypes: true }).filter((e) => e.isSymbolicLink()).flatMap((e) => {
    try { return [path.relative(game, fs.realpathSync(path.join(game, dir, e.name))).split(path.sep).join("/")]; } catch { return []; }
  }).filter((at) => at && !at.startsWith(".."));
  // Is this file (seen from the game folder) part of the game? With a Godot project in a folder of its own, only what lies in it:
  // a cover, a trailer or a new design beside it changes nothing. shots/ of the project is where pictures are taken.
  const gameOf = (dir) => {
    const places = dir ? [dir, ...linked(dir)].map((at) => `${at}/`) : [""], shots = dir === null ? null : under(dir, ["shots/"])[0];
    return (name) => !leftBehind(name) && places.some((at) => name.startsWith(at)) && !(shots && name.startsWith(shots));
  };
  // The newest commit of the repository that holds `dir`, or null. Commits that touch nothing of the game (the records, notes) are passed over.
  // A repository that ignores the whole folder does not hold it.
  const head = (dir, counts) => {
    try {
      try { git(dir, "check-ignore", "-q", "."); return null; } catch { /* not ignored */ }
      const log = git(dir, "-c", "core.quotePath=false", "log", "-n", "2000", "--relative", "--name-only", "--format=%x01%H", "HEAD");
      for (const entry of log.split("\x01").slice(1)) {
        const [hash, ...names] = entry.split("\n").filter(Boolean);
        if (!names.length || names.some(counts)) return hash;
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
      const { dir, own, outer, inner, names } = now();
      const changed = changes(dir, names, arriving);
      const heads = inner ? `${outer || ""}+${inner}` : outer;
      return changed ? `${heads || ""}~${changed}` : heads;
    },
    // The files of the game that are not as they were at `then`, as far as git can say.
    changedSince(then) {
      const [outerThen, innerThen] = String(then ?? "").split("~")[0].split("+"), { dir, own, names } = now(), written = load(game, notices).written ?? {};
      try {
        const since = (at, hash) => git(at, "diff", "--name-only", "--no-renames", "--relative", "-z", hash, "HEAD", "--", ".").split("\0").filter(Boolean);
        if (outerThen) names.push(...since(game, outerThen).filter((n) => !own || !n.startsWith(`${dir}/`)));
        if (innerThen) names.push(...under(dir, since(path.join(game, dir), innerThen)));
      } catch { return []; }
      const handed = new Set(load(game, notices).proof.flatMap((p) => p.files.map((f) => f.path)));
      return [...new Set(names)].filter(gameOf(dir)).filter((n) => !written[n] && !handed.has(n)).sort();
    },
    // Is the game as it was at `then` (what commit() gave)? Also when it was only committed since, or changed and changed back.
    sameGame(then) {
      const [heads, was = ""] = String(then ?? "").split("~");
      const [outerThen, innerThen] = heads.split("+");
      const { dir, own, outer, inner, names } = now();
      if (!heads || !!outerThen !== !!outer || !!innerThen !== !!inner) return ctx.commit() === then;
      try {
        const since = (at, hash) => git(at, "diff", "--name-only", "--no-renames", "--relative", "-z", hash, "HEAD", "--", ".").split("\0").filter(Boolean);
        if (outerThen) names.push(...since(game, outerThen).filter((n) => !own || !n.startsWith(`${dir}/`)));
        if (innerThen) names.push(...under(dir, since(path.join(game, dir), innerThen)));
      } catch { return false; } // that commit is gone
      return changes(dir, names) === was;
    },
  };
  // Where the game stands: its repositories, and every file that is not committed.
  function now() {
    const dir = godotDir(game);
    const own = !!dir && fs.existsSync(path.join(game, dir, ".git"));
    const ofGame = gameOf(dir), outer = head(game, ofGame);
    const inner = own ? head(path.join(game, dir), (n) => ofGame(`${dir}/${n}`)) : null;
    const names = outer ? uncommitted(game, own ? dir : undefined) : [];
    if (inner) names.push(...under(dir, uncommitted(path.join(game, dir))));
    // No repository with a commit holds the Godot project: read it file by file.
    if (dir !== null && !(own ? inner : outer)) names.push(...projectFiles(game, dir));
    return { dir, own, outer, inner, names };
  }
  function changes(dir, names, arriving = []) {
    // Proof arrives after the change, so it is no change. What lies in the game's own folders is the game all the same.
    const kept = under(dir, ["art/", "game/"]);
    const proofs = [...load(game, notices).proof.flatMap((p) => p.files), ...arriving].filter((f) => !kept.some((k) => f.path.startsWith(k)));
    const handed = new Set(proofs.map((f) => `${f.path} ${f.sha256}`));
    // The robot and its test are the Director's own files: as long as they are as it wrote them, they change nothing.
    const written = load(game, notices).written ?? {};
    const ours = (n) => written[n] && [`${n} ${written[n]}`].some((k) => handed.add(k));
    names.forEach(ours);
    return digest(game, names.filter(gameOf(dir)), handed);
  }
  return ctx;
}
