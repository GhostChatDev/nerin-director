// The whole command line for every tool a step names, for an agent with a terminal (studio.mjs). Each can be pasted.
import fs from "node:fs";
import path from "node:path";
import { projectOf, STUDIOS } from "./connect_apps.mjs";

// One word for a POSIX shell, quoted only when it has to be.
export const q = (word) => (/^[\w./=:,@%+-]+$/.test(word) ? word : `'${word.replaceAll("'", `'\\''`)}'`);
export const run = (roots, id) => `node ${q(path.join(roots[id], STUDIOS[id].door))}`;

const flat = { kind: "pixel", name: "gem", size: [8, 8], parts: [{ name: "a", shape: "ellipse", at: [1, 1], size: [6, 6], colour: "#3f6fa8" }] };
const solid = { name: "gem", size: [8, 8, 8], palette: { blue: "#3f6fa8" }, parts: [{ name: "gem", shape: "sphere", at: [1, 1, 1], size: [6, 6, 6], colour: "blue" }] };

// What to say to a Comet Kit tool: a small input that works; the maker changes the words.
function cometInputs(name, words, row) {
  const recipe = row.use.comet.includes("make_pixel") ? flat : solid;
  const part = recipe.parts[0].name;
  if (name === "get_guide" || name === "make_hero") {
    const given = Object.fromEntries(words.map((w) => w.split("=")));
    if (name === "get_guide") return [given];
    return [{ words: "red ninja", ...given }, { words: "red ninja", ...given, into: "art", as: "hero" }];
  }
  if (name === "change_hero") return [{ into: "art", as: "hero", colours: { main: "green" } }];
  if (name === "check_recipe" || name === "look" || name === "make_sheet" || name === "make_sprite") return [{ recipe: name === "make_sheet" || name === "make_sprite" ? solid : recipe }];
  if (name === "change_part") return [{ recipe, part, changes: { colour: "#b5402f" } }];
  if (name === "make_pixel") return [{ recipe: flat }, ...(row.id === "hero" ? [{ recipe: flat, into: "art", as: "hero_design" }] : [])];
  if (name === "make_3d") return [{ recipe: solid }];
  if (name === "make_sound") return [{ recipe: { kind: "sword", weight: "heavy", material: "rusty", seed: 7 } }];
  if (name === "make_song") return [{ recipe: { kind: "music", tempo: 104, mood: "neon", length: 16, seed: 7 } }];
  return [{}];
}

// The Remi op of "op=new kind=castle folder=godot" and the like, as the words of its command.
function remiWords(use, row, { project, title, dimension }) {
  // The 3D starter waits on its title screen for half a second, so the jump that begins it comes later.
  const hands = dimension === "3d" ? "tap jump at 40" : "tap jump";
  const [tool, ...words] = use.split(" ");
  const op = words.find((w) => w.startsWith("op="))?.slice(3);
  const shot = (to) => `look scene to=shots/${to}.png`;
  const sheet = `shots/${row.id === "hero" ? "hero" : "film"}.png`;
  const compare = row.use.remi.includes("look op=compare");
  const at = (line) => `${line} --project ${q(project)}`;
  if (op === "new") {
    if (fs.existsSync(path.join(project, "project.godot"))) return [];
    const kind = words.find((w) => w.startsWith("kind="));
    return [`${tool} new ${kind} folder=${q(project)} ${q(`title=${title}`)}`];
  }
  if (tool === "scene") return [`help ${tool} ${op}`];
  const say = {
    "game start": ["game start"], "game input": [`game input do=${q(hands)}`],
    "game strip": [`game strip do=${q(`${hands}, hold down at 50 for 60`)} count=6 every=18 to=${sheet}`],
    "look move": ["look move move=combo"], "look movie": ["look movie seconds=5 to=shots/move.mp4"],
    "look scene": compare ? [shot("before"), shot("after")] : [shot("room")],
    "look compare": [...(row.use.remi.includes("look op=scene") ? [] : [shot("before"), shot("after")]), "look compare a=shots/before.png b=shots/after.png"],
    "test run": ["test run"], "test playtest": ["test playtest times=20"],
    "asset info": [`asset info path=art/hero.${dimension === "3d" ? "glb" : "png"}`],
    "project exports": ["project exports"], "project export": ["project export preset=Web to=build/index.html"],
  }[`${tool} ${op}`] ?? [`help ${tool} ${op}`];
  return say.map(at);
}

// What hand_in is given for this step: the files the commands above make, or a file of your own.
function handIn(row, { game, project }) {
  const at = path.relative(game, project).split(path.sep).filter(Boolean);
  const inGame = (...p) => [...at, ...p].join("/");
  if (row.proof?.includes("data") || row.id === "phone") return null;
  const picture = row.id === "hero" ? (row.use.remi?.includes("game op=strip") ? "shots/hero.png" : "art/hero_design.png")
    : row.use.remi?.includes("look op=compare") ? "shots/after.png" : "shots/room.png";
  const film = row.use.remi?.includes("game op=strip") ? "shots/film.png" : "look_film/combo/film.png";
  const files = (row.proof ?? ["film"]).map((type) => ({ picture: inGame(picture), film: inGame(film), test: "director/test.txt" }[type]));
  return { by: "builder", files };
}

// "Commands" after the text of a step. ctx: game, roots, title, dimension.
export function commandsFor(row, ctx) {
  const { game, roots } = ctx;
  const project = projectOf(game), at = { ...ctx, project };
  const file = (name) => q(`@${path.join(game, "director", name)}`);
  const out = [];
  const block = (title, ...commands) => out.push(title, ...commands.map((c) => `  ${c}`));
  const lost = new Set();
  const need = (id) => {
    if (roots[id]) return true;
    if (!lost.has(id)) block(`${STUDIOS[id].title} is not found on this computer. Get it first:`, `node ${q(path.join(roots.director, "connect.mjs"))} ghost-code --game ${q(game)} --write`);
    lost.add(id);
    return false;
  };
  const director = (words) => `${run(roots, "director")} ${words} --game ${q(game)}`;

  // Ghost Game Skills: reading comes first; add_feel_tricks needs the game, so it comes after Remi Studio.
  const skills = (names) => {
    if (!names.length || !need("skills")) return;
    const say = (name, input) => `${run(roots, "skills")} ${name}${input ? ` ${q(JSON.stringify(input))}` : ""} --game ${q(project)}`;
    block("Ghost Game Skills:", ...names.flatMap((name) => {
      if (name === "get_skill") return (row.read ?? []).map((skill) => say(name, { name: skill }));
      return [say(name, name === "recommend_skills" ? { task: row.title } : null)];
    }));
  };
  const named = (row.use.skills ?? []).map((u) => u.split(" ")[0]);
  const late = named.filter((n) => n === "add_feel_tricks");
  skills([...new Set([...(row.read?.length ? ["get_skill"] : []), ...named.filter((n) => !late.includes(n))])]);
  for (const use of row.use.comet ?? []) {
    if (!need("comet")) break;
    const [name, ...words] = use.split(" ");
    const where = `--out ${q(path.join(game, "comet"))} --project ${q(project)}`;
    const inputs = cometInputs(name, words, row);
    const keep = path.join(project, "art", "hero.glb");
    // Remi's starter brings its own hero, which Comet Kit never writes over: it is kept beside, once.
    if (name === "make_hero" && fs.existsSync(keep) && !fs.existsSync(path.join(project, "art", "hero_hero.json"))) {
      block("Keep Remi Studio's starter hero, once, before the picked one goes into the game:", `mv -n ${q(keep)} ${q(`${keep}.starter`)}`);
    }
    if (name === "change_hero") out.push("change_hero changes the hero that is in the game: say the colour or part you want.");
    block(`Comet Kit, ${name}:`, ...inputs.map((input) => `${run(roots, "comet")} ${name} ${q(JSON.stringify(input))} ${where}`));
  }
  if (row.use.remi && need("remi")) {
    const uses = [...new Set(row.use.remi)];
    const test = (c) => (row.proof?.includes("test") && c.startsWith("test run") ? `${c} > ${q(path.join(game, "director", "test.txt"))}` : c);
    block("Remi Studio:", ...uses.flatMap((use) => remiWords(use, row, at)).map((c) => `${run(roots, "remi")} ${test(c)}`));
  }

  skills(late);

  const own = (row.use.director ?? []).map((u) => u.split(" ")[0]);
  const all = [...new Set([...own, ...(row.proof?.length ? ["hand_in"] : []), ...(row.marks ? ["judge", "save_mark"] : []), ...(row.yes ? ["person_says"] : []), "next_step"])];
  const notes = [];
  const said = all.map((name) => {
    if (name === "start_game") { notes.push("Before start_game, write what the person said into the file (what goes in it: help start_game)."); return director(`${name} ${file(row.id === "plan" ? "plan.json" : "idea.json")}`); }
    if (name === "person_says") { notes.push("Before person_says, the file holds only words the person really wrote: {\"words\":\"...\",\"kind\":\"yes\"}."); return director(`${name} ${file("said.json")}`); }
    if (name === "save_mark") { notes.push("Before save_mark, the judge writes their marks into the file."); return director(`${name} ${file("marks.json")}`); }
    if (name === "learn") return director("help learn");
    if (name === "hand_in") {
      const input = handIn(row, at);
      if (!input) notes.push("Before hand_in, write {\"by\":\"...\",\"files\":[...]} into the file: the files you made or the person sent.");
      return director(`${name} ${input ? q(JSON.stringify(input)) : file("proof.json")}`);
    }
    return director(name);
  });
  block("Nerin Director:", ...said);
  return ["", "Commands for this step, with this computer's paths (paste as they are; change the words to fit your game):", ...out, ...notes].join("\n");
}
