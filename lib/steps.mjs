// The steps are data (steps.json). Here they are fitted to the game: kind, 2D or 3D, the number of rooms.
import fs from "node:fs";

const DATA = JSON.parse(fs.readFileSync(new URL("../steps.json", import.meta.url), "utf8"));
export const DIRECTOR_TOOLS = ["start_game", "check_plan", "next_step", "hand_in", "judge", "save_mark", "person_says", "player_numbers", "learn", "show_board"];
export const STUDIOS = { director: "Nerin Director", comet: "Comet Kit", remi: "Remi Studio", skills: "Ghost Game Skills" };

// A variant adds to lists and texts of `use`, `read`, `add`, and replaces anything else.
function fit(row, variant) {
  if (!variant) return row;
  const out = { ...row, ...variant };
  out.read = [...(row.read || []), ...(variant.read || [])];
  out.use = { ...row.use, ...variant.use };
  if (variant.add) out.what = `${row.what} ${variant.add}`;
  return out;
}

export function stepList({ idea, plan }) {
  const rows = DATA.steps.flatMap((raw) => {
    let row = fit(fit(raw, raw.variants?.[idea?.kind]), raw.variants?.[idea?.dimension]);
    if (row.repeat !== "rooms" || !plan?.rooms) return [row];
    // Room 1 is done before, the last room is the boss room: the ones between, two by two.
    const out = [];
    for (let n = 2; n < plan.rooms; n += 2) {
      const which = n + 1 < plan.rooms ? `${n} and ${n + 1}` : `${n}`;
      out.push({ ...row, id: `${row.id}-${which.replace(" and ", "-")}`, title: `Build room${n + 1 < plan.rooms ? "s" : ""} ${which}` });
    }
    return out;
  });
  return rows;
}

export const special = (name) => DATA[name];
export const everyRow = () => [...DATA.steps, ...DATA.steps.flatMap((r) => Object.values(r.variants || {})), ...Object.values(DATA.mend), DATA.fix, DATA.two];
