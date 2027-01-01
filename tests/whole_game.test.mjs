// A whole small game, from an empty folder to a phone web build, the way an AI with only a terminal makes it (Ghost
// Code): connect.mjs, then next_step again and again, every printed command run as printed, small real changes to the
// game where a step asks for them. Then the first five steps again over MCP, with the four servers.
//
// EVERY yes, mark and player number here is SIMULATED. It says so in its own words, and it lives in a throwaway game.
//
// It takes long (about 22 minutes for all of it on 4 processors), so it runs only when asked:
//   NERIN_WHOLE=1 node --test tests/whole_game.test.mjs
// The studios: NERIN_SKILLS, NERIN_COMET, NERIN_REMI (or folders beside this one); Godot: NERIN_GODOT or `godot`.
// In parts: NERIN_WHOLE=/a/folder keeps the games there, NERIN_STEPS=3 walks three steps of each and stops; the next
// run goes on from the step the game is at. One dimension: --test-name-pattern=2D (or 3D, or MCP).
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { test } from "node:test";
import zlib from "node:zlib";
import { MARKS } from "../lib/records.mjs";
import { crc32 } from "../lib/zip.mjs";
import { ROOT } from "./helpers.mjs";

const at = (env, name) => [process.env[env], path.join(ROOT, "..", name)].find((p) => p && fs.existsSync(p));
const roots = { skills: at("NERIN_SKILLS", "ghost-game-skills"), comet: at("NERIN_COMET", "comet-kit"), remi: at("NERIN_REMI", "remi-2d-and-3d-studio") };
const godot = [process.env.NERIN_GODOT, process.env.GODOT, "godot"].find((g) => g && spawnSync(g, ["--version"]).status === 0);
const templates = () => {
  const data = process.env.XDG_DATA_HOME || path.join(os.homedir(), process.platform === "darwin" ? "Library/Application Support/Godot" : ".local/share");
  const dir = path.join(data, process.platform === "darwin" ? "" : "godot", "export_templates");
  return fs.existsSync(dir) && fs.readdirSync(dir).some((v) => fs.existsSync(path.join(dir, v, "web_nothreads_release.zip")));
};
const absent = Object.entries(roots).filter(([, dir]) => !dir).map(([id]) => `NERIN_${id.toUpperCase()}`);
const skip = !process.env.NERIN_WHOLE ? "the whole game walk takes many minutes: run it with NERIN_WHOLE=1 (or a folder to keep it in)"
  : absent.length ? `a studio is not here (set ${absent.join(", ")})` : !godot ? "Godot is not here (set NERIN_GODOT, or put godot on the PATH)" : false;

const SIM = "SIMULATED";
const YES = { words: `${SIM} yes: no person said this, it is a test`, kind: "yes" };
const MARKED = { judge: `${SIM} judge`, marks: Object.fromEntries(Object.keys(MARKS).map((k) => [k, 8])), note: `${SIM} mark: a test, no judge looked for a person` };
const ROOMS = [["the first roofs", "cut the rope"], ["the well yard", "light shows the crows"], ["the bell tower", "the boss eats light"]];
const PLAN = {
  jobs: ["cuts foes", "pulls a lantern back", "lights the way"], foes: ["moth thieves", "ash crows"], boss: "the Lantern Eater",
  ending: "every lantern of the village burns again", rooms: ROOMS.map(([what, trick]) => ({ what, trick, foes: "moth thieves", minutes: 2 })),
  suggested: ["jobs", "foes", "boss", "ending", "rooms", "title"],
};
const IDEA = {
  "2d": { title: "Lantern Ninja", hero: "a ninja in a red scarf", tool: "a short blade and a lantern hook", world: "a mountain village at night", feeling: "quick and brave", style: "pixel art", kind: "action", dimension: "2d" },
  "3d": { title: "Lantern Ninja", hero: "a ninja in a red scarf", tool: "a short blade and a lantern hook", world: "a village on small islands at night", feeling: "quick and brave", style: "smooth 3d shapes", kind: "adventure", dimension: "3d" },
};

// ---- the small changes a maker makes, one for each step that builds something ----

