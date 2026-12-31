// director/go.mjs: one short word for each studio, so that the printed commands are not a wall of long paths.
//   node director/go.mjs remi game start          instead of   node /long/way/to/cli.mjs game start --project /long/way/to/godot
// Only for somebody who stands in the game's folder; from anywhere else the whole commands are printed.
import fs from "node:fs";
import path from "node:path";
import { projectOf, STUDIOS } from "./connect_apps.mjs";
import { writeIfOurs } from "./own.mjs";
import { sha256 } from "./records.mjs";
import { keepOut } from "./tidy.mjs";

const FILE = "director/go.mjs";

const script = (doors, project) => `// Written by Nerin Director for this computer (its paths are in here, so git leaves it out). It runs a studio on this game:
//   node director/go.mjs remi game start      node director/go.mjs director next_step
//   node director/go.mjs film                 takes the films and pictures of the step; "film show" prints its single commands
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DOORS = ${JSON.stringify(doors, null, 2)};
const game = path.dirname(path.dirname(fileURLToPath(import.meta.url))), project = path.join(game, ${JSON.stringify(project)});
const MORE = { remi: ["--project", project], comet: ["--out", path.join(game, "comet"), "--project", project], skills: ["--game", project], director: ["--game", game] };
const [studio, ...words] = process.argv.slice(2);
if (studio === "film" || studio === "bake") process.exit(spawnSync(process.execPath, [path.join(path.dirname(DOORS.director), "lib/film.mjs"), game, project, DOORS.remi, ...(studio === "bake" ? ["bake"] : []), ...words], { stdio: "inherit" }).status ?? 1);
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
export function shorten(ctx, state, text, { roots, q, all = true }) {
  if (!text || !inGame(ctx.game)) return text;
  const project = projectOf(ctx.game), doors = Object.fromEntries(Object.entries(STUDIOS).filter(([id]) => roots[id]).map(([id, s]) => [id, path.join(roots[id], s.door)]));
  if (!writeIfOurs(ctx, state, FILE, script(doors, path.relative(ctx.game, project)))) return text;
  keepOut(ctx, state);
  const drop = { remi: [` --project ${q(project)}`], comet: [` --out ${q(path.join(ctx.game, "comet"))}`, ` --project ${q(project)}`], skills: [` --game ${q(project)}`], director: [` --game ${q(ctx.game)}`] };
  const records = path.join(ctx.game, "director");
  const lines = text.split("\n").map((line) => {
    const id = Object.keys(doors).find((d) => line.startsWith(`  node ${q(doors[d])} `));
    // From here the long way to this folder says nothing.
    if (!id) return /^ {2}(python3|\S*godot\S*|mv) /i.test(line) ? line.replaceAll(`${ctx.game}${path.sep}`, "") : line;
    const words = drop[id].reduce((l, d) => l.replace(d, ""), line.slice(`  node ${q(doors[id])} `.length)).replace(` folder=${ctx.game}${path.sep}`, " folder=");
    // Files of the records, as they are seen from here.
    return `  node ${FILE} ${id} ${words}`.replace(/(@|> )('?)([^']+?)\2$/, (all, sign, mark, file) => (file.startsWith(records + path.sep) ? `${sign}director/${file.slice(records.length + 1)}` : all));
  });
  const out = brief(films(ctx, state, lines)).join("\n"), last = "director/shown.txt", now = `${state.step} ${sha256(out)}\n`;
  // The same commands as the last time: said in one line, so that what is new is not lost in them.
  const same = !all && ctx.readText(last) === now;
  ctx.writeOwn(last, now);
  return same ? `\n\nThe commands are the same as the last time. To see them again: node ${FILE} director next_step '{"all":true}'` : out;
}

// Several skills to read are one command and a list of names, and one word of go.mjs needs no title that says whose it is.
function brief(lines) {
  const skill = (l) => /^ {2}node \S+ skills get_skill '\{"name":"([\w-]+)"\}'$/.exec(l ?? "")?.[1], out = [];
  for (let i = 0; i < lines.length; i++) {
    const more = [];
    if (skill(lines[i])) while (skill(lines[i + 1 + more.length])) more.push(skill(lines[i + 1 + more.length]));
    if (lines[i] === "Remi Studio:" && lines[i + 1]?.startsWith(`  node ${FILE} film`)) continue;
    out.push(lines[i], ...(more.length ? [`  and in the same way, when you need it: ${more.join(", ")}`] : []));
    i += more.length;
  }
  return out;
}

const LIVE = `  node ${FILE} remi `, LIST = "director/film.json";
const words = (line) => [...line.matchAll(/(?:[^\s']+|'(?:[^']|'\\'')*')+/g)].map(([w]) => w.replace(/'\\''/g, "\0").replaceAll("'", "").replaceAll("\0", "'"));

// Many commands in a row that only play and film become one word: go.mjs film. The single commands lie in director/film.json.
function films(ctx, state, lines) {
  const out = [], sets = {}, live = (l) => l?.startsWith(LIVE), filmed = (l) => /^(game|look (move|scene|movie|compare)) /.test(l.slice(LIVE.length));
  // What is painted by several commands of Godot, the import last, is one word too: go.mjs bake.
  const last = lines.findIndex((l) => /^ {2}\S*godot\S* .* --import$/i.test(l));
  let first = last;
  while (first > 0 && /^ {2}\S*godot\S* --headless /i.test(lines[first - 1])) first--;
  if (last > first && lines.findLastIndex((l) => / --import$/.test(l)) === last) {
    sets.bake = lines.slice(first, last + 1).map(words);
    lines = [...lines.slice(0, first), `  node ${FILE} bake`, ...lines.slice(last + 1)];
  }
  for (let i = 0; i < lines.length; i++) {
    let end = i;
    while (live(lines[end])) end++;
    const all = lines.slice(i, end), list = all.filter(filmed);
    if (list.length < 3) { out.push(lines[i]); continue; }
    const told = list.join("\n"), after = /shots\/after\.png/.test(told);
    const name = after ? "after" : /shots\/before\.png/.test(told) ? "before" : /position\.x > 45 \* \d+/.test(told) ? "trick" : "film";
    sets[name] = list.map((l) => words(l.slice(LIVE.length)));
    // What plays and films is one word. A test run is a game of its own and may come after it.
    out.push(...all.filter((l) => !filmed(l) && !/^test /.test(l.slice(LIVE.length))), `  node ${FILE} film${name === "film" ? "" : ` ${name}`}${name === "trick" ? " 45" : ""}`, ...all.filter((l) => /^test /.test(l.slice(LIVE.length))));
    i = end - 1;
  }
  if (!Object.keys(sets).length) return lines;
  if (sets.after) out.splice(0, out.length, ...out.map((l) => l.replace("Make your change before the second game start: the picture after it shows the change.", "Make your change now, after film before and before film after.")));
  return writeIfOurs(ctx, state, LIST, `${JSON.stringify(sets, null, 1)}\n`) ? out : lines;
}
