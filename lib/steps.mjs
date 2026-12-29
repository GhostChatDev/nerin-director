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

// Comet Kit draws pixel art and smooth 3D shapes. Another style is said, never promised.
function styled(row, idea) {
  const style = String(idea?.style || "");
  if (row.id !== "hero" || !style) return row;
  if (/pixel/i.test(style)) return row;
  if (/3d|smooth/i.test(style)) return idea.dimension === "3d" ? row : { ...row, use: { comet: ["get_guide kind=thing", "check_recipe", "look", "change_part", "make_sheet"] } };
  return { ...row, what: `${row.what} Comet Kit cannot draw ${style.slice(0, 40)}: tell the person first, and ask whether to use pixel art or smooth 3D shapes, or to draw it another way.` };
}

export function stepList({ idea, plan }) {
  const rows = DATA.steps.flatMap((raw) => {
    let row = fit(fit(raw, raw.variants?.[idea?.kind]), raw.variants?.[idea?.dimension]);
    row = styled(row, idea);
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
