// The page of a finished game: the list, what stops it, and the package. Nothing is ever sent.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import zlib from "node:zlib";
import { buildId, buildProblems, newerThanBuild } from "../lib/build.mjs";
import { AGE } from "../lib/page.mjs";
import { sizeOf } from "../lib/picture.mjs";
import { crc32, zip } from "../lib/zip.mjs";
import { verdict } from "../phone.mjs";
import make from "../tools/make_page.mjs";
import { ctxFor, IDEA, ROOT, tmpGame } from "./helpers.mjs";

// A real, small PNG head with this size; `n` makes each one another picture.
function png(wide, high, n = 0) {
  const b = Buffer.alloc(40);
  Buffer.from("89504e470d0a1a0a0000000d49484452", "hex").copy(b);
  b.writeUInt32BE(wide, 16); b.writeUInt32BE(high, 20); b.writeUInt32BE(n, 32);
  return b;
}
const HTML = '<html><head><link rel="icon" href="index.png"></head><body><script src="index.js"></script><script>const C = {"executable":"index","fileSizes":{}}</script></body></html>';

function finished(t) {
  const game = tmpGame(t), ctx = ctxFor(game);
  const put = (rel, data) => { fs.mkdirSync(path.dirname(path.join(game, rel)), { recursive: true }); fs.writeFileSync(path.join(game, rel), data); return rel; };
  put("godot/project.godot", "config_version=5\n");
  put("godot/game/hero.gd", "extends Node\n");
  const past = new Date(Date.now() - 60_000);
  for (const f of ["project.godot", "game/hero.gd"]) fs.utimesSync(path.join(game, "godot", f), past, past);
  for (const [n, d] of Object.entries({ "index.html": HTML, "index.js": "1", "index.wasm": "w", "index.pck": "p".repeat(5000), "index.png": "i", ".gdignore": "" })) put(`godot/build/${n}`, d);
  put("shots/cover.png", png(1260, 1000));
  for (const n of [1, 2, 3]) put(`shots/play${n}.png`, png(960, 540, n));
  ctx.change((s) => { s.idea = IDEA; });
  assert.match(make.run({}, ctx), /I wrote director\/page\.json/);
  const phone = (more = {}) => put("director/phone/phone.json", JSON.stringify({ build: buildId(path.join(game, "godot/build")), ok: true, says: "Started. Not a real phone.", ...more }));
  phone();
  const page = JSON.parse(fs.readFileSync(path.join(game, "director/page.json"), "utf8"));
  assert.equal(page.title, IDEA.title);
  assert.equal(page.build, "godot/build");
  Object.assign(page, {
    line: "Pull the lamps of a dark hill town back to life with one long hook.",
    about: ["You are the keeper of the lamps, and tonight the wind took all of them.", "Five rooms, one large foe under the bell, about ten minutes.", "Every lamp you light stays lit."],
    controls: { keys: "arrows walk, Z jump, X hook", touch: "round buttons under the thumbs" },
    cover: "shots/cover.png", pictures: [1, 2, 3].map((n) => `shots/play${n}.png`), credits: ["Made by the lamp people"],
    age: { ...Object.fromEntries(AGE.map((a) => [a, false])), fighting: "cartoon, with crows" }, ai: { used: true, for: "code and pictures" },
    licences: [{ what: "Godot Engine", by: "Godot Engine contributors", licence: "MIT", link: "https://godotengine.org/license" }],
  });
  const save = (more = {}) => { Object.assign(page, more); put("director/page.json", JSON.stringify(page)); };
  save();
  const run = () => { const got = make.run({}, ctx); return typeof got === "string" ? got : got.text; };
  return { game, ctx, put, page, save, run, phone };
}

// Reads a zip by its list at the end, as every unpacker does.
function unzip(b) {
  const end = b.length - 22, out = {};
  assert.equal(b.toString("latin1", end, end + 4), "PK\x05\x06");
  for (let n = b.readUInt16LE(end + 10), at = b.readUInt32LE(end + 16); n; n--) {
    assert.equal(b.toString("latin1", at, at + 4), "PK\x01\x02");
    const name = b.toString("utf8", at + 46, at + 46 + b.readUInt16LE(at + 28)), head = b.readUInt32LE(at + 42);
    const from = head + 30 + b.readUInt16LE(head + 26), body = b.subarray(from, from + b.readUInt32LE(at + 20));
    const data = b.readUInt16LE(at + 10) === 8 ? zlib.inflateRawSync(body) : body;
    assert.equal(crc32(data), b.readUInt32LE(at + 16), name);
    out[name] = data;
    at += 46 + b.readUInt16LE(at + 28);
  }
  return out;
}

