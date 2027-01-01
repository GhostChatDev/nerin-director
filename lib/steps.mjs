// The steps are data (steps.json). Here they are fitted to the game: kind, 2D or 3D, the number of rooms or road pieces.
import fs from "node:fs";
import { oldRunner } from "./road.mjs";
import { enter, READY } from "./robot.mjs";

const DATA = JSON.parse(fs.readFileSync(new URL("../steps.json", import.meta.url), "utf8"));
export const DIRECTOR_TOOLS = ["start_game", "check_plan", "next_step", "hand_in", "judge", "save_mark", "person_says", "player_numbers", "make_page", "learn", "show_board"];
export const STUDIOS = { director: "Nerin Director", comet: "Comet Kit", remi: "Remi Studio", skills: "Ghost Game Skills" };

// A variant adds to lists and texts of `use`, `read`, `add`, and replaces anything else. An `own` one is a whole new step.
function fit(row, variant) {
  if (!variant) return row;
  if (variant.own) return { ...row, ...variant };
  const out = { ...row, ...variant };
  out.read = [...(row.read || []), ...(variant.read || [])];
  out.use = { ...row.use, ...variant.use };
  if (variant.add) out.what = `${row.what} ${variant.add}`;
  return out;
}

// Words of an adventure that is a place of joined rooms. Remi's castle starter fits it better than side-action.
const CASTLE = /\b(castles?|dungeons?|towers?|temples?|palaces?|ruins?|caves?|mazes?|labyrinths?|crypts?|fortress|explor\w*|metroidvania)\b/i;

// The starter is chosen by kind AND dimension. Kind has chosen for 2D and "3d" has one starter; here is what is left.
function started(row, raw, idea) {
  if (idea?.kind === "runner" && idea.dimension !== "3d" && ["first-road", "road"].includes(row.id)) return { ...row, what: `${row.what} ${PIECES}` };
  if (row.id !== "grayboxes") return row;
  if (idea?.kind === "runner" && idea.dimension !== "3d") return { ...row, what: `${row.what} The pieces of the way, the pace and what ends a run are in game/road.gd.` };
  if (idea?.dimension === "3d") {
    const change = row.change?.[idea.kind];
    return change ? { ...row, what: `${row.what} ${change}` } : row;
  }
  if (idea?.kind !== "adventure") return row;
  const castle = CASTLE.test([idea.title, idea.world, idea.ending, ...(idea.jobs || [])].join(" "));
  const out = castle ? fit(row, { use: raw.variants.castle.use }) : row;
  const why = castle
    ? "Your words are about a place of joined rooms, so it starts from Remi Studio's castle starter. If it is one way from left to right, use kind=side-action instead."
    : "It starts from Remi Studio's side-action starter. If it is many joined rooms to explore, use kind=castle instead.";
  return { ...out, what: `${out.what} ${why}` };
}

// Remi's 3D starter has no kit/look camera, so look op=move cannot film there. game op=strip makes a sheet of frames too.
const SHEET = 'look op=move does not work on the 3D starter. Film a move with game op=start, then game op=input do="tap jump at 40" (this leaves the title screen), game op=step n=60 (he lands), then game op=strip do="tap jump at 8, hold up at 40 for 30, tap x at 84, tap x at 102" count=12 every=10 to=shots/film.png (x cuts): that sheet of frames counts as the film. A moving film too, if ffmpeg is there: look op=movie to=shots/move.mp4.';
const RUN_SHEET = 'Film the run where things are in the way: game op=start, game op=input do="tap jump at 40" (this leaves the title screen), game op=eval so that the bot of the starter (tests/bot.gd) plays, game op=until a foe is ahead past the count of metres you want, then game op=strip to=shots/film.png count=12 every=10: that sheet of frames counts as the film. The count at the top says how far he is: change the metre to see another stretch.';
const PIECES = 'Put your road pieces first in PIECES in game/road.gd, in the order of ROAD.md: every run begins with the first four as written (SCHOOL in game/track.gd says how many), so the film reaches them.';
const RUN_SHOTS = 'Pictures are of the playing game, never of the title screen: take them with game op=shot where the run is filmed. For before and after, start the game again after the change.';
const SHOTS = 'Pictures are of the playing game, never of the title screen: game op=start, game op=input do="tap jump at 40", game op=step n=60, then game op=shot. For before and after, start the game again after the change.';
const PLAY_SHOTS = 'Pictures are of the playing game, never of the title screen: take them with game op=shot. For before and after, start the game again after the change.';
const swap = (uses, use, by) => [...new Set(uses.flatMap((u) => (u === use ? by : [u])))];

// Remi's 3D starter and its endless run wait on a title screen, and `look scene` pictures exactly that.
export const titled = (idea) => idea?.dimension === "3d" || idea?.kind === "runner";

