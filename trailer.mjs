#!/usr/bin/env node
// Cuts films of your own game into a short trailer: every cut on a beat of the music, the hits louder than it, the name at the end.
// It needs ffmpeg and nothing else, sends nothing, and writes only in the game folder.
//   node trailer.mjs --game FOLDER            the first time it writes director/trailer.json, the list of shots; after that it cuts
//   node trailer.mjs --game FOLDER --tall     also a tall one (9:16) for phones; "focus" of a shot, 0 to 1, says what stays in sight
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { makeCtx } from "./lib/ctx.mjs";
import { beatOf, KINDS, timing, weak, wrong } from "./lib/cut.mjs";
import { line } from "./lib/plan.mjs";
import { sha256 } from "./lib/records.mjs";

const LIST = "director/trailer.json", MADE = "director/trailer-made.json"; // MADE: the fingerprints of the trailers it made itself
const RATE = 48000;
const has = (word) => process.argv.includes(word);
const word = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const starter = (title) => ({
  size: [1280, 720], fps: 30, pixel: true, music: "", bpm: "auto", first: 0, loud: 0.6, out: "store/trailer.mp4",
  shots: [{ kind: "play", film: "", from: 0, beats: 4, words: "", sound: 1, focus: 0.5 }],
  end: { title: title || "", small: "", picture: "", beats: 8 },
});

function run(tool, args, cwd, wants = "utf8") {
  const got = spawnSync(tool, ["-hide_banner", "-loglevel", "error", ...args], { cwd, encoding: wants, maxBuffer: 1 << 29, timeout: 600_000 });
  if (got.error?.code === "ETIMEDOUT") throw new Error(`${tool} did not come to an end in 10 minutes, so I stopped it.`);
  if (got.error) throw new Error(`${tool} is not on this computer. Get it from ffmpeg.org (it is free), then try again.`);
  if (got.status !== 0) throw new Error(`${tool} could not do it: ${line(String(got.stderr), 400)}`);
  return got.stdout;
}
const facts = (file) => {
  const got = JSON.parse(run("ffprobe", ["-show_entries", "format=duration:stream=codec_type", "-of", "json", file]));
  return { seconds: Number(got.format.duration) || 0, sound: got.streams.some((s) => s.codec_type === "audio"), film: got.streams.some((s) => s.codec_type === "video") };
};
const pcm = (file, seconds = 60) => {
  const raw = run("ffmpeg", ["-i", file, "-t", `${seconds}`, "-ac", "1", "-ar", "11025", "-f", "s16le", "-"], undefined, "buffer");
  return Float64Array.from({ length: raw.length >> 1 }, (_, i) => raw.readInt16LE(i * 2) / 32768);
};
// One small grey picture out of a film: how bright, and how much two of them differ.
const grey = (file, at) => run("ffmpeg", ["-ss", at.toFixed(3), "-i", file, "-frames:v", "1", "-vf", "scale=64:36,format=gray", "-f", "rawvideo", "-"], undefined, "buffer");
const mean = (b) => b.reduce((n, v) => n + v, 0) / (b.length || 1);

// Words in a file of their own: so no letter of them is ever read as a command.
function letters(dir, name, words, { size, y, font, colour = "0xfffaee" }) {
  fs.writeFileSync(path.join(dir, name), words);
  return `drawtext=${font ? `fontfile=${font}` : "font=Sans"}:textfile=${name}:expansion=none:fontsize=${size}:fontcolor=${colour}:borderw=${Math.max(2, Math.round(size / 14))}:bordercolor=0x0a0e16:x=(w-text_w)/2:y=${y}-text_h/2`;
}

