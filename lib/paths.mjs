// Every path a tool touches goes through inside(): only inside the game folder.
import fs from "node:fs";
import path from "node:path";

export function gameRoot(folder) {
  if (!folder) throw new Error("Start the server with --game FOLDER, the folder of your game.");
  if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) throw new Error(`This game folder does not exist: ${folder}`);
  return fs.realpathSync(folder);
}

// Letters and numbers of any language, and signs that mean nothing to a terminal once the word is quoted; the two odd spaces are what a Mac puts into names of screen recordings.
const NAME = /^[\p{L}\p{M}\p{N} \u00a0\u202f_.()'’,&+#@=!-]+$/u;

export function inside(root, rel) {
  const parts = String(rel).split("/").filter((p) => p !== "" && p !== ".");
  if (path.isAbsolute(String(rel)) || !parts.length || parts.some((p) => p === ".." || !NAME.test(p))) {
    throw new Error(`I do not take this path: ${JSON.stringify(rel)}. Use a path inside the game folder, with letters, numbers, spaces and signs like - _ . , ' + & ( ).`);
  }
  let at = root;
  for (const part of parts) {
    at = path.join(at, part);
    let stat;
    try { stat = fs.lstatSync(at); } catch (err) {
      if (err.code === "ENOENT") continue;
      throw err;
    }
    if (!stat.isSymbolicLink()) continue;
    let real = null;
    try { real = fs.realpathSync(at); } catch { /* leads nowhere */ }
    if (!real || (real !== root && !real.startsWith(root + path.sep))) throw new Error(`${rel} is a link that leads outside your game, so I leave it alone.`);
  }
  return path.join(root, ...parts);
}
