// node director/go.mjs film [show] [name] [place]: plays and films what the open step asks for, one command of Remi Studio after the other.
// node director/go.mjs film mine until='CODE'     the robot plays up to that moment, then it is filmed. scene is the game, true begins the film.
// node director/go.mjs film mine do='HANDS'       your own hands, as Remi Studio's game op=input takes them. Also: every=6 (steps between two cells).
// The commands lie in director/film.json, written by next_step (lib/go.mjs). It stops at the first one that fails and says which.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const plain = (w) => (/^[\w./:=,-]+$/.test(w) ? w : `'${w}'`);

// node director/go.mjs bake: paints what the step names (the place, the foe ...) and brings it into the game. Godot ends with 0 also after a
// broken script, so its words are read. A bake that does not end is stopped after 5 minutes.
function bake({ game, list, show, say }) {
  if (!list) { say("Nothing is to be baked in this step. Call next_step first."); return 1; }
  if (show) { list.forEach((line) => say(line.map(plain).join(" "))); return 0; }
  for (const [program, ...rest] of list) {
    const got = spawnSync(program, rest, { cwd: game, encoding: "utf8", timeout: 300_000 }), out = `${got.stdout ?? ""}${got.stderr ?? ""}`;
    const bad = out.split("\n").filter((l) => /SCRIPT ERROR|Parse Error|^\s*at: |ERROR:/.test(l)).slice(0, 6), what = rest.find((w) => /^(place|body)=/.test(w)) ?? "import";
    if (got.error || got.status !== 0 || (what !== "import" && bad.length)) { say(`STOPPED at ${what}\n${bad.join("\n") || out.trim().slice(-800) || got.error?.message}`); return 1; }
    say(`${what}: done`);
  }
  return 0;
}

export function film({ game, project, door, words, say = console.log }) {
  let sets = {};
  try { sets = JSON.parse(fs.readFileSync(path.join(game, "director/film.json"), "utf8")); } catch { /* said below */ }
  if (words[0] === "mine") {
    const given = (key) => words.find((w) => w.startsWith(`${key}=`))?.slice(key.length + 1), until = given("until"), hands = given("do"), every = given("every") ?? "6";
    if (!until === !hands) { say("Say what to film: film mine until='scene.hero.position.x > 20' (the robot plays up to there), or film mine do='hold right at 1 for 60, tap x at 40' (your own hands). For a 3D game or a 2D one alike."); return 1; }
    // One name of its own: the last one is written over (hand_in keeps copies). A second film beside it: n=11.
    const n = given("n") ?? "10";
    if (!/^1\d$/.test(n)) { say("n is a number from 10 to 19."); return 1; }
    const robot = `load("${path.join(path.dirname(fileURLToPath(import.meta.url)), "../robot/robot.gd").split(path.sep).join("/")}")`;
    const deep = fs.existsSync(path.join(project, "game/camera.gd"));
    sets = { mine: [["game", "start"], ["game", "input", "do=tap jump at 40"], ["game", "step", "n=60"], ...(until ? [["game", "eval", `code=${robot}.play(scene, 1)`], ["game", "until", `code=${until}`, "n=3600"], ...(deep ? [["game", "eval", `code=${robot}.side(scene)`]] : [])] : []),
      ["game", "strip", ...(hands ? [`do=${hands}`] : []), "count=12", `every=${every}`, `to=shots/film-${n}.png`]] };
    words = ["mine"];
  }
  if (words[0] === "bake" || (words[0] === "show" && words[1] === "bake")) return bake({ game, list: sets.bake, show: words[0] === "show", say });
  delete sets.bake;
  const names = Object.keys(sets), show = words[0] === "show", [name = names.includes("film") ? "film" : names.length === 1 ? names[0] : undefined, at] = show ? words.slice(1) : words;
  if (!Object.hasOwn(sets, name ?? "")) {
    say(names.length ? `${name ? `This step has no film "${name}". It has` : "Say which one. This step has"}: ${names.map((n) => `film ${n}`).join(", ")}.${names.includes("before") ? " before: while the game is as it was. after: when your change is in." : ""}` : "Nothing is to be filmed in this step. Call next_step first.");
    return 1;
  }
  if (at !== undefined && !/^\d+$/.test(at)) { say(`The place is a number, not "${at}".`); return 1; }
  const list = sets[name].map((line) => line.map((w) => (at ? w.replace(/(position\.x > )\d+( \* \d+)?$/, `$1${at}$2`) : w)));
  if (show) { list.forEach((line) => say(`node director/go.mjs remi ${line.map(plain).join(" ")}`)); return 0; }
  const env = { ...process.env };
  delete env.STUDIO; // Remi Studio reads it as a folder of its own
  const made = [];
  for (const [n, line] of list.entries()) {
    const got = spawnSync(process.execPath, [door, ...line, "--project", project], { encoding: "utf8", env });
    const out = `${got.stdout ?? ""}${got.stderr ?? ""}`.trim();
    // The robot says in words why it cannot play a room, and Remi Studio calls that no error.
    const why = line[1] === "eval" && /\.play\(scene/.test(line.join(" ")) && /^"(.+)"$/m.exec(got.stdout ?? "")?.[1];
    if (got.status !== 0 || why) {
      say(`STOPPED at ${n + 1} of ${list.length}: ${line.map(plain).join(" ")}\n${why || out.slice(-1500) || got.error?.message || "it said nothing"}${made.length ? `\nMade before that: ${made.join(", ")}` : ""}`);
      return 1;
    }
    const to = line.find((w) => w.startsWith("to="))?.slice(3) ?? (line[0] === "look" && line[1] === "move" ? `look_film/${line.find((w) => w.startsWith("move="))?.slice(5)}/film.png` : null);
    if (to) { made.push(path.posix.join(path.relative(game, project).split(path.sep).join("/"), to)); say(`${n + 1} of ${list.length}: ${made.at(-1)}`); }
    if (line[0] === "look") say(out.split("\n").slice(-6).join("\n"));
  }
  // The game would go on running, unseen.
  if (list.some((line) => line[0] === "game")) spawnSync(process.execPath, [door, "game", "stop", "--project", project], { encoding: "utf8", env });
  say(`Made: ${made.join(", ")}\nLook at each one yourself before you hand it in.${name === "mine" ? ` Put "${made.at(-1)}" into the files of hand_in too. A second film of your own: add n=11.` : ""}`);
  return 0;
}

const called = (() => { try { return pathToFileURL(fs.realpathSync(process.argv[1])).href; } catch { return null; } })();
if (import.meta.url === called) {
  const [game, project, door, ...words] = process.argv.slice(2);
  process.exitCode = film({ game, project, door, words });
}
