// The folder of a web build: its files, one number for all of them, and what would stop it on a game page.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// itch.io, HTML5 uploads, as the itch-publish skill found them on 2026-11-30. Look at the site's own page on the day.
export const LIMITS = { files: 1000, all: 500 * 1024 * 1024, one: 200 * 1024 * 1024, name: 240 };
const JUNK = /(^|\/)(\.|__MACOSX\/|Thumbs\.db$|desktop\.ini$)/i;
const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;

// Every file a player's browser may ask for, with / between folders. Hidden files stay out; a link is no file.
export function buildFiles(dir) {
  const out = [];
  const walk = (at) => {
    for (const e of fs.readdirSync(path.join(dir, at), { withFileTypes: true })) {
      const rel = at ? `${at}/${e.name}` : e.name;
      if (JUNK.test(rel)) continue;
      if (e.isDirectory()) walk(rel);
      else if (e.isFile()) out.push(rel);
    }
  };
  walk("");
  return out.sort();
}

// The same number: the same build. The phone check writes it down, so a check of yesterday's build does not count today.
export function buildId(dir) {
  const all = createHash("sha256");
  for (const rel of buildFiles(dir)) all.update(`${rel}\0`).update(createHash("sha256").update(fs.readFileSync(path.join(dir, rel))).digest());
  return all.digest("hex").slice(0, 16);
}

// What index.html names beside itself. A web build of Godot names its other files only by the word "executable".
function named(page) {
  const html = page.replace(/<!--[^]*?-->/g, "");
  const out = [...html.matchAll(/<(?:script|link|img|source|audio|video)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"'#?]+)/gi)].map((m) => m[1]);
  const godot = html.match(/"executable"\s*:\s*"([\w./-]+)"/);
  const pack = html.match(/"mainPack"\s*:\s*"([\w./-]+)"/);
  if (godot) out.push(`${godot[1]}.js`, `${godot[1]}.wasm`, pack?.[1] ?? `${godot[1]}.pck`);
  return [...new Set(out)].filter((n) => !/^([a-z][\w+.-]*:|\/\/)/i.test(n));
}
export const isGodot = (dir) => buildFiles(dir).some((f) => f.endsWith(".pck"));

// Plain sentences of what is wrong; an empty list is a build that can go up.
export function buildProblems(dir) {
  const files = buildFiles(dir), bad = [];
  if (!files.includes("index.html")) return ["index.html is not at the top of the build folder. A game page starts there and nowhere else."];
  const sizes = files.map((f) => fs.statSync(path.join(dir, f)).size);
  const all = sizes.reduce((a, b) => a + b, 0);
  if (files.length > LIMITS.files) bad.push(`${files.length} files, and itch.io takes ${LIMITS.files}.`);
  if (all > LIMITS.all) bad.push(`${mb(all)} in all, and itch.io takes ${mb(LIMITS.all)}.`);
  files.forEach((f, i) => {
    if (sizes[i] > LIMITS.one) bad.push(`${f} has ${mb(sizes[i])}, and itch.io takes ${mb(LIMITS.one)} for one file.`);
    if (f.length > LIMITS.name) bad.push(`This name is too long: ${f.slice(0, 60)}...`);
  });
  for (const name of named(fs.readFileSync(path.join(dir, "index.html"), "utf8"))) {
    let rel = name;
    try { rel = decodeURI(name); } catch { /* a % that stands for itself */ }
    rel = path.posix.normalize(rel);
    if (rel.startsWith("/") || rel.startsWith("..")) bad.push(`index.html asks for ${name}. The page lies in a folder of its own there: write it without the first / or ..`);
    else if (!files.includes(rel)) bad.push(`index.html asks for ${name}, and it is not in the build${files.some((f) => f.toLowerCase() === rel.toLowerCase()) ? " (big and small letters differ)" : ""}.`);
  }
  return bad;
}
export const buildSize = (dir) => buildFiles(dir).reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0);

// The newest file of the game itself that is younger than the build, or null. What was changed later is not in it.
const PART = /\.(gd|tscn|scn|tres|res|gdshader|gdshaderinc|png|jpe?g|webp|svg|wav|ogg|mp3|ttf|otf|glb|gltf|json|txt|godot)$/i;
const ASIDE = /^(build|shots|look_film|tests?|tools|nerin\/robot\.gd|addons\/.*\/tests?)$/i;
export function newerThanBuild(project, dir) {
  const own = buildFiles(dir).filter((f) => /\.(pck|wasm|js|html)$/i.test(f)).map((f) => fs.statSync(path.join(dir, f)).mtimeMs);
  return changedAfter(project, Math.max(...own, 0), dir);
}

// The newest file of the game that was changed after `made`, or null. Tests, tools, pictures of it and the folder `dir` are not the game.
export function changedAfter(project, made, dir = null) {
  let late = null, when = made + 2000;
  const walk = (at) => {
    const here = path.join(project, at);
    if (dir && path.resolve(here) === path.resolve(dir)) return;
    const list = fs.readdirSync(here, { withFileTypes: true });
    if (at && list.some((e) => e.name === ".gdignore")) return;
    for (const e of list) {
      const rel = at ? `${at}/${e.name}` : e.name;
      if (e.name.startsWith(".") || e.name === "trailer-sheet.jpg" || ASIDE.test(rel) || e.name === "director") continue;
      if (e.isDirectory()) walk(rel);
      else if (e.isFile() && PART.test(e.name)) {
        const t = fs.statSync(path.join(here, e.name)).mtimeMs;
        if (t > when) { when = t; late = rel; }
      }
    }
  };
  walk("");
  return late;
}