function cut(ctx, plan, [wide, high], out, tall) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nerin-trailer-"));
  try {
    const { all, seconds } = timing(plan), { fps } = plan;
    let font = "";
    if (plan.font) { fs.copyFileSync(ctx.path(plan.font), path.join(dir, "font.ttf")); font = "font.ttf"; }
    const flags = plan.pixel ? "neighbor" : "lanczos";
    const list = all.map((s, i) => {
      const long = s.frames / fps, made = `${i}.mkv`, title = s.kind === "title", source = title ? s.picture : s.film;
      const focus = Math.min(Math.max(s.focus ?? 0.5, 0), 1);
      // Tall: a wide piece of the film in the middle, so that both who fight are seen, over a soft dark copy of itself.
      const fill = tall
        ? `split[a${i}][b${i}];[a${i}]scale=${wide}:${high}:force_original_aspect_ratio=increase,crop=${wide}:${high},boxblur=24:2,eq=brightness=-0.2[c${i}];[b${i}]crop=min(iw\\,ih*1.2):ih:(iw-ow)*${focus}:0,scale=${wide}:-2:flags=${flags}[d${i}];[c${i}][d${i}]overlay=0:(H-h)/2`
        : `scale=${wide}:${high}:force_original_aspect_ratio=increase:flags=${flags},crop=${wide}:${high}:(iw-ow)*${focus}:(ih-oh)/2`;
      const slow = title ? 1 : Math.min(Math.max(s.slow ?? 1, 1), 2); // 2: half as fast, for the one moment that is over too soon
      const pics = [...(slow > 1 ? [`setpts=${slow}*PTS`] : []), `fps=${fps}`, fill, "setsar=1"];
      const words = (s.words ?? "").trim();
      if (words && !s.over) pics.push(letters(dir, `w${i}.txt`, words, { size: Math.round(high / (tall ? 24 : 12)), y: tall ? "h*0.82" : "h*0.86", font }));
      if (title && !source) pics.push(letters(dir, "title.txt", s.title ?? "", { size: Math.round(high / (tall ? 18 : 8)), y: "h*0.45", font }));
      if (title && (s.small ?? "").trim()) pics.push(letters(dir, "small.txt", s.small, { size: Math.round(high / (tall ? 34 : 20)), y: "h*0.93", font, colour: "0xffd89c" }));
      if (title) pics.push("fade=t=in:d=0.2:color=white");
      const input = title ? (source ? ["-loop", "1", "-framerate", `${fps}`, "-t", `${long + 1}`, "-i", ctx.path(source)] : ["-f", "lavfi", "-i", `color=0x160d2c:s=${wide}x${high}:r=${fps}`]) : ["-ss", `${s.from}`, "-i", ctx.path(s.film)];
      // Words in the game's own letters: a clear picture as big as the film, laid over the shot. On a tall film it is larger and stands below the picture.
      const over = s.over ? ["-i", ctx.path(s.over)] : [];
      const laid = over.length ? `[b];[2:v]scale=${tall ? Math.round(wide * 0.75) * 2 : wide}:-2:flags=${flags}[o];[b][o]overlay=(W-w)/2:${tall ? "H*0.83-h*0.92" : "H-h"}` : "";
      const heard = !title && facts(ctx.path(s.film)).sound;
      const sound = `${slow > 1 ? `atempo=${1 / slow},` : ""}aresample=${RATE},aformat=channel_layouts=stereo,volume=${heard ? s.sound ?? 1 : 0},apad,atrim=0:${long},afade=t=in:d=0.01,afade=t=out:st=${Math.max(long - 0.03, 0)}:d=0.03`;
      run("ffmpeg", ["-y", ...input, "-f", "lavfi", "-t", `${long + 1}`, "-i", `anullsrc=r=${RATE}:cl=stereo`, ...over, "-filter_complex", `[0:v]${pics.join(",")}${laid}[v];[${heard ? "0:a" : "1:a"}]${sound}[a]`,
        "-map", "[v]", "-map", "[a]", "-frames:v", `${s.frames}`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "12", "-pix_fmt", "yuv420p", "-c:a", "pcm_s16le", made], dir);
      return `file ${made}`;
    });
    fs.writeFileSync(path.join(dir, "list.txt"), list.join("\n"));
    const music = plan.music ? ["-stream_loop", "-1", "-ss", `${plan.first ?? 0}`, "-i", ctx.path(plan.music)] : ["-f", "lavfi", "-i", `anullsrc=r=${RATE}:cl=stereo`];
    // The music steps back for each hit, and fades with the name.
    const mix = `[0:a]asplit[g][k];[1:a]aresample=${RATE},aformat=channel_layouts=stereo,atrim=0:${seconds},asetpts=N/SR/TB,volume=${plan.loud ?? 0.6}[m];[m][k]sidechaincompress=threshold=0.06:ratio=3:attack=4:release=160[d];`
      + `[g][d]amix=inputs=2:normalize=0,afade=t=out:st=${Math.max(seconds - 1.2, 0)}:d=1.2,loudnorm=I=-15:TP=-1.5:LRA=11,aresample=${RATE},atrim=0:${seconds}[a]`;
    const to = ctx.path(out);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    const half = path.join(dir, "whole.mp4"); // the old trailer stays until the new one is there
    run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", "list.txt", ...music, "-filter_complex", mix, "-map", "0:v", "-map", "[a]", "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", half], dir);
    fs.copyFileSync(half, to);
    ctx.writeOwn(MADE, `${JSON.stringify({ ...madeBy(ctx), [out]: sha256(fs.readFileSync(to)) }, null, 2)}\n`);
    return { to, seconds, all };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

const madeBy = (ctx) => { try { return JSON.parse(ctx.readText(MADE) ?? "{}"); } catch { return {}; } };
// A film that somebody made is never written over: neither one that is cut from, nor one that already has the name.
function free(ctx, plan, out) {
  const at = ctx.path(out), used = [plan.music, plan.font, plan.end?.picture, ...plan.shots.flatMap((s) => [s.film, s.over])].filter(Boolean);
  if (used.some((f) => ctx.path(f) === at)) throw new Error(`out is ${out}, and the trailer is cut from that file. Give it a name of its own.`);
  if (fs.existsSync(at) && madeBy(ctx)[out] !== sha256(fs.readFileSync(at))) throw new Error(`There is a file ${out} that I did not make. Rename it, or give the trailer another name (out in ${LIST}).`);
}

function main() {
  const ctx = makeCtx(word("--game") ?? ".");
  const raw = ctx.readText(LIST);
  if (raw === null) {
    ctx.writeOwn(LIST, `${JSON.stringify(starter(ctx.read().idea?.title), null, 2)}\n`);
    console.log(`I wrote ${LIST}, the list of shots. Fill it in, then call this again:
- shots: film (a film of your running game), from (the second where it begins), beats (how long), kind (${KINDS.join(", ")}), words (few, or none), sound (0 to 1), focus,
  slow (1 to 2: for the one moment that is over too soon).
  over: the words as a clear picture of the size of the film, in the letters of your game; words then only says what stands there.
  The first shot is the best blow of the game. The shot of kind special, what only this game has, comes before second 8. No logo in front.
- music: a file of your own, or one whose licence allows adverts. bpm: its beats a minute, or auto. first: the second of its first beat.
- end: the name, as a picture (picture) or as letters (title), and a small line. font: a .ttf of yours, if you like.
Film the game without its own music, so that only the hits are heard under the music of the trailer.`);
    return;
  }
  let plan;
  try { plan = JSON.parse(raw); } catch (err) { throw new Error(`${LIST} is not JSON: ${line(err.message, 120)}`); }
  const guessed = plan.bpm === "auto";
  if (guessed) {
    if (!plan.music) throw new Error("bpm is auto, and there is no music to hear it from. Give music, or a number for bpm.");
    Object.assign(plan, beatOf(pcm(ctx.path(plan.music)), 11025));
  }
  const bad = wrong(plan);
  if (!bad.length) for (const [i, s] of timing(plan).all.entries()) {
    if (s.over && !fs.existsSync(ctx.path(s.over))) bad.push(`There is no file ${s.over}.`);
    const rel = s.kind === "title" ? s.picture : s.film;
    if (!rel) continue;
    if (!fs.existsSync(ctx.path(rel))) { bad.push(`There is no file ${rel}.`); continue; }
    const f = facts(ctx.path(rel)), need = s.from + s.frames / plan.fps / Math.min(Math.max(s.slow ?? 1, 1), 2);
    if (s.kind !== "title" && (!f.film || f.seconds < need - 0.05)) bad.push(`Shot ${i + 1}: ${rel} has ${f.seconds.toFixed(1)} s, and the shot goes on to ${need.toFixed(1)}.`);
  }
  if (plan.music && !fs.existsSync(ctx.path(plan.music))) bad.push(`There is no file ${plan.music}.`);
  if (bad.length) throw new Error(`Not cut yet:\n${bad.map((b) => `- ${b}`).join("\n")}`);

  const out = plan.out || "store/trailer.mp4";
  if (!/\.mp4$/i.test(out)) throw new Error("out has to end in .mp4.");
  const tallOut = out.replace(/\.mp4$/i, "-tall.mp4");
  for (const f of has("--tall") ? [out, tallOut] : [out]) free(ctx, plan, f);
  const made = [cut(ctx, plan, plan.size, out, false)];
  if (has("--tall")) made.push(cut(ctx, plan, [720, 1280], tallOut, true));

  // Look at what came out, not at what was asked for.
  const { to, seconds, all } = made[0], got = facts(to), notes = weak(plan);
  if (Math.abs(got.seconds - seconds) > 0.12) throw new Error(`The film is ${got.seconds.toFixed(2)} s long and should be ${seconds.toFixed(2)}.`);
  if (mean(grey(to, 0)) < 24) notes.push("The first picture is nearly black. It is the one people see before they press play.");
  const still = all.slice(1).filter((s) => {
    const a = grey(to, s.at - 1.5 / plan.fps), b = grey(to, s.at + 0.5 / plan.fps);
    return mean(a.map((v, i) => Math.abs(v - b[i]))) < 1.5;
  });
  for (const s of still) notes.push(`The cut at ${s.at.toFixed(2)} s is hardly seen: both sides look the same.`);
  const sheet = out.replace(/\.mp4$/i, "-sheet.jpg");
  run("ffmpeg", ["-y", "-i", to, "-vf", `fps=2,scale=320:-2,tile=6x${Math.ceil(seconds * 2 / 6)}:padding=3`, "-frames:v", "1", "-q:v", "3", ctx.path(sheet)]);
  console.log([`CUT: ${out}, ${got.seconds.toFixed(1)} s, ${all.length} shots, a beat every ${(60 / plan.bpm).toFixed(3)} s (${plan.bpm} a minute${guessed ? `, heard from the music, first beat at ${plan.first.toFixed(2)} s: listen whether that is right` : ""}).`,
    `Cuts at ${all.slice(1).map((s) => s.at.toFixed(2)).join(", ")} s.`, ...made.slice(1).map((m) => `Tall: ${path.relative(ctx.game, m.to).split(path.sep).join("/")}`),
    `A picture for every half second: ${sheet}. Look at it, then watch the film once without sound.`, ...notes.map((n) => `LOOK    ${n}`),
    "Every shot has to be the running game, nothing made prettier. For the page: write the file into film in director/page.json."].join("\n"));
}

try { main(); } catch (err) { console.error(err.message); process.exitCode = 1; }
