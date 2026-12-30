// The plan of an endless runner: road pieces, speed stages and what ends a run, in director/ROAD.md.
const cell = (v) => String(v ?? "").replace(/[\x00-\x1f\x7f\u2028\u2029]+/g, " ").trim().slice(0, 200).replaceAll("|", "/");
const number = (v) => (Number.isFinite(Number(v)) && v !== "" && v !== null && Number(v) >= 0 ? Number(v) : "");

export const isRunner = (idea) => idea?.kind === "runner";
// The plan file beside GAME.md: the rows of it are what is built two at a time.
export const planFile = (road) => (road ? "director/ROAD.md" : "director/ROOMS.md");
// A runner that passed its plan before there was a ROAD.md: planned in rooms, until a ROAD.md is written for it.
export const oldRunner = (state) => isRunner(state.idea) && !!state.plan?.hash && !state.plan.road;
export const roadPlanned = (ctx, state) => isRunner(state.idea) && (!oldRunner(state) || ctx.readText("director/ROAD.md") !== null);

export const roadPart = (args) => ({
  ...(Array.isArray(args.pieces) && { pieces: args.pieces.slice(0, 40).map((p) => ({ what: cell(p?.what), trick: cell(p?.trick) })) }),
  ...(Array.isArray(args.stages) && { stages: args.stages.slice(0, 20).map((s) => ({ metres: number(s?.metres), speed: number(s?.speed) })) }),
});

export const roadMd = (i) => `# Road

## Road pieces

Each piece asks its own thing of the player. The first one is built first, and finished.

| Piece | What is in it | What it asks of the player |
|---|---|---|
${(i.pieces || []).map((p, n) => `| ${n + 1} | ${p.what} | ${p.trick} |`).join("\n")}

## Speed stages

From that metre on the run is this many times as fast as at the start.

| Stage | From metre | Speed |
|---|---|---|
${(i.stages || []).map((s, n) => `| ${n + 1} | ${s.metres} | ${s.speed} |`).join("\n")}
`;

const rows = (text) => String(text).split(/\r?\n/).filter((r) => /^\|\s*\d/.test(r)).map((r) => r.split("|").slice(1).map((c) => c.trim()));
// A comma may be a decimal one in a speed. In metres a mark before three digits parts the thousands: 1,000.
const amount = (v) => parseFloat(String(v).replace(",", "."));
const metre = (v) => amount(String(v).replace(/(\d)[\s,.'_](?=\d{3}(?!\d))/g, "$1"));

// Reads what is in the file now, also after a person changed it.
export function readRoad(text) {
  const [pieces, stages = ""] = String(text).split(/^##\s*Speed stages/im);
  return {
    pieces: rows(pieces).map(([, what, trick]) => ({ what, trick: trick || "" })),
    stages: rows(stages).map(([, metres, speed]) => ({ metres: metre(metres), speed: amount(speed) })),
  };
}

export function roadProblems(p) {
  const out = [];
  if (p.pieces.length < 3) out.push("ROAD.md needs at least 3 road pieces: a first one, and two more.");
  const asks = new Map();
  p.pieces.forEach(({ trick }, i) => {
    const n = i + 1;
    if (!trick) out.push(`Piece ${n} asks nothing of the player.`);
    else if (asks.has(trick.toLowerCase())) out.push(`Piece ${asks.get(trick.toLowerCase())} and piece ${n} ask the same thing of the player. Each piece needs its own.`);
    else asks.set(trick.toLowerCase(), n);
  });
  if (p.stages.length < 2) out.push("The run needs at least 2 speed stages: the start, and a faster one.");
  p.stages.forEach((s, i) => {
    const n = i + 1, last = p.stages[i - 1];
    if (!(s.metres >= 0) || !(s.speed > 0)) out.push(`Speed stage ${n} needs a metre and a speed, both numbers.`);
    else if (!last && s.metres !== 0) out.push("The first speed stage begins at metre 0.");
    else if (last && !(s.metres > last.metres)) out.push(`Speed stage ${n} has to begin farther than stage ${n - 1}.`);
    else if (last && !(s.speed > last.speed)) out.push(`Speed stage ${n} has to be faster than stage ${n - 1}.`);
  });
  if (p.foes.length < 2) out.push("Name at least 2 kinds of thing in the way (foes): crates, spikes, holes, beetles.");
  if (!p.ending) out.push("Say what ends a run: a hole, a blow, what comes behind.");
  return out;
}