test("a good list gives a finished package: the game with its credits, pictures, words and the last buttons for the person", (t) => {
  const { game, run } = finished(t);
  const said = run();
  assert.match(said, /^READY/);
  assert.match(said, /Nothing was sent anywhere/);
  const at = (n) => path.join(game, "director/page", n);
  const files = unzip(fs.readFileSync(at("game.zip")));
  assert.deepEqual(Object.keys(files).sort(), ["CREDITS.txt", "index.html", "index.js", "index.pck", "index.png", "index.wasm"]);
  assert.equal(files["index.pck"].toString(), "p".repeat(5000));
  assert.match(files["CREDITS.txt"].toString(), /Copyright \(c\) 2014-present Godot Engine contributors/);
  assert.match(fs.readFileSync(at("PAGE.md"), "utf8"), /fighting: cartoon, with crows\n- blood: no/);
  assert.match(fs.readFileSync(at("LAST-STEPS.md"), "utf8"), /Only you can/);
  assert.match(fs.readFileSync(at("CHECK.txt"), "utf8"), /^RESULT: PASS\n/);
  for (const n of ["cover.png", "picture-1.png", "picture-3.png", ".gdignore"]) assert.ok(fs.existsSync(at(n)), n);
});

test("the package can be made again, and leaves what the person laid there", (t) => {
  const { game, run, put, save } = finished(t);
  run();
  put("director/page/my notes.md", "mine");
  save({ pictures: ["shots/play3.png", "shots/play1.png", "shots/play2.png"] });
  assert.match(run(), /^READY/);
  assert.equal(fs.readFileSync(path.join(game, "director/page/my notes.md"), "utf8"), "mine");
  assert.ok(fs.readFileSync(path.join(game, "director/page/picture-1.png")).equals(png(960, 540, 3)));
});

test("each thing that is missing stops the package and is said in plain words", (t) => {
  for (const [change, want] of [
    [{ line: "" }, /MISSING one line/], [{ about: "short" }, /MISSING about/], [{ controls: { keys: "" } }, /MISSING controls/],
    [{ cover: "shots/play1.png" }, /MISSING cover: 960 x 540/], [{ cover: "shots/none.png" }, /There is no file shots\/none\.png/],
    [{ pictures: ["shots/play1.png"] }, /MISSING pictures: 1 pictures/], [{ pictures: ["shots/play1.png", "shots/play1.png", "shots/play2.png"] }, /same picture/],
    [{ age: { fighting: true } }, /MISSING age: The person answers.*blood/], [{ ai: { used: null } }, /MISSING made with AI/], [{ ai: { used: true, for: "" } }, /MISSING made with AI/],
    [{ licences: [] }, /MISSING licences/], [{ licences: [{ what: "a font", by: "", licence: "" }] }, /Who made it.*a font/], [{ licences: [{ what: "a font", by: "Ann", licence: "OFL" }] }, /MISSING Godot/],
    [{ credits: [] }, /MISSING credits/], [{ credits: ["Ann, ann@example.org"] }, /email address/], [{ build: "godot/none" }, /There is no folder/], [{ build: "../out" }, /MISSING build/],
  ]) {
    const { game, run, save } = finished(t);
    run();
    save(change);
    const said = run();
    assert.match(said, /^NOT READY/, JSON.stringify(change));
    assert.match(said, want);
    assert.ok(!fs.existsSync(path.join(game, "director/page/CHECK.txt")), "an old all right does not stay");
  }
});

test("what code cannot decide is for a person to look at, and does not stop the package", (t) => {
  const { run, save, put } = finished(t);
  put("godot/kit/LICENSE", "MIT");
  save({ line: "The best game about lamps that you will ever play in your life.", controls: { keys: "arrows, Z and X", touch: "" } });
  const said = run();
  assert.match(said, /^READY/);
  assert.match(said, /LOOK {4}honest: "best"/);
  assert.match(said, /LOOK {4}touch/);
  assert.match(said, /LOOK {4}licence files: .*godot\/kit\/LICENSE/);
  assert.match(said, /every line that says LOOK/);
});

test("an answer that nobody gave is named, and a no stays a no", (t) => {
  const { run, save, page } = finished(t);
  save({ age: { ...page.age, blood: "SIMULATED answer: no", fighting: "SIMULATED answer: yes, with crows" } });
  const said = run();
  assert.match(said, /LOOK {4}SIMULATED: Some answers were not given by the person/);
  assert.match(said, /OK {6}age: In it: fighting\. This is no rating/);
});

test("a build that is older than the game, or that nobody started, does not go up", (t) => {
  const one = finished(t);
  const later = new Date(Date.now() + 60_000);
  fs.utimesSync(path.join(one.game, "godot/game/hero.gd"), later, later);
  assert.match(one.run(), /MISSING newest build: game\/hero\.gd was changed after the build/);
  const two = finished(t);
  fs.rmSync(path.join(two.game, "director/phone/phone.json"));
  assert.match(two.run(), /MISSING phone check: Nobody started this build/);
  const three = finished(t);
  three.put("godot/build/index.pck", "another");
  assert.match(three.run(), /MISSING phone check: It was of another build/);
  const four = finished(t);
  four.phone({ ok: false, says: "wide: 1 error(s)" });
  assert.match(four.run(), /MISSING phone check: wide: 1 error/);
});

