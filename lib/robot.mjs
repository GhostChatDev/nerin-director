// The Director's robot, two small Godot files: nerin/robot.gd goes into a room and plays it, tests/test_every_room.gd
// goes through all of them. They need the test player of Remi Studio's starters (tests/bot.gd).
import fs from "node:fs";
import { untouched } from "./own.mjs";
import { godotDir } from "./project.mjs";
import { sha256 } from "./records.mjs";
import { plain } from "./words.mjs";
import { writeWhole } from "./state.mjs";

export const ROBOT = "nerin/robot.gd", TEST = "tests/test_every_room.gd";
const code = (name) => fs.readFileSync(new URL(`../robot/${name}`, import.meta.url), "utf8");

// Is this a step in which rooms are built or played? `enter` is on it (steps.mjs).
export const roomy = (row) => !!row.enter;

// A Godot project of one's own has no test player, so the robot has no hands there.
export function handless(ctx) {
  const dir = godotDir(ctx.game);
  return dir !== null && !fs.existsSync(ctx.path(dir ? `${dir}/tests/bot.gd` : "tests/bot.gd"));
}

// Puts both files into the game, or brings them up to date. A file somebody changed is theirs. Returns what to say.
// Never while proof waits for its mark or yes: a new file in the game would make that proof stale.
export function putRobot(ctx, state, row) {
  if (!roomy(row) || !state.plan?.rooms || state.proof.some((p) => p.step === row.id && !p.failed)) return "";
  const dir = godotDir(ctx.game);
  const at = (rel) => (dir ? `${dir}/${rel}` : rel);
  if (dir === null || !fs.existsSync(ctx.path(at("tests/bot.gd")))) return "";
  const rooms = row.rooms?.at(-1) ?? state.plan.rooms; // only those that are to be there by now
  const kept = [];
  let wrote = false;
  for (const [rel, text] of [[ROBOT, code("robot.gd")], [TEST, code("test_every_room.gd").replace("ROOMS: int = 1 ", `ROOMS: int = ${rooms} `)]]) {
    const there = ctx.readText(at(rel));
    if (there !== null && there !== text && !untouched(there, state.written[at(rel)] ?? "")) { kept.push(at(rel)); continue; }
    if (there !== text) { writeWhole(ctx.path(at(rel)), text); wrote = true; }
    state.written[at(rel)] = sha256(text);
  }
  state.robot = at(TEST);
  if (!wrote && !kept.length) return ""; // said once is enough
  return `\nThe Director's robot is in the game${wrote ? `: I wrote ${at(ROBOT)} and ${at(TEST)}, for ${rooms} room${rooms === 1 ? "" : "s"}. Commit them with your work; they make no proof old.` : `: ${at(ROBOT)} and ${at(TEST)}.`}${kept.length ? ` ${kept.join(" and ")} is not as I wrote it, so I left it as it is.` : ""}`;
}

// Does this test output say that the robot's test passed?
export function wentThrough(file) {
  try { return /^ok\s+tests[\\/]test_every_room\.gd\b/m.test(plain(fs.readFileSync(file))); } catch { return false; }
}

// One line for the live game (Remi Studio's game op=eval and op=until).
export const enter = (n) => `load("res://${ROBOT}").play(scene, ${n})`;
// Then near the first foe he stands and does nothing, so the film shows how that foe warns and strikes.
export const STAND = `load("res://${ROBOT}").stand(scene)`;
export const STRIKES = `load("res://${ROBOT}").strikes(scene)`;
export const READY = `load("res://${ROBOT}").ready(scene)`;
