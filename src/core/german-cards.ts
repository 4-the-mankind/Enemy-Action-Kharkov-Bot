// Reading and validation of data/german-cards.json (task 5.11, D19): the 23 German Player
// Command cards P23-P45 (2.31), read from the card scans in assets/cards/Ger/. Only what the
// virtual German deck needs: Primary or supplemental, game-turn of entry, the title for the log.

export interface GermanCard {
  /** "P23".."P45". */
  id: string;
  /** Higher echelon printed above the formation (army, "Generalfeldmarschall"); null when the formation is an army itself. */
  echelon: string | null;
  /** Command formation, as printed. */
  title: string;
  /** Command Value (c1-c5). */
  commandValue: number;
  /** Marked Primary (2.31): in the draw pile every game-turn. */
  primary: boolean;
  /** Game-turn the card becomes available (GERMAN COMMAND CARD DISPLAY): 1 = at start. */
  entryTurn: number;
  /** Game-turn 1: in the starting hand rather than in the supplemental cards (P41, example p10). */
  startInHand?: boolean;
  /** File in assets/cards/. */
  image: string;
}

function assert(cond: boolean, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

export function parseGermanCards(raw: unknown): GermanCard[] {
  const cards = (raw as { cards?: unknown })?.cards;
  assert(Array.isArray(cards), "data/german-cards.json: missing \"cards\" array.");
  const seen = new Set<string>();
  return cards.map((c, i) => {
    const r = c as Record<string, unknown>;
    const where = `data/german-cards.json: card [${i}]`;
    assert(typeof r.id === "string" && /^P\d{2}$/.test(r.id), `${where}: invalid id.`);
    assert(!seen.has(r.id), `${where}: duplicate id ${r.id}.`);
    seen.add(r.id);
    assert(r.echelon === null || typeof r.echelon === "string", `${where}: invalid echelon.`);
    assert(typeof r.title === "string" && r.title.length > 0, `${where}: invalid title.`);
    assert(Number.isInteger(r.commandValue) && (r.commandValue as number) >= 1 && (r.commandValue as number) <= 5, `${where}: invalid command value.`);
    assert(typeof r.primary === "boolean", `${where}: invalid primary.`);
    assert(Number.isInteger(r.entryTurn) && (r.entryTurn as number) >= 1, `${where}: invalid entry turn.`);
    assert(typeof r.image === "string" && r.image.length > 0, `${where}: invalid image.`);
    const card: GermanCard = {
      id: r.id, echelon: r.echelon as string | null, title: r.title, commandValue: r.commandValue as number,
      primary: r.primary, entryTurn: r.entryTurn as number, image: r.image,
    };
    if (r.startInHand === true) card.startInHand = true;
    return card;
  });
}
