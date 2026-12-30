// The runner idea the runner tests share.
export const RUN = {
  title: "Frog Dash", hero: "a ninja frog", tool: "a short blade and long legs", world: "a wet bamboo wood",
  feeling: "fast and light", style: "pixel art", kind: "runner", dimension: "2d",
  jobs: ["jumps", "cuts crates", "kicks in the air"], foes: ["crates", "beetles"], ending: "the dark behind him catches him, or he falls in a hole",
  pieces: [1, 2, 3, 4, 5].map((n) => ({ what: `piece ${n} of bamboo`, trick: `ask ${n}` })),
  stages: [{ metres: 0, speed: 1 }, { metres: 200, speed: 1.2 }, { metres: 500, speed: 1.4 }],
};
