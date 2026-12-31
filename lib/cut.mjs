// The sums behind a trailer: how long each shot is so that every cut falls on a beat, what is wrong with the order, and the beat of a piece of music.
// The numbers for order and reading time come from the skill trailer-and-store-pictures of Ghost Game Skills. They are starting values, not laws.
export const KINDS = ["play", "special", "place", "foe", "build"];
const text = (v) => (typeof v === "string" ? v.trim() : "");
const HYPE = /\b(best|greatest|revolutionary|ultimate|must[- ]play|number one|the next)\b/i;

// Beats to frames. Each cut is rounded from the start of the film, so small errors never add up.
export function timing({ bpm, fps, shots, end }) {
  let beats = 0;
  const frame = (b) => Math.round((b * 60 / bpm) * fps);
  const all = [...shots, ...(end ? [{ ...end, kind: "title" }] : [])].map((s) => {
    const from = frame(beats);
    beats += s.beats;
    return { ...s, at: from / fps, frames: frame(beats) - from };
  });
  return { all, frames: frame(beats), seconds: frame(beats) / fps };
}

// What a trailer has to have before anything is cut. Plain sentences.
export function wrong(plan) {
  const bad = [];
  if (!Array.isArray(plan.shots) || !plan.shots.length) return ["There are no shots yet."];
  if (!(plan.bpm >= 40 && plan.bpm <= 240)) bad.push('bpm: how many beats a minute the music has, 40 to 240, or "auto".');
  if (!(Number.isInteger(plan.fps) && plan.fps >= 12 && plan.fps <= 60)) bad.push("fps: pictures a second, 12 to 60.");
  if (!Array.isArray(plan.size) || plan.size.length !== 2 || plan.size.some((n) => !Number.isInteger(n) || n < 100 || n > 3840 || n % 2)) bad.push("size: two even numbers, like [1280, 720].");
  plan.shots.forEach((s, i) => {
    if (!text(s?.film)) bad.push(`Shot ${i + 1} names no film.`);
    if (!(s?.beats > 0)) bad.push(`Shot ${i + 1}: beats says how long it is, 1 or more.`);
    if (!(s?.from >= 0)) bad.push(`Shot ${i + 1}: from is the second in the film where it begins.`);
  });
  if (plan.end && !(plan.end.beats > 0)) bad.push("end: beats says how long the last picture stands.");
  return bad;
}

// What a viewer would feel is wrong. Nothing here stops the cut.
export function weak(plan) {
  const { all, seconds } = timing(plan), out = [];
  if (seconds < 12 || seconds > 45) out.push(`${seconds.toFixed(1)} s in all. 15 to 30 is what people watch to the end.`);
  if (!plan.end || !text(plan.end.title)) out.push("No name at the end: nobody knows what to look for.");
  else if (all.at(-1).frames / plan.fps < 2) out.push("The name at the end stands under 2 seconds.");
  const special = all.find((s) => s.kind === "special");
  if (!special) out.push('No shot is of kind "special": what does only this game have?');
  else if (special.at > 8) out.push(`What only this game has comes after ${special.at.toFixed(0)} s. Before 8 is better.`);
  all.forEach((s, i) => {
    const long = s.frames / plan.fps, words = text(s.words), need = 0.6 + 0.35 * words.split(/\s+/).length;
    if (words && long < need) out.push(`Shot ${i + 1}: these words need ${need.toFixed(1)} s and have ${long.toFixed(1)}.`);
    if (words.length > 34) out.push(`Shot ${i + 1}: more than 34 letters, nobody reads that in a film.`);
    if (HYPE.test(words)) out.push(`Shot ${i + 1}: a claim nobody can check. Show it instead.`);
    if (s.kind !== "title" && (long < 0.35 || long > 5)) out.push(`Shot ${i + 1}: ${long.toFixed(1)} s. 0.4 to 5 is better.`);
  });
  return out;
}

// The beat of music from its loudness: { bpm, first }, first = the second of the first beat. pcm: samples -1..1, one channel.
export function beatOf(pcm, rate) {
  const hop = Math.round(rate / 100), n = Math.floor(pcm.length / hop), rise = new Float64Array(n);
  let before = 0;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = i * hop; k < (i + 1) * hop; k++) sum += pcm[k] * pcm[k];
    const loud = Math.log1p(1000 * Math.sqrt(sum / hop));
    rise[i] = Math.max(loud - before, 0);
    before = loud;
  }
  const mean = rise.reduce((a, b) => a + b, 0) / (n || 1);
  const at = (x) => { const i = Math.floor(x), u = x - i; return i + 1 < n ? rise[i] * (1 - u) + rise[i + 1] * u - mean : 0; };
  // How well a comb of beats fits. Tempo 70 to 180, those near 120 a little likelier, as people tap them.
  let best = { score: -Infinity, bpm: 0, first: 0 };
  for (let bpm = 70; bpm <= 180; bpm += 0.25) {
    const step = 6000 / bpm;
    for (let phase = 0; phase < step; phase += 1) {
      let sum = 0, many = 0;
      for (let x = phase; x < n; x += step) { sum += at(x); many++; }
      const score = (sum / Math.sqrt(many)) * Math.exp(-0.5 * (Math.log2(bpm / 120) / 1.1) ** 2);
      if (score > best.score) best = { score, bpm, first: phase / 100 };
    }
  }
  return { bpm: best.bpm, first: best.first };
}
