// The trailer: cuts on the beat, what is wrong with a list, the beat of music, and a real small film where ffmpeg is.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { beatOf, timing, weak, wrong } from "../lib/cut.mjs";
import { ROOT, tmpGame } from "./helpers.mjs";

const shot = (more = {}) => ({ kind: "play", film: "a.mp4", from: 0, beats: 4, ...more });
const good = (more = {}) => ({ bpm: 120, fps: 30, size: [1280, 720], shots: [shot(), shot({ kind: "special" }), ...Array.from({ length: 6 }, () => shot())], end: { title: "Lamp Road", beats: 6 }, ...more });

test("every cut falls on a beat, and small errors never add up", () => {
  for (const [bpm, fps] of [[120, 30], [143, 30], [97.5, 24], [150, 60]]) {
    const plan = good({ bpm, fps }), { all, seconds } = timing(plan);
    let beats = 0;
    for (const s of all) {
      assert.ok(Math.abs(s.at - beats * 60 / bpm) <= 0.5 / fps + 1e-9, `${bpm} ${fps}: ${s.at}`);
      beats += s.beats;
    }
    assert.ok(Math.abs(seconds - beats * 60 / bpm) <= 0.5 / fps + 1e-9);
    assert.equal(all.reduce((n, s) => n + s.frames, 0), Math.round(seconds * fps));
  }
});

test("a list with holes is said in plain words, before anything is cut", () => {
  assert.deepEqual(wrong(good()), []);
  assert.deepEqual(wrong({ shots: [] }), ["There are no shots yet."]);
  const bad = wrong(good({ bpm: 0, fps: 99, size: [1281, 720], shots: [{ film: "", beats: 0, from: -1 }], end: { title: "x" } })).join("\n");
  for (const want of [/bpm/, /fps/, /size/, /Shot 1 names no film/, /beats says how long/, /from is the second/, /end: beats/]) assert.match(bad, want);
});

test("what a viewer would feel is named: length, no name, the special thing too late, words too fast, big claims", () => {
  assert.deepEqual(weak(good()), []);
  const says = (more) => weak(good(more)).join("\n");
  assert.match(says({ shots: [shot({ kind: "special" })] }), /s in all/);
  assert.match(says({ end: null }), /No name at the end/);
  assert.match(says({ shots: [...Array.from({ length: 5 }, () => shot()), shot({ kind: "special" })] }), /comes after 10 s/);
  assert.match(says({ shots: [...good().shots, shot({ beats: 1, words: "far too many words for this" })] }), /these words need/);
  assert.match(says({ shots: [...good().shots, shot({ words: "The best game" })] }), /claim nobody can check/);
});

test("the beat is heard from the music", () => {
  const rate = 11025;
  for (const [bpm, first] of [[120, 0.25], [150, 0.1], [92, 0.4]]) {
    const pcm = new Float64Array(rate * 20);
    for (let t = first; t < 20; t += 60 / bpm) for (let k = 0; k < rate * 0.08; k++) { const i = Math.round(t * rate) + k; if (i < pcm.length) pcm[i] += Math.sin(k * 0.05) * Math.exp(-k / 250); }
    for (let i = 0; i < pcm.length; i++) pcm[i] += 0.02 * Math.sin(i * 0.11);
    const got = beatOf(pcm, rate);
    assert.ok(Math.abs(got.bpm - bpm) <= 0.5, `${bpm}: ${got.bpm}`);
    const step = 60 / bpm, off = Math.abs(((got.first - first) % step + step * 1.5) % step - step / 2);
    assert.ok(off < 0.03, `${bpm}: first ${got.first}, wanted ${first}`);
  }
});

test("a real small trailer: its length, its cuts where the beat is, and no private file touched", (t) => {
  const ff = (...a) => spawnSync("ffmpeg", ["-loglevel", "error", "-y", ...a], { encoding: "utf8" });
  if (ff("-version").error) return t.skip("no ffmpeg here");
  const game = tmpGame(t), run = (...a) => spawnSync(process.execPath, [path.join(ROOT, "trailer.mjs"), "--game", game, ...a], { encoding: "utf8" });
  assert.match(run().stdout, /I wrote director\/trailer\.json/);
  assert.match(run().stderr, /no music to hear it from/);
  for (const [name, colour] of [["red", "red"], ["blue", "blue"], ["lime", "lime"]]) ff("-f", "lavfi", "-i", `color=${colour}:s=320x180:r=30`, "-f", "lavfi", "-i", "sine=440", "-t", "4", "-pix_fmt", "yuv420p", path.join(game, `${name}.mp4`));
  ff("-f", "lavfi", "-i", "color=blue:s=320x180:r=30", "-t", "4", "-pix_fmt", "yuv420p", path.join(game, "blue.mp4")); // one without sound
  const plan = { size: [320, 180], fps: 30, bpm: 120, music: "red.mp4", out: "store/trailer.mp4", end: { title: "it's 100%: [Lamp], Road", small: "", beats: 4 },
    shots: [{ kind: "play", film: "red.mp4", from: 0.5, beats: 2 }, { kind: "special", film: "blue.mp4", from: 0, beats: 3, words: "a 'quoted' %{pts} word" }, { kind: "foe", film: "lime.mp4", from: 1, beats: 1 }] };
  const save = (more) => fs.writeFileSync(path.join(game, "director/trailer.json"), JSON.stringify({ ...plan, ...more }));
  save();
  const made = run("--tall");
  assert.equal(made.status, 0, made.stderr);
  assert.match(made.stdout, /CUT: store\/trailer\.mp4, 5\.0 s, 4 shots/);
  assert.match(made.stdout, /Cuts at 1\.00, 2\.50, 3\.00 s/);
  assert.ok(fs.existsSync(path.join(game, "store/trailer-tall.mp4")) && fs.existsSync(path.join(game, "store/trailer-sheet.jpg")));
  const colour = (at) => spawnSync("ffmpeg", ["-loglevel", "error", "-ss", `${at}`, "-i", path.join(game, "store/trailer.mp4"), "-frames:v", "1", "-vf", "crop=40:40:0:0,scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]).stdout;
  const top = (at) => { const c = colour(at); return ["red", "green", "blue"][[...c].indexOf(Math.max(...c))]; };
  assert.deepEqual([0.95, 1.02, 2.45, 2.52, 2.95].map(top), ["red", "blue", "blue", "green", "green"]);
  // words of the game's own: a picture over the shot
  ff("-f", "lavfi", "-i", "color=white:s=320x180", "-frames:v", "1", path.join(game, "words.png"));
  save({ shots: [{ ...plan.shots[0], over: "words.png" }] });
  assert.equal(run().status, 0);
  assert.ok([...colour(0.5)].every((v) => v > 200), "the picture lies over the film");
  save({ end: { title: "Lamp Road", picture: "words.png", over: "words.png", beats: 4 } });     // a picture at the end, too, comes to an end
  assert.equal(run("--tall").status, 0);
  save({ shots: [{ ...plan.shots[0], over: "none.png" }] });
  assert.match(run().stderr, /There is no file none\.png/);
  save({ shots: [{ ...plan.shots[0], from: 3.9 }] });
  assert.match(run().stderr, /red\.mp4 has 4\.0 s, and the shot goes on to 4\.9/);
  save({ shots: [{ ...plan.shots[0], from: 3.4, slow: 2 }] });         // half as fast: half as much of the film is needed
  assert.match(run().stdout, /CUT: .*3\.0 s/);
  save({ music: "../secret.wav" });
  assert.match(run().stderr, /I do not take this path/);
  return undefined;
});
