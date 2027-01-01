// The whole command line for every tool a step names, for an agent with a terminal (studio.mjs). Each can be pasted.
import fs from "node:fs";
import path from "node:path";
import { projectOf, STUDIOS } from "./connect_apps.mjs";
import { KINDS } from "./plan.mjs";
import { enter, READY, ROBOT, STAND, STRIKES } from "./robot.mjs";
import { ROOM_FILM, titled } from "./steps.mjs";

// One word for a POSIX shell, quoted only when it has to be.
export const q = (word) => (/^[\w./=:,@%+-]+$/.test(word) ? word : `'${word.replaceAll("'", `'\\''`)}'`);
export const run = (roots, id) => `node ${q(path.join(roots[id], STUDIOS[id].door))}`;

const flat = { kind: "pixel", name: "gem", size: [8, 8], parts: [{ name: "a", shape: "ellipse", at: [1, 1], size: [6, 6], colour: "#3f6fa8" }] };
const solid = { name: "gem", size: [8, 8, 8], palette: { blue: "#3f6fa8" }, parts: [{ name: "gem", shape: "sphere", at: [1, 1, 1], size: [6, 6, 6], colour: "blue" }] };

// What to say to a Comet Kit tool: a small input that works; the maker changes the words.
function cometInputs(name, words, row, project) {
  const recipe = row.use.comet.includes("make_pixel") ? flat : solid;
  const part = recipe.parts[0].name;
  if (name === "get_guide" || name === "make_hero") {
    const given = Object.fromEntries(words.map((w) => w.split("=")));
    if (name === "get_guide") return [given];
    return [{ words: "red ninja", ...given }, { words: "red ninja", ...given, into: "art", as: "hero" }];
  }
  // No "into" here: pasted as it is, it tries a change and leaves the picked hero alone.
  if (name === "change_hero") return [{ words: "red ninja", colours: { main: "green" }, for: "remi-adventure" }];
  if (name === "check_recipe" || name === "look") return [{ recipe }];
  if (name === "change_part") return [{ recipe, part, changes: { colour: "#b5402f" } }];
  // What is made goes into the game. The hero's picked design is the file hand_in names.
  // Something of that name is there already: then the example is only a try, and writes over nothing.
  const there = (folder, as) => { try { return fs.readdirSync(path.join(project, folder)).some((f) => f.split(".")[0] === as); } catch { return false; } };
  const into = (input, folder, as) => (there(folder, as) ? input : { ...input, into: folder, as });
  if (name === "make_pixel" || name === "make_sheet") {
    const input = { recipe: name === "make_pixel" ? flat : solid };
    return row.id === "hero" ? [input, ...(there("art", "hero_design") ? [] : [into(input, "art", "hero_design")])] : [into(input, "art", "gem")];
  }
  if (name === "make_sprite" || name === "make_3d") return [into({ recipe: solid }, "art", "gem")];
  if (name === "make_sound") return [into({ recipe: { kind: "sword", weight: "heavy", material: "rusty", seed: 7 } }, "sound", "sword")];
  if (name === "make_song") return [into({ recipe: { kind: "music", tempo: 104, mood: "neon", length: 16, seed: 7 } }, "sound", "song")];
  return [{}];
}

// In 3D the films are taken by the Director's robot: the jump by itself, a blow that lands, and where it is asked how a foe strikes. The camera
// stands at the side then: from behind, the hero hides it all. Before the robot is in the game it is read from the Director's folder.
const grown = (file) => { try { return fs.readFileSync(file, "utf8").includes("func strikes("); } catch { return false; } }; // an older one cannot do all of this
function deepFilms(row, project, roots) {
  const robot = `load("${grown(path.join(project, ROBOT)) ? `res://${ROBOT}` : path.join(roots.director, "robot/robot.gd").split(path.sep).join("/")}")`;
  const ask = (what) => `game eval code=${q(`${robot}.${what}`)}`, until = (what) => `game until code=${q(`${robot}.${what}(scene)`)} n=1200`;
  return ["game step n=60", "game strip do='tap jump at 4' count=12 every=4 to=shots/film-1.png",
    "game start", "game input do='tap jump at 40'", ask("play(scene, 1)"), until("strikes"), ask("side(scene)"), "game strip count=12 every=4 to=shots/film-2.png",
    ...(row.marks?.includes("fair") ? ["game start", "game input do='tap jump at 40'", ask("play(scene, 1)"), ask("stand(scene)"), until("ready"), ask("side(scene)"), "game strip count=12 every=6 to=shots/film-3.png"] : [])];
}
// The Remi op of "op=new kind=castle folder=godot" and the like, as the words of its command.
function remiWords(use, row, { project, title, dimension, kind: genre, stages, roots }) {
  // The 3D starter and the endless run wait on a title screen for half a second, so the jump that begins them comes later.
  const deep = dimension === "3d", waits = titled({ dimension, kind: genre });
  const hands = waits ? "tap jump at 40" : "tap jump";
  const movie = ` do=${q(`tap jump at 40, ${deep ? "hold up at 60 for 40, " : ""}tap x at 120`)}`;
  // The title screen is left by then: a jump, a walk up to the foe and two cuts, or in a run that runs by itself, jumps and a cut.
  const strip = "tap jump at 8, hold up at 40 for 30, tap x at 84, tap x at 102";
  // A 2D run begins with nothing in the way. The starter's bot plays it up to a foe at or past 26 m (or the last speed stage), jumping and cutting.
  const runs = !deep && genre === "runner";
  const far = row.id === "speed" ? Math.max(26, ...(stages ?? []).map((s) => s.metres).filter(Number.isFinite)) : 26;
  const bot = 'var b = load("res://tests/bot.gd").new(scene.room); scene.room.set_meta("bot", b); scene.room.hero.control = b.think';
  const foe = "scene.room.foes.any(func(f): return is_instance_valid(f) and f.position.x - scene.room.hero.position.x > 150 and f.position.x - scene.room.hero.position.x < 450)";
  // A game with no foes stops all the same, a good way further on.
  const there = `scene.room.far >= ${far} and ${foe} or scene.room.far >= ${far + 400} or scene.room.hero.st == "dead"`;
  const rooms = row.rooms ?? [], films = row.use.remi.includes("game op=eval");
  // Into room n with the Director's robot, up to the moment somebody is near.
  const into = (n) => [`game eval code=${q(enter(n))}`, ...(films ? [`game eval code=${q(STAND)}`] : []), `game until code=${q(READY)} n=1200`];
  const compare = row.use.remi.includes("look op=compare");
  const sheetOf = (n) => `game strip count=12 every=${row.id === "first-room" ? 6 : 12} to=shots/film-${n}.png`;
  // Two rooms: one sheet of each. One room, or the boss: two sheets, one after the other.
  const roomFilm = rooms.length === 1 ? [...into(rooms[0]), sheetOf(1), `game until code=${q(STRIKES)} n=1200`, sheetOf(2)] : rooms.flatMap((n, i) => [...into(n), sheetOf(i + 1)]);
  const play = [`game input do=${q(hands)}`, ...(rooms.length && (!films || compare || (row.use.remi.includes("game op=shot") && row.use.remi.indexOf("game op=shot") < row.use.remi.indexOf("game op=eval"))) ? into(rooms.at(-1)) : []), ...(runs ? [`game eval code=${q(bot)}`, `game until code=${q(there)} n=36000`] : [])];
  // The moves that are filmed: the blows, and in gray boxes also what gives weight, a jump and a run. After a complaint the move it names.
  const plain = !deep && ["action", "adventure", undefined].includes(genre);
  const moves = plain ? row.moves ?? (row.id === "grayboxes" ? ["combo", "jump", "run"] : ["combo"]) : ["combo"];
  const played = (to) => `game shot to=shots/${to === "room" && row.id === "hero" ? "hero" : to}.png`;
  const [tool, ...words] = use.split(" ");
  const op = words.find((w) => w.startsWith("op="))?.slice(3);
  const shot = (to) => `look scene to=shots/${to}.png`;
  const sheet = `shots/${row.id === "hero" ? "hero" : "film"}.png`;
  const at = (line) => `${line} --project ${q(project)}`;
  if (op === "new") {
    if (fs.existsSync(path.join(project, "project.godot"))) return [];
    const kind = words.find((w) => w.startsWith("kind="));
    return [`${tool} new ${kind} folder=${q(project)} ${q(`title=${title}`)}`];
  }
  if (tool === "scene") return [`help ${tool} ${op}`];
  const say = {
    "game start": ["game start"], "game input": play, "game eval": roomFilm, "game until": [], "game step": runs || (rooms.length && !row.proof?.includes("picture")) ? [] : ["game step n=60"],
    "game strip": films && rooms.length ? [] : deep && row.id !== "hero" && genre !== "runner" ? deepFilms(row, project, roots) : [`game strip ${runs ? "" : `do=${q(deep && row.id === "hero" ? "hold down at 1 for 40, tap jump at 50, tap x at 95" : strip)} `}count=12 every=10${deep && row.id === "hero" ? " around=hero" : ""} to=${sheet}`],
    // A change is seen only by a game started after it.
    "game shot": compare ? [played("before"), "game start", ...play, ...(runs ? [] : ["game step n=60"]), played("after")] : rooms.length && !row.proof?.includes("picture") ? [] : [played("room")],
    "look move": moves.map((m) => `look move move=${m}`), "look movie": [`look movie seconds=5${movie} to=shots/move.mp4`],
    "look scene": compare ? [shot("before"), shot("after")] : [shot("room")],
    "look compare": [...(row.use.remi.some((u) => u === "look op=scene" || u === "game op=shot") ? [] : [shot("before"), shot("after")]), "look compare a=shots/before.png b=shots/after.png"],
    "test run": [words.includes("words=every_room") ? "test run words=every_room" : "test run"], "test playtest": [`test playtest times=${genre === "runner" ? 3 : 20}`],
    "asset info": [`asset info path=art/hero.${dimension === "3d" ? "glb" : "png"}`],
    "project exports": ["project exports"], "project export": ["project export preset=Web to=build/index.html"],
  }[`${tool} ${op}`] ?? [`help ${tool} ${op}`];
  return say.map(at);
}

// What hand_in is given for this step: the files the commands above make, or a file of your own.
function handIn(row, { game, project, dimension, kind }) {
  const at = path.relative(game, project).split(path.sep).filter(Boolean);
  const inGame = (...p) => [...at, ...p].join("/");
  if (row.proof?.includes("data") || row.id === "phone") return null;
  if (row.id === "publish") return { by: "builder", files: ["director/page/CHECK.txt"] };
  const pictures = row.id === "hero" ? (row.use.remi?.includes("game op=strip") ? ["shots/hero.png"] : ["art/hero_design.png", ...(row.use.remi?.includes("look op=compare") ? ["shots/after.png"] : row.use.remi?.includes("game op=shot") ? ["shots/hero.png"] : [])])
    : row.use.remi?.includes("look op=compare") ? ["shots/before.png", "shots/after.png"] : ["shots/room.png"];
  const plain = dimension !== "3d" && ["action", "adventure", undefined].includes(kind);
  const moves = (plain && (row.moves ?? (row.id === "grayboxes" ? ["combo", "jump", "run"] : null))) || ["combo"];
  const film = row.use.remi?.includes("game op=strip") ? (dimension === "3d" && kind !== "runner" ? "deep" : "shots/film.png")
    : row.use.remi?.includes("look op=movie") && !row.use.remi.includes("look op=move") ? "shots/move.mp4" : "look_film/combo/film.png";
  const films = row.rooms ? [...(row.use.remi?.includes("look op=move") ? ["look_film/combo/film.png"] : []), "shots/film-1.png", "shots/film-2.png", ...(row.id === "first-room" ? ["shots/film-3.png"] : [])] : film === "look_film/combo/film.png" ? moves.map((m) => `look_film/${m}/film.png`) : film === "deep" ? ["shots/film-1.png", "shots/film-2.png", ...(row.marks?.includes("fair") ? ["shots/film-3.png"] : [])] : [film];
  const tests = ["director/test.txt", ...(row.use.remi?.some((u) => u.includes("every_room")) ? ["director/robot.txt"] : [])];
  const files = (row.proof ?? ["film"]).flatMap((type) => ({ picture: pictures.map((p) => inGame(p)), film: films.map((f) => inGame(f)), test: tests }[type]));
  return { by: "builder", files };
}

// A mend names only what changes the game. What makes each file that is handed in is added here.
function withMakers(row, { dimension, style, kind }) {
  if (!row.marks && !row.proof) return row;
  if (row.proof?.includes("data") || ["phone", "publish"].includes(row.id)) return row; // the publish step's proof is written by make_page
  const three = dimension === "3d", waits = titled({ dimension, kind }), hero = row.id === "hero", want = row.proof ?? ["film"];
  const remi = [...(row.use.remi ?? [])], comet = [...(row.use.comet ?? [])];
  const add = (...uses) => remi.push(...uses.filter((u) => !remi.includes(u)));
  const has = (...uses) => uses.some((u) => remi.includes(u));
  // The 2D hero's picture is its design, which Comet Kit writes. In 3D it is a sheet of frames from the game.
  if (hero && !three && want.includes("picture") && !comet.some((u) => u === "make_pixel" || u === "make_sheet")) {
    comet.push(/3d|smooth/i.test(style || "") && !/pixel/i.test(style) ? "make_sheet" : "make_pixel");
  }
  if (hero && !three && want.includes("picture") && !waits) add("game op=start", "game op=input", "game op=step", "game op=shot");
  if (row.rooms && want.includes("film") && !has("game op=eval")) add(...ROOM_FILM);
  if (three && (hero || want.includes("film")) && !has("game op=strip", ...(hero ? [] : ["look op=movie"]))) add("game op=start", "game op=input", "game op=strip");
  if (!three && want.includes("film") && !has("look op=move", "look op=movie", "game op=strip")) add(...(waits ? ["game op=start", "game op=input", "game op=strip"] : ["look op=move"]));
  if (!hero && want.includes("picture") && !has("look op=scene", "look op=compare", "game op=shot")) add("game op=start", "game op=input", "game op=step", "game op=shot");
  if (want.includes("test")) add("test op=run");
  return { ...row, use: { ...row.use, remi, comet } };
}

const marksLine = (row) => `Before save_mark, the judge writes their marks into the file: {"judge":"their name","marks":{${row.marks.map((m) => `"${m}":0`).join(",")}},"note":"the worst thing they saw"}.`;

// The proof is in and only a mark or the person's yes is missing: nothing is made again, so nothing else is printed.
function lastLines(row, { game, roots }) {
  const director = (words) => `  ${run(roots, "director")} ${words} --game ${q(game)}`, file = (name) => q(`@${path.join(game, "director", name)}`);
  return ["", ...(row.serves ? ["What you filmed and tested for the complaint is new, so it serves here too. Nothing has to be made again:", director(`hand_in ${q(JSON.stringify({ by: "builder", files: row.serves }))}`)] : ["Commands for what is left:"]),
    ...(row.left.includes("mark") ? [director("judge"), director(`save_mark ${file("marks.json")}`)] : []),
    ...(row.left.includes("yes") ? [director(`person_says ${file("said.json")}`)] : []), director("next_step"),
    ...(row.left.includes("mark") ? [marksLine(row)] : []),
    ...(row.left.includes("yes") ? ["Before person_says, the file holds only words the person really wrote: {\"words\":\"...\",\"kind\":\"yes\"}."] : []),
  ].join("\n");
}

// "Commands" after the text of a step. ctx: game, roots, title, dimension, kind, style.
export function commandsFor(given, ctx) {
  if (given.left) return lastLines(given, ctx);
  if (given.serves) return lastLines({ ...given, left: [...(given.marks ? ["mark"] : []), ...(given.yes ? ["yes"] : [])] }, ctx);
  const row = withMakers(given, ctx);
  const { game, roots } = ctx;
  const project = projectOf(game), at = { ...ctx, project };
  const file = (name) => q(`@${path.join(game, "director", name)}`);
  const out = [];
  const block = (title, ...commands) => out.push(title, ...commands.map((c) => `  ${c}`));
  // The parts of a step, numbered in the order in which they are done. A part with nothing in it is not printed.
  const parts = [];
  const part = (title) => { parts.push({ title, from: out.length }); };
  const compare = !!row.use.remi?.includes("look op=compare");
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
  // The tricks are in the game already: asked for once.
  if (fs.existsSync(path.join(project, "feel", "tricks_hit.gd"))) named.splice(0, named.length, ...named.filter((n) => n !== "add_feel_tricks"));
  const late = named.filter((n) => n === "add_feel_tricks");
  part("Read, if you have not yet");
  if (["idea", "plan"].includes(row.id) && row.read?.length) out.push("For the ideas only. The plan itself is director/GAME.md: leave out the plan page that skill speaks of.");
  skills([...new Set([...(row.read?.length ? ["get_skill"] : []), ...named.filter((n) => !late.includes(n))])]);
  const uses = [...new Set(row.use.remi ?? [])], play = uses.length > 0 && need("remi");
  const test = (c) => (row.proof?.includes("test") && c.startsWith("test run") ? `${c} > ${q(path.join(game, "director", c.includes("every_room") ? "robot.txt" : "test.txt"))}` : c);
  const line = (c) => `${run(roots, "remi")} ${test(c)}`;
  const begin = play ? uses.filter((u) => u.includes("op=new")).flatMap((use) => remiWords(use, row, at)).map(line) : [];
  if (begin.length) { part("Make the game"); block("Remi Studio:", ...begin); }
  if (begin.length || !play) { skills(late); late.length = 0; }
  const making = play ? uses.filter((u) => !u.includes("op=new")).flatMap((use) => remiWords(use, row, at)).map(line) : [];
  const helpers = making.filter((c) => / help scene edit/.test(c));
  making.splice(0, making.length, ...making.filter((c) => !helpers.includes(c)));
  // The change belongs between the two pictures: pasted in one go they would be the same.
  const cut = compare ? making.findIndex((c) => / to=shots\/before\.png /.test(c)) + 1 : 0;
  if (cut) { part("The picture before, while the game is as it was"); block("Remi Studio:", ...making.slice(0, cut)); }
  part(row.again || cut ? "Make your change" : "Build it");
  if (row.again) out.push("Make your change first. The film after it shows it.");
  skills(late);
  const tile = (() => { try { return Number(/^const TILE\b[^=]*=\s*(\d+)/m.exec(fs.readFileSync(path.join(project, "game/data.gd"), "utf8"))[1]); } catch { return 24; } })();
  const helps = [];
  for (const use of row.use.comet ?? []) {
    if (!need("comet")) break;
    const [name, ...words] = use.split(" ");
    const where = `--out ${q(path.join(game, "comet"))} --project ${q(project)}`;
    // Only the hero and the sound are made of nothing but this. Elsewhere it is a help, and its long example would hide what matters.
    if (!["hero", "sound"].includes(row.id)) { helps.push(name); continue; }
    const inputs = cometInputs(name, words, row, project);
    const keep = path.join(project, "art", "hero.glb");
    // Remi's starter brings its own hero, which Comet Kit never writes over: it is kept beside, once.
    if (name === "make_hero" && fs.existsSync(keep) && !fs.existsSync(path.join(project, "art", "hero_hero.json"))) {
      block("Keep Remi Studio's starter hero, once, before the picked one goes into the game:", `mv -n ${q(keep)} ${q(`${keep}.starter`)}`);
    }
    if (name === "make_hero") out.push(`"red ninja" is only an example that works. Put words from list_heroes in its place that come nearest to: ${ctx.hero ? `"${ctx.hero}"` : "the hero of the plan"}.`);
    if (name === "change_hero") out.push('change_hero as printed leaves the game alone. For the hero in the game, give "into":"art","as":"hero" in place of "words", with your own colours or swap.');
    block(`Comet Kit, ${name}${/"gem"|"rusty"|"neon"/.test(JSON.stringify(inputs)) ? " (a small example that works: put your own in its place)" : ""}:`, ...inputs.map((input) => `${run(roots, "comet")} ${name} ${q(JSON.stringify(input))} ${where}`));
  }
  if (helps.length) block("A new picture, thing or sound, if you need one (Comet Kit; each says how it is used):", ...helps.map((name) => `${run(roots, "comet")} help ${name}`), 'What it makes goes into the game with "into":"art" (or "sound") and "as":"a name".');
  const body = path.join(project, "game", "hero_body.gd");
  if (row.id === "hero" && ctx.dimension !== "3d" && fs.existsSync(path.join(project, "kit/draw/tools/draw.gd")) && fs.existsSync(body)) {
    const draw = `${q(process.env.GODOT || "godot")} --headless --path ${q(project)} -s kit/draw/tools/draw.gd -- body=res://game/hero_body.gd`;
    block(`Paint the picked design into ${body} by hand. Look at it, change it, look again; then bake it into the game (about a minute). The finished stand-in you saw until now is another drawing, not made from this file: your first bake takes its place.`, `${draw} look=shots/look.png clips=idle,run,sword_1`, `${draw} out=res://art/hero`);
  }
  const has = (...names) => names.every((n) => fs.existsSync(path.join(project, n)));
  const bake = (script, words) => `${q(process.env.GODOT || "godot")} --headless --path ${q(project)} -s ${script} -- ${words}`;
  const imported = `${q(process.env.GODOT || "godot")} --headless --path ${q(project)} --import`;
  const tool = `python3 ${q(path.join(project, "tools/pictures/arms.py"))} ${q(path.join(project, "game/arms.json"))}`;
  // Before the starter is there its files are named all the same: it brings them.
  if ((row.id === "hero" && ctx.dimension !== "3d" && has("game/arms.json", "tools/pictures/arms.py")) || (row.id === "grayboxes" && ctx.dimension !== "3d" && ctx.kind !== "runner" && (!has("project.godot") || has("game/arms.json")))) {
    if (row.id === "grayboxes") {
      out.push("How it feels and what the tool can do is in these files (each says at its top what is in it):", "  game/data.gd: HERO are his numbers (run, jump, blows), FOE those of the foe", "  game/hero.gd: what he can do; the first job of the tool goes here", "  game/foe.gd: what a foe does; game/room.gd: what is in the room");
      out.push("Only if he holds something else than the blade that is there, and it may wait for the next step:");
    }
    block("What the hero holds is drawn in game/arms.json, not in hero_body.gd. Change it there, look, then bake it. It bakes every weapon, up to 3 minutes: let it run in the background if your terminal stops long commands:", `${tool} look=${q(path.join(project, "shots/arms.png"))}`, `${tool} ${q(path.join(project, "art/arms"))}`);
    out.push("A weapon of a new name also needs its entries in game/armory.gd: STYLES, SIGNS and SOUNDS. Easier for a first try: change one that is there. The light of his blow is FEEL in game/data.gd, the names of the combos are in game/combos.gd.");
  }
  if (row.enter && row.id !== "robot-test" && ctx.dimension !== "3d" && has("game/data.gd", "game/place.gd", "game/foe_body.gd")) {
    block("Where to change what (each file says at its top how to look at it):", "game/data.gd: ROOM is the map of the room, HINTS and WORDS what is said, HERO and FOE their numbers", "game/room.gd: the trick of the room; tests/bot.gd has to learn it, or no robot gets through", "The tests want of ROOM: lamps (l) hang right under a wall or a ledge, every letter of HINTS stands in it (or take it out of HINTS), and the robot is more than 5 seconds on its way",
      "game/foe_body.gd: how the foe looks; game/cast.json: who stands where", "game/place.gd: the picture of the place",
      has("tests/yard.gd") ? "game/data.gd again: WAY_NEEDS and GOAL_SEEN say what your room asks and shows. Only tests/test_play.gd and the beginning of test_rules.gd look at your room; all other tests have a yard of their own."
        : "tests/: some tests of the starter know its first map (two foes in ROOM, a long flat run at the start, the goal in the first picture with free air above it, a dash on the way: WAY_NEEDS). Red after a change of ROOM? Try the old ROOM once: green there means the test knows only that map. Does the agreed plan want another room? Then change what these tests expect to what the plan says, tell the person, and take no check out.");
    block("After a change of ROOM or the place, and of the foe, bake them:", bake("kit/stage/tools/stage.gd", "place=res://game/place.gd out=res://art/place"), bake("kit/draw/tools/draw.gd", "body=res://game/foe_body.gd out=res://art/foe"), imported);
  }
  if (cut) out.push("Make your change before the second game start: the picture after it shows the change.");
  if (helpers.length) block("Scenes can be changed by command too (Remi Studio):", ...helpers);
  if (cut && !row.enter && ctx.dimension !== "3d" && has("game/place.gd")) block("Light, colours and depth of the place are in game/place.gd. After a change bake it:", bake("kit/stage/tools/stage.gd", "place=res://game/place.gd out=res://art/place"), imported);
  if (play && making.length) {
    const makes = row.proof?.some((p) => p !== "data") && row.id !== "publish";
    if (makes) { part("Save it"); block("When the game is as you want it:", 'git add -A && git commit -m "what you changed"'); }
    part(cut ? "The picture after" : makes ? "Film and test it" : "Run it");
    if (row.rooms && row.use.remi.includes("game op=eval")) out.push(row.rooms.length === 1 ? "film-1 shows how a foe warns and strikes, while the hero stands still. film-2 begins with his own next blow at a foe." : "Each film shows one room, up to the first foe: how it warns and strikes, while the hero stands still.");
    if (ctx.dimension === "3d" && row.id === "first-room" && making.some((c) => c.includes("shots/room.png"))) out.push("room.png is the first view of the game: turn hero and camera so that it shows the best of the room.");
    if (ctx.dimension === "3d" && !row.rooms && row.id !== "hero" && making.some((c) => c.includes("film-2.png"))) out.push(`film-1 shows a jump, film-2 a blow of the hero${row.marks?.includes("fair") ? ", film-3 how a foe strikes while he stands still" : ""}.`);
    if (uses.includes("test op=run")) out.push("The films take up to 2 minutes, the whole test run 1 to 3: run each by itself, in the background if your terminal stops long commands.");
    block("Remi Studio:", ...making.slice(cut));
    if (row.id === "first-room" && row.rooms) out.push("The trick of the room needs a film of its own (film-3). The robot plays up to the place where it happens. The number is that place in ROOM: the column of the map, counted from the left. Is the trick a fight? Then a few columns before the foe. Put yours:",
      ...["game start", "game input do='tap jump'", `game eval code=${q(enter(1))}`, `game until code='scene.room.hero.position.x > 45 * ${tile}' n=3600`, "game strip count=12 every=6 to=shots/film-3.png"].map((c) => `  ${run(roots, "remi")} ${c} --project ${q(project)}`));
    if (making.some((c) => / (game strip|look move) /.test(c)) && row.id !== "hero") out.push("Is what you changed not to be seen in them? Film it as well and name the file it makes in hand_in too. do: your own hands. until: the robot plays up to that moment, any value of your game.",
      "  node director/go.mjs film mine do='hold right at 1 for 60, tap x at 70'", `  node director/go.mjs film mine until='${ctx.dimension === "3d" ? "scene.hero.position.x > 12" : "scene.room.clock > 120"}'`);
    if (row.moves && making.some((c) => c.includes(" look move "))) block("Is it another move they mean? This lists them all: put its name in place of the one here, also in hand_in.", `${run(roots, "remi")} look moves --project ${q(project)}`);
    if (row.rooms && row.id !== "first-room" && ctx.dimension !== "3d" && row.use.remi.includes("game op=eval")) out.push("(look move films the hero's own blows, not your new room or boss, so here the robot goes into the room and game op=strip films it.)");
  }

  if (row.id === "publish") block("Start the web build once, in a window as big as a phone:", `node ${q(path.join(roots.director, "phone.mjs"))} --game ${q(game)}`);
  if (row.id === "publish") block("A short trailer, if you want one (needs ffmpeg; the first time it writes the list of shots):", `node ${q(path.join(roots.director, "trailer.mjs"))} --game ${q(game)}`);

  const own = (row.use.director ?? []).map((u) => u.split(" ")[0]);
  // A yes counts only when it is said after the proof it is about, and a lesson comes after both.
  const after = ["person_says", "learn"];
  const all = [...new Set([...own.filter((n) => !after.includes(n)), ...(row.proof?.length ? ["hand_in"] : []), ...(row.marks ? ["judge", "save_mark"] : []),
    ...(row.yes || own.includes("person_says") ? ["person_says"] : []), ...own.filter((n) => after.includes(n)), "next_step"])];
  const notes = [];
  const said = all.map((name) => {
    if (name === "start_game") { notes.push(`Before start_game, write what the person said into director/${row.id === "plan" ? "plan" : "idea"}.json:`, `  ${JSON.stringify(row.id === "plan" ? { jobs: ["...", "...", "..."], foes: ["..."], ...(ctx.kind === "runner" ? { ending: "...", pieces: [{ what: "...", trick: "..." }], stages: [{ metres: 0, speed: 5 }] } : { boss: "...", ending: "...", rooms: [{ what: "...", trick: "...", foes: "...", minutes: 2 }] }), suggested: ["boss"] } : { title: "...", hero: "...", tool: "...", world: "...", feeling: "...", style: "pixel art", kind: "action", dimension: "2d" })}`, row.id === "plan" ? "suggested names what you made up and the person did not say." : `kind is one of: ${KINDS.join(", ")}. dimension is 2d or 3d.`); return director(`${name} ${file(row.id === "plan" ? "plan.json" : "idea.json")}`); }
    if (name === "person_says") { notes.push("Before person_says, the file holds only words the person really wrote: {\"words\":\"...\",\"kind\":\"yes\"}."); return director(`${name} ${file("said.json")}`); }
    if (name === "save_mark") { notes.push(marksLine(row)); return director(`${name} ${file("marks.json")}`); }
    if (name === "learn") return director("help learn");
    if (name === "make_page") notes.push("The first make_page writes director/page.json. Fill it in with the person, then call it again until it says READY. Only then hand_in.");
    if (name === "hand_in") {
      const input = handIn(row, at);
      if (!input) notes.push("Before hand_in, write {\"by\":\"...\",\"files\":[...]} into the file: the files you made or the person sent.");
      return director(`${name} ${input ? q(JSON.stringify(input)) : file("proof.json")}`);
    }
    return director(name);
  });
  part(row.proof?.length || row.marks ? `Hand in${row.marks ? ", then the marks" : ""}${row.yes ? ", then the yes" : ""}` : "Tell the Director");
  // What goes into a file is said before the command that reads it.
  out.push(...notes);
  block("Nerin Director:", ...said);
  // Numbered at the end: a part that stayed empty has no number.
  const full = parts.filter((p, n) => (parts[n + 1]?.from ?? out.length) > p.from);
  full.toReversed().forEach((p, n) => out.splice(p.from, 0, `${full.length - n}. ${p.title.toUpperCase()}`));
  return ["", "Commands for this step, in the order you do them (paste as they are; change the words to fit your game):", ...out].join("\n");
}
