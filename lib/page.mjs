// The list a game page is checked against: words, controls, pictures, age, licences and credits, AI, the build, the phone check.
// Every line is { ok, name, say }. ok: true, false (it stops the package) or "look" (a person looks and decides).
import fs from "node:fs";
import path from "node:path";
import { buildId, buildProblems, buildSize, isGodot, newerThanBuild } from "./build.mjs";
import { line } from "./plan.mjs";
import { sizeOf } from "./picture.mjs";
import { sha256 } from "./records.mjs";
import { HYPE } from "./words.mjs";

export const AGE = ["fighting", "blood", "frightening", "bad words", "nudity or sex", "drugs, alcohol or smoking", "gambling", "buying inside the game", "adverts", "chat with strangers", "collects data"];
export const COVER = { wide: 630, high: 500 };
const PICTURES = [3, 8];

export const starter = (idea, build) => ({
  title: idea?.title || "", line: "", about: "", controls: { keys: "", touch: "" }, build, cover: "", pictures: [], film: "",
  age: Object.fromEntries(AGE.map((a) => [a, null])), ai: { used: null, for: "" }, credits: [],
  licences: [{ what: "", by: "", licence: "", link: "" }],
});

const EMPTY = /\b(TODO|TBD|XXX)\b|\b[Ll]orem ipsum\b|^[^\p{L}\p{N}]*$/u;
const HOLDER = "This is only a placeholder: ";
const MAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
const text = (v) => (typeof v === "string" ? v.trim() : "");
const lines = (v) => (Array.isArray(v) ? v : [v]).map(text).filter(Boolean).join("\n");

function words(page) {
  const out = [];
  const say = (ok, name, words_) => out.push({ ok, name, say: words_ });
  const title = text(page.title), short = text(page.line), about = lines(page.about);
  say(title.length > 0 && title.length <= 60 && !EMPTY.test(title), "title", title ? `${EMPTY.test(title) ? HOLDER : title.length > 60 ? "Over 60 letters: " : ""}"${line(title, 70)}"` : "The game needs its name (title).");
  say(short.length >= 20 && short.length <= 140 && !EMPTY.test(short), "one line", short.length >= 20 && short.length <= 140 ? `${EMPTY.test(short) ? HOLDER : ""}"${short}"` : "One sentence of 20 to 140 letters: what you do, and what only this game has (line).");
  say(about.length >= 120 && !EMPTY.test(about), "about", about.length >= 120 ? `${EMPTY.test(about) ? HOLDER : ""}${about.length} letters.` : "Some short lines, 120 letters or more: what you do, what is in it, how long it is (about).");
  const all = [title, short, about, lines(page.credits)].join("\n");
  if (MAIL.test(all)) say(false, "private", "An email address is in the words, and a page is for everybody. Take it out.");
  const hype = [title, short, about].join("\n").match(HYPE);
  if (hype) say("look", "honest", `"${hype[0]}" is a claim nobody can check. Say what one does instead.`);
  const keys = lines(page.controls?.keys), touch = lines(page.controls?.touch);
  const known = keys.length >= 5;
  say(known || (touch ? "look" : false), "controls", known ? line(keys, 120) : touch ? "Nothing says which key does what (controls.keys). Right for a game only for thumbs: then say that in the text." : "Write which key does what (controls.keys).");
  if (!touch) say("look", "touch", "Nothing says how it is played on a phone (controls.touch). If it cannot be, say that in the text.");
  return out;
}

function picture(ctx, rel, name, fits) {
  const file = text(rel);
  if (!file) return { ok: false, name, say: `No file named (${name}).` };
  let size = null;
  try { size = sizeOf(ctx.path(file)); } catch (err) { return { ok: false, name, say: err.code === "ENOENT" ? `There is no file ${file}.` : err.message }; }
  if (!size) return { ok: false, name, say: `${file} is no PNG or JPG.` };
  return { ...fits(size), name, file };
}

function pictures(ctx, page) {
  const cover = picture(ctx, page.cover, "cover", ({ wide, high }) => {
    const near = Math.abs(wide / high - COVER.wide / COVER.high) < 0.02;
    return { ok: near && wide >= COVER.wide, say: near && wide >= COVER.wide ? `${wide} x ${high}.` : `${wide} x ${high}, and the list picture of a page is ${COVER.wide} x ${COVER.high} or larger in that shape.` };
  });
  const list = Array.isArray(page.pictures) ? page.pictures : [];
  const out = [cover];
  const each = list.map((rel, i) => picture(ctx, rel, `picture ${i + 1}`, ({ wide, high }) => ({ ok: Math.max(wide, high) >= 640, say: Math.max(wide, high) >= 640 ? `${wide} x ${high}.` : `${wide} x ${high} is small. 640 or more on the long side.` })));
  if (list.length < PICTURES[0] || list.length > PICTURES[1]) out.push({ ok: false, name: "pictures", say: `${list.length} pictures of the running game. It takes ${PICTURES[0]} to ${PICTURES[1]}, each shows something new.` });
  const same = new Set(each.filter((p) => p.file).map((p) => sha256(fs.readFileSync(ctx.path(p.file)))));
  if (same.size < each.filter((p) => p.file).length) out.push({ ok: false, name: "pictures", say: "Two of them are the same picture." });
  return [...out, ...each];
}