function edit(game, rel, from, to) {
  const file = path.join(game, "godot", rel);
  const text = fs.readFileSync(file, "utf8");
  if (text.includes(to)) return;
  const got = text.replace(from, to);
  assert.notEqual(got, text, `${rel} has no ${from}: the starter changed, so this test has to change its edit`);
  fs.writeFileSync(file, got);
}
function engine(game, ...args) {
  const got = spawnSync(godot, ["--headless", ...args], { cwd: path.join(game, "godot"), encoding: "utf8", timeout: 180000 });
  assert.equal(got.status, 0, `godot ${args.join(" ")}\n${got.stdout.slice(-600)}${got.stderr.slice(-600)}`);
}
const stage = (game) => engine(game, "-s", "kit/stage/tools/stage.gd", "--", "place=res://game/place.gd", "out=res://art/place");
// The blade sound Comet Kit made. Not in a test run without a screen: a sound still playing at its end is counted as a leak.
const ring = (game, rel, after, when) => edit(game, rel, after, `${after}\tif ${when}DisplayServer.get_name() != "headless":\n\t\tvar ring := AudioStreamPlayer.new()      # this game's own blade sound (Comet Kit)\n\t\tring.stream = load("res://sound/sword.wav")\n\t\tring.finished.connect(ring.queue_free)\n\t\tadd_child(ring)\n\t\tring.play()\n`);

const sound = (game) => {
  const got = spawnSync(process.execPath, [path.join(roots.comet, "studio.mjs"), "make_sound", JSON.stringify({ recipe: { kind: "sword", weight: "heavy", material: "rusty", seed: 7 }, into: "sound", as: "sword" }), "--out", path.join(game, "comet"), "--project", path.join(game, "godot")], { encoding: "utf8" });
  assert.equal(got.status, 0, got.stdout + got.stderr);
};

// What the rooms step asks for: the game starts room n. This tiny game is one place, so a later room begins further on in it.
const ENTER = {
  "2d": ["func _go_on() -> void:\n", "const BUILT: int = 2\n\n\nfunc enter_room(n: int) -> void:\n\tif n > BUILT:             # a room that is not built yet does not start\n\t\treturn\n\tmode = Mode.LOST\n\tstart()\n\tif n > 1:\n\t\troom.hero.place(room.map.spawn(str(n - 1)))\n\n\n"],
  "3d": ["func _physics_process(delta: float) -> void:\n", "const BUILT: int = 2\n\n\nfunc enter_room(n: int) -> void:\n\tif n > BUILT:\n\t\treturn\n\tmode = \"lost\"\n\tstart()\n\tif n > 1:\n\t\thero.position = land.spots[str(n - 1)][0] + Vector3(0, 0.1, 0)\n\n\n"],
};
const built = (game) => edit(game, "game/main.gd", "const BUILT: int = 2", "const BUILT: int = 3");
const enterable = (game, dimension) => edit(game, "game/main.gd", ENTER[dimension][0], ENTER[dimension][1] + ENTER[dimension][0]);

