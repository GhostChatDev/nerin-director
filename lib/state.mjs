// director/state.json: one file, with a version, written whole. A damaged one is kept beside and said.
import fs from "node:fs";
import path from "node:path";
import { inside } from "./paths.mjs";

export const VERSION = 1;
const FILE = "director/state.json";
const LISTS = ["done", "proof", "marks", "says", "numbers", "lessons"];

export const fresh = () => ({ version: VERSION, idea: {}, written: {}, plan: null, step: null, opened: {}, ...Object.fromEntries(LISTS.map((k) => [k, []])) });

const obj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const words = (e, ...keys) => keys.every((k) => typeof e[k] === "string");
const files = (e) => Array.isArray(e.files) && e.files.every((f) => obj(f) && typeof f.sha256 === "string");
// What one entry of each list needs, so that a tool never stumbles over it.
const SHAPE = {
  done: (e) => words(e, "id"), proof: (e) => words(e, "step", "at") && files(e), marks: (e) => words(e, "step") && obj(e.marks),
  says: (e) => words(e, "words", "kind", "at"), numbers: files, lessons: () => true,
};

export function load(root, notices) {
  const file = inside(root, FILE);
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch (err) {
    if (err.code === "ENOENT") return fresh();
    throw err;
  }
  let got = null;
  try { got = JSON.parse(text); } catch { /* damaged */ }
  if (got?.version > VERSION) throw new Error(`${FILE} was written by a newer Nerin Director. Update the Director; I changed nothing.`);
  const whole = got?.version === VERSION && LISTS.every((k) => Array.isArray(got[k]) && got[k].every((e) => obj(e) && SHAPE[k](e))) && obj(got.idea) && obj(got.opened) && obj(got.written);
  if (whole) return got;
  const beside = `director/state.damaged-${Date.now()}.json`;
  fs.renameSync(file, inside(root, beside));
  notices.push(`NOTE: ${FILE} was damaged. I kept it as ${beside} and started a new one. Tell the person.`);
  return fresh();
}

export function save(root, state) {
  const file = inside(root, FILE), text = JSON.stringify(state, null, 2) + "\n";
  // Nothing new: the file stays, and git sees no change.
  try { if (fs.readFileSync(file, "utf8") === text) return; } catch { /* not there yet */ }
  writeWhole(file, text);
}

export function writeWhole(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.rmSync(temp, { force: true });
  fs.writeFileSync(temp, text, { flag: "wx" });
  fs.renameSync(temp, file);
}