const TRIED = /\bSIMULATED\b/; // an AI that only tries the steps says so; it never answers for the person
const yes = (v) => v === true || (typeof v === "string" && v.trim() !== "" && !/^(SIMULATED[^:]*:\s*)?(no|none|nothing|never|nope|nein|n\/a|-+)(?!\p{L})/iu.test(v.trim()));
const answered = (v) => typeof v === "boolean" || text(v) !== "";
function honest(page, godot, found) {
  const out = [];
  const open = AGE.filter((a) => !answered(page.age?.[a]));
  out.push({ ok: !open.length, name: "age", say: open.length ? `The person answers yes, no, or in a few words: ${open.join("; ")}.` : `In it: ${AGE.filter((a) => yes(page.age[a])).join(", ") || "nothing of the list"}. This is no rating: each site asks its own questions, and these are the answers.` });
  const ai = page.ai ?? {}, told = typeof ai.used === "boolean" && (!ai.used || text(ai.for).length > 3);
  out.push({ ok: told, name: "made with AI", say: told ? (ai.used ? `Yes: ${line(ai.for, 120)}` : "No.") : "Say yes or no, and for what (ai.used, ai.for). itch.io asks it." });
  if (TRIED.test(JSON.stringify([page.age, page.ai, page.credits, page.about]))) out.push({ ok: "look", name: "SIMULATED", say: "Some answers were not given by the person. They have to give their own before this goes on a page." });
  const list = (Array.isArray(page.licences) ? page.licences : []).filter((l) => text(l?.what));
  const half = list.filter((l) => !text(l.by) || !text(l.licence));
  out.push({ ok: list.length > 0 && !half.length, name: "licences", say: half.length ? `Who made it and which licence: ${half.map((l) => line(l.what, 40)).join(", ")}.` : list.length ? `${list.length} listed.` : "List what others made: engine, code, letters, sounds, pictures (licences)." });
  if (godot && !list.some((l) => /godot/i.test(l.what))) out.push({ ok: false, name: "Godot", say: "The game is made with Godot, and its licence (MIT) wants to be named. Add it to licences." });
  const known = list.map((l) => text(l.file));
  const lost = found.filter((f) => !known.includes(f));
  if (lost.length) out.push({ ok: "look", name: "licence files", say: `In the game lie licence files that the list does not name (file): ${lost.slice(0, 6).join(", ")}${lost.length > 6 ? ` and ${lost.length - 6} more` : ""}. Read them.` });
  out.push({ ok: lines(page.credits).length > 0, name: "credits", say: lines(page.credits) ? line(lines(page.credits), 120) : "Who made what, by the names they want to be public (credits)." });
  return out;
}

function build(ctx, page, project) {
  const rel = text(page.build);
  let dir = null;
  try { dir = ctx.path(rel); } catch (err) { return { lines: [{ ok: false, name: "build", say: rel ? err.message : "Which folder is the web build (build)?" }] }; }
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return { lines: [{ ok: false, name: "build", say: `There is no folder ${rel}. Make the web build first.` }] };
  const bad = buildProblems(dir);
  if (bad.length) return { dir, lines: bad.map((say) => ({ ok: false, name: "build", say })) };
  const size = buildSize(dir), out = [{ ok: true, name: "build", say: `${rel}, ${(size / 1024 / 1024).toFixed(1)} MB.` }];
  if (size > 60 * 1024 * 1024) out.push({ ok: "look", name: "size", say: "Over 60 MB: on a phone in the street that is a long wait." });
  const late = project ? newerThanBuild(project, dir) : null;
  if (late) out.push({ ok: false, name: "newest build", say: `${late} was changed after the build. Export again, then do the phone check again.` });
  let seen = null;
  try { seen = JSON.parse(ctx.readText("director/phone/phone.json") ?? "null"); } catch { /* broken: as if it were not there */ }
  if (!seen) out.push({ ok: false, name: "phone check", say: "Nobody started this build. Run phone.mjs: it opens the build in a window as big as a phone and taps it." });
  else if (seen.build !== buildId(dir)) out.push({ ok: false, name: "phone check", say: "It was of another build. Run phone.mjs again." });
  else out.push({ ok: seen.ok === true, name: "phone check", say: line(seen.says, 300) || "It says nothing." });
  return { dir, lines: out };
}

const PART = /\.(gd|uid|import|tscn|scn|tres|res|gdshader|png|jpe?g|webp|svg|wav|ogg|mp3|js|mjs|py|json)$/i; // a script called notice.gd is no licence
// Licence files that came with what others made. Records, builds and the engine's own store are not looked into.
export function licenceFiles(game) {
  const out = [];
  const walk = (at, deep) => {
    for (const e of fs.readdirSync(path.join(game, at), { withFileTypes: true })) {
      const rel = at ? `${at}/${e.name}` : e.name;
      if (e.name.startsWith(".") || /^(director|build|shots|node_modules)$/i.test(e.name)) continue;
      if (e.isDirectory() && deep < 6) walk(rel, deep + 1);
      else if (e.isFile() && /^(licen[cs]e|notice|copying|ofl|unlicense)(?![a-z])/i.test(e.name) && !PART.test(e.name)) out.push(rel);
    }
  };
  walk("", 0);
  return out.sort();
}

export function checkPage(ctx, page, project) {
  const made = build(ctx, page, project);
  const godot = Boolean(project) || Boolean(made.dir && isGodot(made.dir));
  return { dir: made.dir, godot, lines: [...words(page), ...pictures(ctx, page), ...honest(page, godot, licenceFiles(ctx.game)), ...made.lines] };
}
