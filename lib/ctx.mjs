// What a tool gets: the game folder, safe files and the state. See DESIGN.md.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { gameRoot, inside } from "./paths.mjs";
import { load, save, writeWhole } from "./state.mjs";

export function makeCtx(folder) {
  const game = gameRoot(folder);
  const notices = [];
  const ctx = {
    game,
    notices,
    now: () => new Date().toISOString(),
    path: (rel) => inside(game, rel),
    read: () => load(game, notices),
    change(fn) {
      const state = load(game, notices);
      const out = fn(state);
      save(game, state);
      return out;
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
    // The game's newest git commit, or null. Commits that touch only director/ (the records) are passed over.
    commit() {
      try {
        const log = execFileSync("git", ["-C", game, "log", "-n", "200", "--relative", "--name-only", "--format=%x01%H", "HEAD"], { encoding: "utf8", stdio: "pipe", timeout: 10000 });
        for (const entry of log.split("\x01").slice(1)) {
          const [hash, ...names] = entry.split("\n").filter(Boolean);
          if (!names.length || names.some((n) => !n.startsWith("director/"))) return hash;
        }
        return null;
      } catch {
        return null;
      }
    },
  };
  return ctx;
}