const CHANGES = {
  "2d": {
    hero(g) { // the picked design, painted by hand: Remi's 2D hero is drawn by code
      edit(g, "game/hero_body.gd", /"coat": \[.*\],       # the coat/, '"coat": ["#0d1024", "#1c2148", "#2b2f55", "#444c82", "#7a86b8"],       # the coat');
      edit(g, "game/hero_body.gd", /"sash": \[.*\],       # scarf/, '"sash": ["#4a0c14", "#8a1c24", "#d8343a", "#f0646a", "#ffb8b0"],       # scarf');
      engine(g, "-s", "kit/draw/tools/draw.gd", "--", "body=res://game/hero_body.gd", "out=res://art/hero");
    },
    "first-room"(g) {
      sound(g);
      edit(g, "game/data.gd", "w...l.......w...l....#....#", "w.l.l.l.....w.l.l....#....#");
      edit(g, "game/data.gd", '"won": "THE LIGHT IS YOURS"', '"won": "THE LANTERNS BURN AGAIN"');
      ring(g, "game/room.gd", "func _felt(what: String, how: Dictionary) -> void:\n", 'what == "hit" and ');
      stage(g);
    },
    look(g) { edit(g, "game/place.gd", /"air": \[[^\]]*\]/, '"air": ["#070a1c", "#101638", "#1b2456", "#283478", "#3b4c92", "#5468a8", "#7484b8", "#a4a8c4", "#dccca8", "#fff0b8"]'); stage(g); },
    "rooms-2"(g) { // one more stretch of ledge in the room
      enterable(g, "2d");
      edit(g, "game/data.gd", '"#..........------.....................................#....#",', '"#..........------...........------....................#....#",');
      stage(g);
    },
    boss(g) {
      built(g);
      engine(g, "-s", "tools/studio.gd", "--", "foe", "eater", "walker");
      const file = path.join(g, "godot/game/cast.json"), cast = JSON.parse(fs.readFileSync(file, "utf8"));
      Object.assign(cast.foes.eater, { at: [55, 21], data: { hp: 30 } });
      fs.writeFileSync(file, JSON.stringify(cast, null, 1));
    },
    sound(g) { edit(g, "game/data.gd", '"won": "THE LANTERNS BURN AGAIN"', '"won": "THE LANTERNS SING AGAIN"'); },
  },
  "3d": {
    "first-room"(g) { // a village at night, and the blade's own sound
      sound(g);
      edit(g, "game/data.gd", 'static var SKY: String = "day"', 'static var SKY: String = "night"');
      edit(g, "game/data.gd", 'static var ISLE: String = "isles"', 'static var ISLE: String = "village"');
      ring(g, "game/hero.gd", "func _begin(n: int) -> void:\n", "");
    },
    look(g) { edit(g, "game/data.gd", '"grass": Color("#86c765")', '"grass": Color("#6fae7a")'); },
    "rooms-2"(g) { enterable(g, "3d"); edit(g, "game/data.gd", '"..........o.............",', '"..........o......L......",'); },
    boss(g) { built(g); edit(g, "game/data.gd", '"..H..f...2...B.....C....",', '"..H..f...2...B..f..C....",'); },
    sound(g) { edit(g, "game/data.gd", 'const MUSIC: String = "town"', 'const MUSIC: String = ""'); },
  },
};

// ---- the walk in a terminal ----

const sh = (game, command) => spawnSync("sh", ["-c", command], { cwd: game, encoding: "utf8", timeout: 600000, maxBuffer: 1e8 });
const write = (file, value) => fs.writeFileSync(file, `${JSON.stringify(value)}\n`);
const save = (game, why) => sh(game, `git add -A && git -c user.name=walk -c user.email=walk@example.invalid commit -qm '${why}'`);

// Remi Studio keeps a started game running: end it, or a Godot stays behind.
const stop = (game) => spawnSync(process.execPath, [path.join(roots.remi, "tools/godot/cli.mjs"), "game", "stop", "--project", path.join(game, "godot")], { timeout: 60000 });

// The whole answer of a Director command: a long one ends with the file that holds all of it.
const whole = (out) => {
  const rest = /\n\.\.\. the rest is in (.+)\n/.exec(out);
  return rest ? fs.readFileSync(rest[1], "utf8") : out;
};

function walk(t, dimension, game, most) {
  const slow = [];
  const run = (command) => {
    const began = Date.now();
    const got = sh(game, command);
    const took = Math.round((Date.now() - began) / 1000);
    if (took > 100) slow.push(`${took} s: ${command}`);
    assert.equal(got.status, 0, `${command}\n${got.stdout.slice(-1500)}${got.stderr.slice(-1500)}`);
    return whole(got.stdout);
  };
  const director = `node ${path.join(ROOT, "studio.mjs")}`;
  const d = (name) => path.join(game, "director", name);
  if (!fs.existsSync(d("STUDIOS.md"))) {
    assert.deepEqual(fs.readdirSync(game), [], "the folder is empty");
    run("git init -q");
    run(`node ${path.join(ROOT, "connect.mjs")} ghost-code --game ${game} --from skills=${roots.skills} --from comet=${roots.comet} --from remi=${roots.remi} --write`);
    assert.match(fs.readFileSync(d("STUDIOS.md"), "utf8"), /next_step --game/);
  }
  let out = run(`${director} next_step --game ${game}`), before = null, steps = 0;
  while (!/^FINISHED$/m.test(out)) {
    const id = /\[id ([\w-]+)\]/.exec(out)?.[1];
    assert.ok(id, `no step and not finished:\n${out}`);
    assert.notEqual(id, before, `the printed commands did not pass the step ${id}, so an AI has no next step:\n${out}`);
    if (most && steps++ >= most) return t.diagnostic(`stopped before the step ${id}: run again to go on`);
    before = id;
    t.diagnostic(`step ${id}`);
    const kind = id.replace(/-[\d-]+$/, "");
    const change = CHANGES[dimension][kind === "rooms" ? "rooms-2" : kind];
    const commands = out.split("\n").filter((l) => /^ {2}(node|mv) /.test(l)).map((l) => l.trim());
    assert.ok(commands.length, `no command for ${id}`);
    let changed = !change, starts = 0, files = null;
    const make = () => {
      if (changed) return;
      change(game);
      engine(game, "--import");
      changed = true;
    };
    for (const command of commands) {
      const director_ = command.startsWith(director) || command.startsWith("node director/go.mjs director ");
      // The change comes before Remi Studio looks at the game. For the look: between the picture before and after.
      if ((command.includes(roots.remi) || /^node director\/go\.mjs (remi|film)\b/.test(command)) && !/ (help|studio) /.test(command.replace("director/go.mjs", "")) && fs.existsSync(path.join(game, "godot/project.godot"))) {
        if (id !== "look" || /go\.mjs film after/.test(command) || (/ game start( |$)/.test(command) && ++starts === 2)) make();
      }
      if (director_) {
        if (command.includes(" start_game @")) write(d(id === "plan" ? "plan.json" : "idea.json"), id === "plan" ? PLAN : IDEA[dimension]);
        if (/ person_says( |$)/.test(command)) write(d("said.json"), YES);
        if (/ save_mark( |$)/.test(command)) write(d("marks.json"), MARKED);
        if (/ hand_in( |$)/.test(command)) {
          make();
          save(game, id);
          if (command.includes("proof.json")) write(d("proof.json"), { by: `${SIM} person`, files: files ?? picture(game, id) });
        }
      }
      const said = run(command);
      // player_numbers as printed copies the logger and asks for the logs: here they are, and say what they are.
      if (director_ && / player_numbers( |$)/.test(command)) {
        fs.mkdirSync(path.join(game, "logs"), { recursive: true });
        fs.writeFileSync(path.join(game, "logs/sim.jsonl"), [1, 2, 3].map((n) => JSON.stringify({ run: `${SIM}-${n}`, room: "room1", event: "end", seconds: 90 })).join("\n"));
        files = ["logs/sim.jsonl"];
        run(`${director} player_numbers '${JSON.stringify({ files })}' --game ${game}`);
      }
      // make_page as printed writes the list. A person fills it in; here it is made up, and says so. Then it is asked again.
      if (director_ && / make_page( |$)/.test(command)) {
        assert.match(said, /I wrote director\/page\.json/);
        page(game, d("page.json"));
        const ready = run(command);
        assert.match(ready, /^READY/m);
        assert.match(ready, /LOOK {4}SIMULATED/);
      }
      if (command.includes(" project export ")) {
        for (const made of ["index.html", "index.wasm", "index.pck"]) assert.ok(fs.statSync(path.join(game, "godot/build", made)).size > 0, made);
        const bytes = fs.readdirSync(path.join(game, "godot/build")).reduce((sum, f) => sum + fs.statSync(path.join(game, "godot/build", f)).size, 0);
        t.diagnostic(`the web build weighs ${(bytes / 1e6).toFixed(1)} MB`);
      }
      if (director_ && / next_step( |$)/.test(command)) out = said;
    }
    // FINISHED prints its own commands: the board, and the rest of them.
    if (/^FINISHED$/m.test(out)) for (const c of out.split("\n").filter((l) => / show_board( |$)/.test(l))) run(c.trim());
  }
  assert.ok(fs.existsSync(d("board.html")) || most, "the board");
  for (const s of slow) t.diagnostic(`OVER 100 SECONDS: ${s}`);
  t.diagnostic(`FINISHED (${dimension})`);
}

// The list of the page, filled in for nobody. The pictures are those of the phone check, the list picture is one flat colour.
function page(game, file) {
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  const [wide, high] = [630, 500], head = Buffer.alloc(13);
  head.writeUInt32BE(wide, 0); head.writeUInt32BE(high, 4); head.set([8, 2, 0, 0, 0], 8);
  const part = (name, data) => {
    const body = Buffer.concat([Buffer.from(name, "latin1"), data]), out = Buffer.alloc(8);
    out.writeUInt32BE(data.length, 0); out.writeUInt32BE(crc32(body), 4);
    return Buffer.concat([out.subarray(0, 4), body, out.subarray(4)]);
  };
  fs.mkdirSync(path.join(game, "store"), { recursive: true });
  fs.writeFileSync(path.join(game, "store/cover.png"), Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), part("IHDR", head), part("IDAT", zlib.deflateSync(Buffer.alloc((wide * 3 + 1) * high, 60))), part("IEND", Buffer.alloc(0))]));
  Object.assign(list, {
    line: "Bring the stolen lanterns of a mountain village back, one roof at a time.",
    about: [`${SIM} text of a test.`, "You are a ninja in a red scarf with a short blade and a lantern hook.", "Moth thieves took every light of the village. Cut them, and the light is yours."],
    controls: { keys: "arrows walk, Z jump, X cut", touch: "round buttons under the thumbs" }, cover: "store/cover.png",
    pictures: ["wide-1-start", "wide-2-tapped", "tall-1-start"].map((n) => `director/phone/${n}.png`), credits: [`${SIM} maker`],
    age: Object.fromEntries(Object.keys(list.age).map((k) => [k, `${SIM} answer: no`])), ai: { used: true, for: `${SIM} answer: all of it, a test made it` },
    licences: [{ what: "Godot Engine", by: "Godot Engine contributors", licence: "MIT", link: "https://godotengine.org/license" }],
  });
  fs.writeFileSync(file, JSON.stringify(list, null, 2));
}