// Every 2D starter opens on a title screen too. Its moves are filmed past it (look op=move), its pictures are not.
function played(row) {
  const uses = row.use?.remi;
  if (!uses?.some((u) => u === "look op=scene" || u === "look op=compare")) return row;
  const shots = ["game op=start", "game op=input", "game op=step", "game op=shot"];
  const remi = uses.includes("look op=scene") ? swap(uses, "look op=scene", shots) : swap(uses, "look op=compare", [...shots, "look op=compare"]);
  return { ...row, what: `${row.what} ${PLAY_SHOTS}`, use: { ...row.use, remi } };
}

// The rooms and the boss are filmed where they are: the robot goes in and plays (robot.mjs). look op=move shows only the hero's own blows.
export const ROOM_FILM = ["game op=start", "game op=input", "game op=eval", "game op=until", "game op=strip"];
const NO_MOVE = [/ Film a move \(look op=move[^)]*\)\./, /: look op=move lays [^.]*\(pair\.png\)/];
const unsaid = (what) => NO_MOVE.reduce((w, no) => w.replace(no, ""), what);
const ENTER = "The game needs func enter_room(n: int) -> void in game/main.gd: it starts room n at once, 1 is the first. A room that asks for other hands than tests/bot.gd has gets its own test player, tests/bot_<n>.gd.";
const ROOMS_SHOWN = `${ENTER} Film the room itself, played by the Director's robot: game op=start, game op=input do="tap jump at 40", then for room n game op=eval code='${enter("n")}', game op=until code='${READY}' n=1200 (somebody is near), game op=strip count=12 every=12 to=shots/film-1.png, and the next one to=shots/film-2.png.`;
const FIRST_SHOWN = `Film a foe too, how it warns and strikes, played by the Director's robot: game op=start, game op=input do="tap jump at 40", game op=eval code='${enter(1)}', game op=until code='${READY}' n=1200, then game op=strip count=12 every=6 to=shots/film-1.png, and the next one to=shots/film-2.png.`;
// In a terminal the commands stand below, so the text need not say them once more.
export const short = (what) => what.replace(" (give studio op=new title= the name of the game, or it is named after the folder)", "").replace(/ Film a move \(look op=move[^)]*\)\./, "").replace(ROOMS_SHOWN, `${ENTER} The Director's robot plays the room; the commands below film that.`).replace(FIRST_SHOWN, "Film a foe too, how it warns and strikes: the Director's robot plays, the commands below film it.").replace(SHEET, "The commands below film a move past the title screen.").replace(RUN_SHEET, "The commands below film the run where things are in the way.").replace(` ${PLAY_SHOTS}`, "").replace(` ${SHOTS}`, "").replace(` ${RUN_SHOTS}`, "");
const EVERY = "test op=run words=every_room";
const roomed = (row, idea) => {
  if (!idea || idea.kind === "runner" || !/^(first-room|rooms|boss|robot-test)\b/.test(row.id ?? "") || !row.use?.remi) return row;
  if (row.id === "robot-test") return { ...row, enter: true, what: `${row.what} ${ENTER} Then the Director's own test goes through every room of the plan: ${EVERY}.`, use: { ...row.use, remi: [...new Set([...row.use.remi, EVERY])] } };
  if (!row.use.remi.includes("look op=move")) return { ...row, enter: true };
  // Room 1 keeps the film of the move beside that of the room: weight and hits are seen in the one, a foe that warns in the other.
  if (row.id === "first-room" && idea.dimension !== "3d") return { ...row, enter: true, rooms: [1], what: `${row.what} ${FIRST_SHOWN}`, use: { ...row.use, remi: swap(row.use.remi, "look op=move", ["look op=move", ...ROOM_FILM]) } };
  if (row.id === "first-room") return row;
  return { ...row, enter: true, what: `${unsaid(row.what)} ${ROOMS_SHOWN}`, use: { ...row.use, remi: swap(swap(row.use.remi, "look op=move", ROOM_FILM), "test op=playtest", ["test op=run", EVERY]) } };
};

// The same steps in a project without a test player: filmed with the hands, and nothing named that is not there.
const BY_HAND = "tests/bot.gd is not there, so the Director's robot cannot play here.";
export function handmade(row) {
  if (!row.enter) return row;
  const { rooms, ...rest } = row;
  const remi = row.use.remi.filter((u) => !["game op=eval", "game op=until", EVERY].includes(u));
  const what = row.what.replace(` ${FIRST_SHOWN}`, ` ${BY_HAND} To show how a foe warns and strikes, play up to it with game op=input and film with game op=strip count=12 every=6 to=shots/film.png.`).replace(ROOMS_SHOWN, `${BY_HAND} Play up to the new room yourself with game op=input, then film it with game op=strip count=12 every=12 to=shots/film.png.`)
    .replace(` ${ENTER} Then the Director's own test goes through every room of the plan: ${EVERY}.`, ` ${BY_HAND} Play through every room yourself with game op=input.`);
  return { ...rest, enter: false, what, use: { ...row.use, remi: row.id === "robot-test" ? [...new Set([...remi, "game op=start", "game op=input"])] : remi } };
}

