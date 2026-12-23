// The combat chit cup (D20, task 5.12): a secret option chosen before Start, like the German
// cards (D19). The sixty chits of data/combat-chits.json (2.22) are drawn at random from a cup
// with its own seed, apart from the Soviet generator, so that an undo or a saved game draws the
// same chits again. 12.42: the chits drawn stay out of the cup; a dark chit brings back those of
// the earlier combats at once, and those of its own combat once it is over; the end of the turn
// brings them all back (4.0 V). Nothing here reads a combat: combat.ts reads the chits (12.41).
import { COMBAT_CHITS, type ChitHits, type CombatChit } from "../core/combat-chits";
import { random } from "./random";
import type { ChitCup } from "./types";

const BY_ID = new Map(COMBAT_CHITS.map((c) => [c.id, c]));
const ALL = COMBAT_CHITS.map((c) => c.id).sort((a, b) => a - b);
const sorted = (ids: number[]) => [...ids].sort((a, b) => a - b);

/** A chit of data/combat-chits.json, by id. */
export const chitById = (id: number): CombatChit | undefined => BY_ID.get(id);

/** The cup at Start: every chit in it, its seed drawn from the game's seed (D20). */
export function newCup(seed: number): ChitCup {
  return { cup: [...ALL], aside: [], seed: random((seed ^ 0xbb67ae85) >>> 0).seed };
}

/** One dark chit drawn (12.42): the chits of the earlier combats returned to the cup. */
export interface Replenishment { chit: number; returned: number }

/** Draws chits one at a time (12.4); a dark chit returns the chits set aside at once (12.42). */
export function drawChits(cup: ChitCup, count: number): { cup: ChitCup; chits: number[]; replenished: Replenishment[] } {
  let { cup: inCup, aside, seed } = cup;
  const chits: number[] = [];
  const replenished: Replenishment[] = [];
  // The cup never runs dry: 57 chits at most stay out before a dark one is drawn.
  for (let i = 0; i < count && inCup.length; i++) {
    const r = random(seed);
    seed = r.seed;
    const id = inCup[Math.floor(r.value * inCup.length)];
    inCup = inCup.filter((x) => x !== id);
    chits.push(id);
    if (BY_ID.get(id)?.dark) {
      replenished.push({ chit: id, returned: aside.length });
      inCup = sorted([...inCup, ...aside]);
      aside = [];
    }
  }
  return { cup: { cup: inCup, aside, seed }, chits, replenished };
}

/** After a combat (12.42): its chits set aside, or back in the cup when a dark chit was among those drawn. */
export function setAside(cup: ChitCup, chits: number[], replenished: boolean): ChitCup {
  return replenished ? { ...cup, cup: sorted([...cup.cup, ...chits]) } : { ...cup, aside: [...cup.aside, ...chits] };
}

/** End of the turn (4.0 V): every chit back in the cup; `returned`: those that were set aside. */
export function refillCup(cup: ChitCup): { cup: ChitCup; returned: number } {
  return { cup: { ...cup, cup: [...ALL], aside: [] }, returned: ALL.length - cup.cup.length };
}

/**
 * The hits printed on a face (12.5), for each nationality: A and D by the side attacking, G and
 * S by nationality, whoever attacks.
 */
export function chitHits(hits: ChitHits, germanAttacks: boolean): { german: number; soviet: number } {
  const attacker = hits.attacker ?? 0, defender = hits.defender ?? 0;
  return {
    german: (hits.german ?? 0) + (germanAttacks ? attacker : defender),
    soviet: (hits.soviet ?? 0) + (germanAttacks ? defender : attacker),
  };
}
