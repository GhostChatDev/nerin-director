#!/usr/bin/env node
// Connects the four studios to your AI app. It shows the change first; only --write saves it.
//   node connect.mjs claude-code --game FOLDER [--write]
//   node connect.mjs off claude-code --game FOLDER [--write]        takes them out again
//   node connect.mjs update [--into FOLDER]                        brings the fetched studios up to date
// Apps: claude-code, claude-desktop, cursor, vscode, ghost-code (you can name several).
// ghost-code has no settings file: it gets director/STUDIOS.md, the commands of the four studios.
// The studios come from GitHub with your own sign-in (gh or git) into ~/.nerin-director/studios (--into FOLDER),
// or from folders you have already: --from FOLDER (holds them), or --from skills=A --from comet=B --from remi=C.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { APPS, change, entriesFor, OWNER, readSettings, settingsPath, Stop, STUDIOS, writeSettings } from "./lib/connect_apps.mjs";
import { fetchStudio, programs } from "./lib/connect_get.mjs";
import { gameRoot, inside } from "./lib/paths.mjs";
import { update } from "./lib/update.mjs";
import { writePage, writtenRoots } from "./lib/studios.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const say = (text = "") => console.log(text);

function read(argv) {
  const got = { apps: [], from: {}, base: null, game: null, into: path.join(os.homedir(), ".nerin-director", "studios"), write: false, off: false, update: false };
  const words = [...argv];
  const value = (flag) => {
    const v = words.shift();
    if (!v || v.startsWith("--")) throw new Stop(`${flag} needs a folder after it`);
    return v;
  };
  while (words.length) {
    const word = words.shift();
    if (word === "--write") got.write = true;
    else if (word === "--game") got.game = value(word);
    else if (word === "--into") got.into = path.resolve(value(word));
    else if (word === "--from") {
      const v = value(word), pair = v.match(/^(skills|comet|remi|director)=(.+)$/);
      if (pair) got.from[pair[1]] = path.resolve(pair[2]);
      else got.base = path.resolve(v);
    } else if (word === "off" && !got.apps.length) got.off = true;
    else if (word === "update") got.update = true;
    else if (Object.hasOwn(APPS, word)) got.apps.push(word);
    else throw new Stop(`I do not know "${word}". The apps are: ${Object.keys(APPS).join(", ")}`);
  }
  if (got.update && (got.apps.length || got.off || got.game || got.base || Object.keys(got.from).length)) throw new Stop("update goes by itself: node connect.mjs update (with --into FOLDER if you fetched there)");
  if (!got.update && !got.apps.length) throw new Stop(`say which app: ${Object.keys(APPS).join(", ")}. For example: node connect.mjs claude-code --game /full/path/my-game`);
  return got;
}

// Where each studio is, or will be. `fetch` are those that have to come from GitHub.
function places({ from, base, into, game }) {
  const known = game ? writtenRoots(path.resolve(game)) : {};
  const roots = {}, fetch = [], lost = [];
  for (const [id, s] of Object.entries(STUDIOS)) {
    const has = (dir) => fs.existsSync(path.join(dir, s.server));
    const near = base && path.join(base, s.repo);
    const old = s.was && path.join(into, s.was); // the copy that connect itself fetched from the old place
    if (from[id]) roots[id] = from[id];
    else if (near && has(near)) roots[id] = near;
    else if (id === "director") roots[id] = HERE;
    else if (base) roots[id] = near;
    else if (!has(path.join(into, s.repo)) && typeof known[id] === "string" && known[id] !== old && has(known[id])) roots[id] = known[id];
    else {
      // One that its own installer put in the home folder is used, not fetched a second time.
      const own = s.own && path.join(os.homedir(), s.own);
      roots[id] = path.join(into, s.repo);
      if (!has(roots[id]) && own && has(own) && fs.existsSync(path.join(own, s.mark))) roots[id] = own;
      if (!has(roots[id])) fetch.push(id);
      continue;
    }
    if (!has(roots[id])) lost.push(`${s.title} is not in ${roots[id]} (I looked for ${s.server}).`);
  }
  return { roots, fetch, lost };
}