export function fitted(raw, idea) {
  const given = roomed(raw, idea);
  if (!titled(idea)) return idea ? played(given) : given;
  const deep = idea.dimension === "3d";
  const row = deep ? { ...fit(given, given.deep) } : given;
  // Two skills are about flat pictures: a 3D game reads another one in their place.
  const flat = ["godot-2d-light-and-mood", "tiles-and-room-art"];
  if (deep && row.read?.some((r) => flat.includes(r))) row.read = [...new Set([...row.read.filter((r) => !flat.includes(r)), "blender-materials-and-light"])];
  if (deep && row.id !== "hero" && row.use?.comet) row.use = { ...row.use, comet: [...new Set(row.use.comet.map((u) => (["make_sheet", "make_sprite"].includes(u) ? "make_3d" : u)))] };
  let remi = row.use?.remi, what = row.what;
  if (!remi) return row;
  if (deep && remi.includes("test op=playtest")) {
    // Remi's robot player is for its 2D games: on the 3D starter it never ends. The game is played by hand.
    remi = swap(remi, "test op=playtest", ["test op=run", "game op=start", "game op=input"]);
    what = `${what} Remi Studio's robot player is for its 2D games: in 3D, run the tests and play it through with game op=input.`;
  }
  if (remi.includes("look op=move")) {
    remi = swap(remi, "look op=move", ["game op=start", "game op=input", "game op=strip"]);
    what = `${unsaid(what)} ${deep ? SHEET : RUN_SHEET}`;
  }
  const compare = remi.includes("look op=compare");
  if (remi.includes("look op=scene") || compare) {
    const shots = ["game op=start", "game op=input", ...(deep ? ["game op=step"] : []), "game op=shot"];
    remi = remi.includes("look op=scene") ? swap(remi, "look op=scene", shots) : swap(remi, "look op=compare", [...shots, "look op=compare"]);
    // The picture is taken first: the fight of the film strip may leave the hero hurt or gone.
    if (remi.includes("game op=strip")) remi = [...remi.filter((u) => u !== "game op=strip"), "game op=strip"];
    what = `${what} ${deep ? SHOTS : RUN_SHOTS}`;
  }
  return { ...row, what, use: { ...row.use, remi } };
}

// Comet Kit draws pixel art and smooth 3D shapes. Another style is said, never promised.
function styled(row, idea) {
  const style = String(idea?.style || "");
  if (row.id !== "hero" || !style || idea.dimension === "3d") return row;
  if (/pixel/i.test(style)) return row;
  if (/3d|smooth/i.test(style)) return { ...row, use: { comet: ["get_guide kind=thing", "check_recipe", "look", "change_part", "make_sheet"] } };
  return { ...row, what: `First ask the person: Comet Kit draws pixel art or smooth 3D shapes. Comet Kit cannot draw ${style.length > 40 ? "the style they named" : style}. Shall it be one of the two, or does somebody else draw it? ${row.what}` };
}

export function stepList({ idea, plan }) {
  const old = oldRunner({ idea, plan }); // then only the gray boxes are a runner's own, as they were
  const rows = DATA.steps.flatMap((raw) => {
    const kind = old && raw.id !== "grayboxes" ? undefined : idea?.kind;
    let row = fit(fit(raw, raw.variants?.[kind]), raw.variants?.[idea?.dimension]);
    row = fitted(styled(started(row, raw, idea), idea), idea);
    if (row.id === "boss" && row.enter && plan?.rooms) row.rooms = [plan.rooms];
    if (!row.repeat || !plan?.rooms) return [row];
    // The first is done before. Of rooms the last is the boss room; a road has none. The others, two by two.
    const last = row.repeat === "pieces" ? plan.rooms : plan.rooms - 1;
    const name = row.repeat === "pieces" ? "road piece" : "room";
    const out = [];
    for (let n = 2; n <= last; n += 2) {
      const which = n < last ? `${n} and ${n + 1}` : `${n}`;
      out.push({ ...row, ...(row.enter ? { rooms: n < last ? [n, n + 1] : [n] } : {}), id: `${row.id}-${which.replace(" and ", "-")}`, title: `Build ${name}${n < last ? "s" : ""} ${which}` });
    }
    return out;
  });
  return rows;
}

export const special = (name) => DATA[name];
export const everyRow = () => [...DATA.steps, ...DATA.steps.flatMap((r) => Object.values(r.variants || {})), ...Object.values(DATA.mend), ...Object.values(DATA.mend).flatMap((r) => r.deep || []), DATA.fix, DATA.two];
