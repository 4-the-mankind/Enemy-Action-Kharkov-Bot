// The combat tactics of the player aid "Combat Tactics" (12.3), read from data/combat-tactics.json:
// their printed text, shown beside the combat sheet (task 5.13). Data, like the Soviet card texts
// (task 5.4a): not in src/i18n/en.json.
import raw from "../../data/combat-tactics.json";

/** The side of the combat that plays the tactic. */
export type TacticUse = "attack" | "defense";

interface TacticEntry {
  id: string;
  side: "german" | "soviet";
  name: string;
  /** Printed "(attacker only)" or "(defender only)". */
  use?: TacticUse;
  /** Text for both sides. */
  text?: string;
  /** Text for one side, printed after `text` when both exist. */
  attack?: string;
  defense?: string;
}

const TACTICS: readonly TacticEntry[] = raw.tactics as TacticEntry[];

/**
 * The printed text of a tactic as the attacker or the defender plays it: the text for both sides,
 * then the text for that side. Null if the tactic is unknown or not played by that side.
 */
export function tacticText(id: string, use: TacticUse): string | null {
  const x = TACTICS.find((y) => y.id === id);
  if (!x || (x.use && x.use !== use)) return null;
  const parts = [x.text, x[use]].filter((s): s is string => !!s);
  return parts.length ? parts.join(" ") : null;
}