test("newer files that are no part of the game do not count", (t) => {
  const { game, put } = finished(t), godot = path.join(game, "godot");
  for (const f of ["shots/a.png", "tests/test_a.gd", ".godot/cache.res", "art/hero.png.import", "tools/make.gd"]) put(`godot/${f}`, "x");
  for (const f of ["shots/a.png", "tests/test_a.gd", "tools/make.gd"]) fs.utimesSync(path.join(godot, f), new Date(Date.now() + 9e4), new Date(Date.now() + 9e4));
  assert.equal(newerThanBuild(godot, path.join(godot, "build")), null);
});

test("a build is looked through: the start page, what it asks for, big and small letters, paths from the top", (t) => {
  const { game, put } = finished(t), dir = path.join(game, "godot/build");
  assert.deepEqual(buildProblems(dir), []);
  put("godot/build/index.html", HTML.replace("index.png", "Index.png").replace('src="index.js"', 'src="/index.js"'));
  assert.match(buildProblems(dir).join("\n"), /Index\.png.*big and small letters differ/);
  assert.match(buildProblems(dir).join("\n"), /asks for \/index\.js/);
  put("godot/build/index.html", HTML.replace("index.js", "https://example.org/x.js"));
  assert.deepEqual(buildProblems(dir), []);
  fs.rmSync(path.join(dir, "index.pck"));
  assert.match(buildProblems(dir).join(), /asks for index\.pck, and it is not in the build/);
  fs.rmSync(path.join(dir, "index.html"));
  assert.match(buildProblems(dir).join(), /not at the top/);
});

test("the zip is one that others can read", (t) => {
  const dir = tmpGame(t), data = Buffer.from("héllo ".repeat(500)), raw = Buffer.from([1, 2, 3]);
  const b = zip([{ name: "a/é.txt", data }, { name: "b.bin", data: raw }, { name: "empty", data: Buffer.alloc(0) }]);
  assert.deepEqual(Object.fromEntries(Object.entries(unzip(b)).map(([k, v]) => [k, v.length])), { "a/é.txt": data.length, "b.bin": 3, empty: 0 });
  fs.writeFileSync(path.join(dir, "x.zip"), b);
  try { execFileSync("unzip", ["-v"], { stdio: "ignore" }); } catch { return t.diagnostic("no unzip on this computer"); }
  assert.match(execFileSync("unzip", ["-t", path.join(dir, "x.zip")], { encoding: "utf8" }), /No errors detected/);
});

test("the size of a picture comes from its bytes, not from its name", (t) => {
  const file = path.join(tmpGame(t), "a.png");
  fs.writeFileSync(file, png(630, 500));
  assert.deepEqual(sizeOf(file), { wide: 630, high: 500 });
  fs.writeFileSync(file, Buffer.from("ffd8ffe000040000ffc0001108012c0190", "hex"));
  assert.deepEqual(sizeOf(file), { wide: 400, high: 300 });
  fs.writeFileSync(file, "text");
  assert.equal(sizeOf(file), null);
});

test("the phone check says no to an error, an empty picture and a tap that does nothing, and never calls itself a phone", () => {
  const good = { view: "wide", seconds: 2, colours: 40, changed: true, errors: [] };
  assert.equal(verdict([good]).ok, true);
  assert.match(verdict([good]).says, /Not a real phone/);
  for (const [bad, want] of [[{ errors: ["Crypto is not available"] }, /Crypto/], [{ colours: 1 }, /empty/], [{ changed: false }, /tap changed nothing/]]) {
    const said = verdict([good, { ...good, view: "tall", ...bad }]);
    assert.equal(said.ok, false);
    assert.match(said.says, want);
  }
});

test("nothing in the page tool can send, and the server never loads the phone check or the trailer", () => {
  for (const f of ["tools/make_page.mjs", "lib/page.mjs", "lib/build.mjs", "lib/zip.mjs", "lib/picture.mjs"]) {
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), "utf8"), /node:(https?|net|tls|dgram|child_process)|\bfetch\(|WebSocket/, f);
  }
  for (const f of ["server.mjs", "studio.mjs", ...fs.readdirSync(path.join(ROOT, "lib")).map((n) => `lib/${n}`), ...fs.readdirSync(path.join(ROOT, "tools")).map((n) => `tools/${n}`)]) {
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), "utf8"), /from "[./]*(phone|trailer)\.mjs"/, f);
  }
});