// The picture the person sends from their phone: here a copy of the newest picture of the game, and it says so.
function picture(game, id) {
  assert.equal(id, "phone", `${id} asks for a file that no printed command makes`);
  fs.mkdirSync(path.join(game, "phone"), { recursive: true });
  const shot = ["after", "room"].map((n) => path.join(game, "godot/shots", `${n}.png`)).find((f) => fs.existsSync(f));
  fs.copyFileSync(shot, path.join(game, `phone/${SIM}.png`));
  return [`phone/${SIM}.png`];
}

function folder(t, name) {
  const kept = process.env.NERIN_WHOLE !== "1";
  const dir = kept ? path.resolve(process.env.NERIN_WHOLE, name) : fs.mkdtempSync(path.join(os.tmpdir(), `nerin-${name}-`));
  fs.mkdirSync(dir, { recursive: true });
  if (!kept) t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return fs.realpathSync(dir);
}

for (const dimension of ["2d", "3d"]) {
  test(`${dimension.toUpperCase()}: from an empty folder to a phone web build, printed commands unchanged`, { skip: skip || (!templates() && "Godot's web export template is not here") }, (t) => {
    const game = folder(t, `walk-${dimension}`);
    try { walk(t, dimension, game, Number(process.env.NERIN_STEPS) || 0); } finally { stop(game); }
  });
}

