// director/state.json: one file, with a version, written whole. A damaged one is kept beside and said.
import fs from "node:fs";
import path from "node:path";
import { inside } from "./paths.mjs";

export const VERSION = 1;
const FILE = "director/state.json";
const LISTS = ["done", "proof", "marks", "says", "numbers", "lessons"];

export const fresh = () => ({ version: VERSION, idea: {}, written: {}, plan: null, step: null, opened: {}, ...Object.fromEntries(LISTS.map((k) => [k, []])) });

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
  const whole = got?.version === VERSION && LISTS.every((k) => Array.isArray(got[k])) && got.idea && got.opened && got.written;
  if (whole) return got;
  const beside = `director/state.damaged-${Date.now()}.json`;
  fs.renameSync(file, inside(root, beside));
  notices.push(`NOTE: ${FILE} was damaged. I kept it as ${beside} and started a new one. Tell the person.`);
  return fresh();
}

export function save(root, state) {
  writeWhole(inside(root, FILE), JSON.stringify(state, null, 2) + "\n");
}

export function writeWhole(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.rmSync(temp, { force: true });
  fs.writeFileSync(temp, text, { flag: "wx" });
  fs.renameSync(temp, file);
}
