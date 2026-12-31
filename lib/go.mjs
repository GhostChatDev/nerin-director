// director/go.mjs: one short word for each studio, so that the printed commands are not a wall of long paths.
//   node director/go.mjs remi game start          instead of   node /long/way/to/cli.mjs game start --project /long/way/to/godot
// Only for somebody who stands in the game's folder; from anywhere else the whole commands are printed.
import fs from "node:fs";
import path from "node:path";
import { projectOf, STUDIOS } from "./connect_apps.mjs";
import { writeIfOurs } from "./own.mjs";
import { keepOut } from "./tidy.mjs";

const FILE = "director/go.mjs";

const script = (doors, project) => `// Written by Nerin Director for this computer (its paths are in here, so git leaves it out). It runs a studio on this game:
//   node director/go.mjs remi game start      node director/go.mjs director next_step
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DOORS = ${JSON.stringify(doors, null, 2)};
const game = path.dirname(path.dirname(fileURLToPath(import.meta.url))), project = path.join(game, ${JSON.stringify(project)});
const MORE = { remi: ["--project", project], comet: ["--out", path.join(game, "comet"), "--project", project], skills: ["--game", project], director: ["--game", game] };
const [studio, ...words] = process.argv.slice(2);
if (!Object.hasOwn(DOORS, studio ?? "")) {
  console.log(\`Say which studio: \${Object.keys(DOORS).join(", ")}. For example: node director/go.mjs director next_step\`);
  process.exit(1);
}
const more = words[0] === "help" || (words[0] === "studio" && words[1] === "new") || words.includes(MORE[studio][0]) ? [] : MORE[studio];
delete process.env.STUDIO; // Remi Studio reads it as a folder of its own
process.exit(spawnSync(process.execPath, [DOORS[studio], ...words, ...more], { stdio: "inherit" }).status ?? 1);
`;

const inGame = (game) => { try { return fs.realpathSync(process.cwd()) === game; } catch { return false; } };

// The printed commands with the short word, or as they were when that cannot be.
export function shorten(ctx, state, text, { roots, q }) {
  if (!text || !inGame(ctx.game)) return text;
  const project = projectOf(ctx.game), doors = Object.fromEntries(Object.entries(STUDIOS).filter(([id]) => roots[id]).map(([id, s]) => [id, path.join(roots[id], s.door)]));
  if (!writeIfOurs(ctx, state, FILE, script(doors, path.relative(ctx.game, project)))) return text;
  keepOut(ctx, state);
  const drop = { remi: [` --project ${q(project)}`], comet: [` --out ${q(path.join(ctx.game, "comet"))}`, ` --project ${q(project)}`], skills: [` --game ${q(project)}`], director: [` --game ${q(ctx.game)}`] };
  const records = path.join(ctx.game, "director");
  return text.split("\n").map((line) => {
    const id = Object.keys(doors).find((d) => line.startsWith(`  node ${q(doors[d])} `));
    if (!id) return line;
    const words = drop[id].reduce((l, d) => l.replace(d, ""), line.slice(`  node ${q(doors[id])} `.length));
    // Files of the records, as they are seen from here.
    return `  node ${FILE} ${id} ${words}`.replace(/(@|> )('?)([^']+?)\2$/, (all, sign, mark, file) => (file.startsWith(records + path.sep) ? `${sign}director/${file.slice(records.length + 1)}` : all));
  }).join("\n");
}
