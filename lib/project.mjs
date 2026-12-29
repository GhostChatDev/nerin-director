// Where the Godot project of a game is. Remi Studio only makes one in an empty folder, so it sits inside the game.
import fs from "node:fs";
import path from "node:path";

export const FOLDER = "godot";
const has = (dir) => fs.existsSync(path.join(dir, "project.godot"));

// "" the game folder itself, a subfolder's name, or null when there is no project yet. Links are not followed.
export function godotDir(game) {
  if (has(game)) return "";
  const names = fs.readdirSync(game, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith(".") && !["director", "comet"].includes(e.name)).map((e) => e.name).sort();
  return [FOLDER, ...names].find((n) => names.includes(n) && has(path.join(game, n))) ?? null;
}