function connect(want) {
  if (Number(process.versions.node.split(".")[0]) < 22) throw new Stop(`this Node is ${process.versions.node}. The studios need Node 22 or newer, from nodejs.org`);
  const needsGame = !want.off || want.apps.some((a) => APPS[a].file || APPS[a].page);
  if (needsGame && !want.game) throw new Stop("say your game folder with --game /full/path/my-game");
  const game = want.game ? gameRoot(path.resolve(want.game)) : null;

  let entries = () => null, found = {}, studios = null;
  if (!want.off) {
    const { roots, fetch, lost } = places(want);
    if (lost.length) throw new Stop(`${lost.join(" ")} Nothing was changed`);
    inside(game, "comet"); // Comet Kit writes there: it must not be a link out of the game
    if (fetch.length) {
      say(`${want.write ? "Getting" : "With --write I get"} these from GitHub with your own sign-in (gh or git):`);
      for (const id of fetch) say(`  ${OWNER}/${STUDIOS[id].repo}  into  ${roots[id]}`);
    }
    if (want.write) {
      const failed = fetch.filter((id) => !fetchStudio(STUDIOS[id], roots[id]));
      if (failed.length) {
        for (const id of failed) say(`I could not get ${STUDIOS[id].title}.${fs.existsSync(roots[id]) ? ` ${roots[id]} is there but is not the studio: move it away.` : ""}`);
        throw new Stop("sign in to GitHub on this computer (gh auth login) with an account that may see these repositories, then run this again. No app settings were changed");
      }
    }
    studios = roots;
    found = programs(roots.remi);
    for (const line of found.missing) say(line);
    entries = (app) => entriesFor(app, roots, { game, ...found });
  }

  let red = 0;
  for (const app of want.apps) {
    const { title, key, after, page } = APPS[app];
    try {
      if (page) {
        for (const line of writePage(game, want.off ? null : studios, want.write)) say(line);
        if (want.write && !want.off) say(`  ${after}`);
        continue;
      }
      const file = settingsPath(app, process.platform, os.homedir(), process.env, game);
      const old = readSettings(file);
      const wanted = entries(app);
      let got;
      try { got = change(old, key, wanted); } catch (err) {
        if (err instanceof Stop && wanted) say(`To do it by hand, put this under "${key}":\n${JSON.stringify(wanted, null, 2)}`);
        throw err;
      }
      say(`\n${title}: ${file}`);
      for (const name of got.alone) say(`  ${name}: left alone, there is an entry of this name that I did not make.`);
      for (const name of got.taken) say(`  ${name}: you have this one already. It will work on this game now; "off" brings yours back.`);
      if (got.alone.length && !want.off) red++;
      if (got.text === null) { say("  Nothing to change."); continue; }
      say(`  ${want.off ? "Take out" : "Put in"}: ${got.done.join(", ")}. Everything else in the file stays.`);
      if (!want.off) say(JSON.stringify({ [key]: Object.fromEntries(got.done.map((n) => [n, wanted[n]])) }, null, 2));
      if (!want.write) continue;
      const kept = writeSettings(file, old, got.text);
      say(`  Saved.${kept ? ` The file as it was is ${kept}` : ""}${want.off ? "" : `\n  ${after}`}`);
    } catch (err) {
      red++;
      say(`\n${title} was not changed: ${err.message}.`);
    }
  }
  if (!want.write) say("\nNothing was written. Run the same line again with --write to save.");
  return red ? 1 : 0;
}

try {
  const want = read(process.argv.slice(2));
  process.exitCode = want.update ? update(want.into, HERE, say) : connect(want);
} catch (err) {
  say(`Stopped: ${err.message}.`);
  process.exitCode = 1;
}