// ---- the first five steps over MCP ----

function server(t, game, { command, args, env }) {
  const child = spawn(command, args, { cwd: game, env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "ignore"] });
  t.after(() => child.kill());
  const waiting = new Map();
  readline.createInterface({ input: child.stdout }).on("line", (line) => {
    const msg = JSON.parse(line);
    waiting.get(msg.id)?.(msg);
  });
  let n = 0;
  return (method, params) => new Promise((resolve, reject) => {
    const id = ++n;
    const timer = setTimeout(() => reject(new Error(`no answer to ${method} ${params?.name ?? ""} in 100 s`)), 100000);
    waiting.set(id, (msg) => { clearTimeout(timer); resolve(msg); });
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
  });
}

const FLAT = { kind: "pixel", name: "ninja", size: [16, 20], outline: "dark", parts: [{ name: "body", shape: "rect", at: [5, 8], size: [6, 8], colour: "#2b2f55" }, { name: "head", shape: "ellipse", at: [4, 2], size: [8, 8], colour: "#2b2f55" }, { name: "scarf", shape: "rect", at: [4, 9], size: [8, 2], colour: "#d8343a" }] };

async function overMcp(t, dimension, game) {
  for (const made of [spawnSync("git", ["init", "-q"], { cwd: game }), spawnSync(process.execPath, [path.join(ROOT, "connect.mjs"), "claude-code", "--game", game,
    "--from", `skills=${roots.skills}`, "--from", `comet=${roots.comet}`, "--from", `remi=${roots.remi}`, "--write"], { encoding: "utf8" })]) assert.equal(made.status, 0, made.stdout);
  const { mcpServers } = JSON.parse(fs.readFileSync(path.join(game, ".mcp.json"), "utf8"));
  const studio = {}, tools = {};
  for (const [id, name] of Object.entries({ director: "nerin-director", comet: "comet-kit", remi: "remi", skills: "ghost-game-skills" })) {
    studio[id] = server(t, game, mcpServers[name]);
    await studio[id]("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "walk", version: "1" } });
    tools[id] = (await studio[id]("tools/list", {})).result.tools.map((tool) => tool.name);
  }
  let used = [];
  const call = async (id, name, args = {}) => {
    const got = await studio[id]("tools/call", { name, arguments: args });
    const text = got.result?.content?.map((c) => c.text ?? "").join("\n") ?? JSON.stringify(got.error);
    assert.ok(!got.error && !got.result.isError, `${id} ${name} ${JSON.stringify(args)}\n${text.slice(0, 1500)}`);
    used.push(args.op && id === "remi" ? `${name} op=${args.op}` : name);
    return text;
  };
  const remi = (tool, op, more = {}) => call("remi", tool, { op, ...more });
  let step = "";
  const next = async () => {
    // Every tool and op the step named is there, and was used in this walk (scene edit and add ons only read about).
    for (const [, title, list] of step.matchAll(/^(Comet Kit|Remi Studio|Nerin Director|Ghost Game Skills) (?:tools and ops|tools): (.+)$/gm)) {
      const id = { "Comet Kit": "comet", "Remi Studio": "remi", "Nerin Director": "director", "Ghost Game Skills": "skills" }[title];
      for (const use of list.split("; ")) {
        const [name, op] = use.split(" ");
        assert.ok(tools[id].includes(name), `${title} has no tool ${name}`);
        if (name !== "scene" && name !== "change_hero") assert.ok(used.some((u) => u === (id === "remi" ? `${name} ${op}` : name)), `this walk never made the call ${use}`);
      }
    }
    used = [];
    step = await call("director", "next_step");
    for (const name of /get_skill\): (.+)\.$/m.exec(step)?.[1].split(", ") ?? []) await call("skills", "get_skill", { name });
    return step;
  };
  const is = (id) => assert.match(step, new RegExp(`\\[id ${id}\\]`), step);
  const proof = async (files, more = {}) => {
    save(game, "proof");
    await call("director", "hand_in", { by: "builder", files, ...more });
  };
  const judged = async () => {
    await call("director", "judge");
    await call("director", "save_mark", MARKED);
  };
  const film = async (to) => {
    await remi("game", "start");
    await remi("game", "input", { do: dimension === "3d" ? "tap jump at 40" : "tap jump" });
    await remi("game", "strip", { do: "tap jump at 8, hold up at 40 for 30, tap x at 84, tap x at 102", count: 12, every: 10, to });
    return `godot/${to}`;
  };
  const tests = () => remi("test", "run");

  await next();
  is("idea");
  await call("director", "start_game", IDEA[dimension]);
  await next();
  is("plan");
  await call("director", "start_game", PLAN);
  await call("director", "check_plan");
  await call("director", "person_says", YES);
  await next();
  is("grayboxes");
  await call("skills", "recommend_skills", { task: "Gray boxes: make moving and hitting feel good" });
  await remi("studio", "new", { kind: dimension === "3d" ? "adventure" : "side-action", folder: "godot", title: IDEA[dimension].title });
  await call("skills", "add_feel_tricks");
  let shown;
  if (dimension === "3d") shown = await film("shots/film.png");
  else {
    await remi("game", "start");
    await remi("game", "input", { do: "tap jump" });
    await call("remi", "look", { op: "move", move: ["combo"] });
    shown = "godot/look_film/combo/film.png";
  }
  await proof([shown], { test_output: await tests() });
  await judged();
  await next();
  is("hero");
  if (dimension === "3d") {
    await call("comet", "list_heroes");
    await call("comet", "make_hero", { words: "blue ninja", for: "remi-adventure" });
    // The step says to rename the starter's hero. No studio has a tool for it: an app does it with its own file tool.
    assert.match(step, /rename art\/hero\.glb to art\/hero\.glb\.starter/);
    fs.renameSync(path.join(game, "godot/art/hero.glb"), path.join(game, "godot/art/hero.glb.starter"));
    await call("comet", "make_hero", { words: "red ninja", for: "remi-adventure", into: "art", as: "hero" });
    await tests();
    shown = await film("shots/hero.png");
  } else {
    await call("comet", "get_guide", { kind: "pixel" });
    for (const tool of ["check_recipe", "look"]) await call("comet", tool, { recipe: FLAT });
    await call("comet", "change_part", { recipe: FLAT, part: "scarf", changes: { colour: "#f0a02c" } });
    await call("comet", "make_pixel", { recipe: FLAT, into: "art", as: "hero_design" });
    // The judge has to see the hero that is played, too.
    await remi("game", "start");
    await remi("game", "input", { do: "tap jump" });
    await remi("game", "step", { n: 60 });
    await remi("game", "shot", { to: "shots/hero.png" });
    shown = ["godot/art/hero_design.png", "godot/shots/hero.png"];
  }
  await proof([shown].flat());
  await judged();
  await call("director", "person_says", YES);
  await next();
  is("first-room");
  const gem = { name: "gem", size: [8, 8, 8], palette: { blue: "#3f6fa8" }, parts: [{ name: "gem", shape: "sphere", at: [1, 1, 1], size: [6, 6, 6], colour: "blue" }] };
  await call("comet", "make_sheet", { recipe: gem, into: "art", as: "gem" });
  if (dimension === "3d") await call("comet", "make_3d", { recipe: gem, into: "art", as: "gem_solid" }); // in 3D the steps name this one for things
  await call("comet", "make_sound", { recipe: { kind: "sword", weight: "heavy", material: "rusty", seed: 7 }, into: "sound", as: "sword" });
  await remi("asset", "info", { path: `art/hero.${dimension === "3d" ? "glb" : "png"}` });
  await remi("game", "start");
  await remi("game", "input", { do: "tap jump at 40" });
  await remi("game", "step", { n: 60 });
  await remi("game", "shot", { to: "shots/room.png" });
  const green = await tests();
  if (dimension === "3d") shown = await film("shots/film.png");
  else {
    await call("remi", "look", { op: "move", move: ["combo"] });
    // The Director's robot plays up to a foe that warns.
    await remi("game", "eval", { code: 'load("res://nerin/robot.gd").play(scene, 1)' });
    await remi("game", "until", { code: 'load("res://nerin/robot.gd").ready(scene)', n: 1200 });
    await remi("game", "strip", { count: 12, every: 6, to: "shots/film-1.png" });
    shown = ["godot/look_film/combo/film.png", "godot/shots/film-1.png"];
  }
  await proof(["godot/shots/room.png", shown].flat(), { test_output: green });
  await judged();
  await call("director", "person_says", YES);
  await next();
  is("look");
  t.diagnostic(`MCP ${dimension}: five steps passed, the sixth is given`);
}

for (const dimension of ["2d", "3d"]) {
  test(`MCP ${dimension.toUpperCase()}: the first five steps with the four servers`, { skip }, async (t) => {
    const game = folder(t, `mcp-${dimension}`), done = path.join(game, "walked");
    if (fs.existsSync(done)) return t.diagnostic("this part is done: its folder says so");
    for (const name of fs.readdirSync(game)) fs.rmSync(path.join(game, name), { recursive: true, force: true }); // a half one starts again
    try { await overMcp(t, dimension, game); } finally { stop(game); }
    fs.writeFileSync(done, "");
  });
}
