// The virtual German deck (D19, task 5.11): the player's command cards P23-P45 dealt, drawn
// and discarded as on the GERMAN COMMAND CARD DISPLAY. Presentation only (Q144): no rule reads
// these piles, and nothing checks what a card played activates or adds to a combat. The
// engine keeps them for Undo, the save and the log, with their own seeded shuffles.
import type { GermanCard } from "../core/german-cards";
import { random, shuffle } from "./random";
import { msg, type Message } from "../i18n/message";
import type { GameEvent, GameState, GermanCardPiles } from "./types";

export interface GermanCardsDeps {
  cards: GermanCard[];
  /** Hand size and supplemental cards of a game-turn (calendar). */
  space: (turn: number) => { germanHand?: number; germanSupplemental?: number } | undefined;
}

type Result = { state: GameState; events: GameEvent[] };

/** 18.34 Light Mud: "deal four supplemental cards to your draw pile instead of seven". */
const LIGHT_MUD_SUPPLEMENTAL = 4;

export function createGermanCards({ cards, space }: GermanCardsDeps) {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const isPrimary = (id: string) => !!byId.get(id)?.primary;
  const handSize = (turn: number) => space(turn)?.germanHand ?? 0;
  const supplementalCount = (turn: number) => space(turn)?.germanSupplemental ?? 0;

  /** The German seed: drawn from the game's seed, apart from the Soviet generator (Q144). */
  const seedFrom = (seed: number) => random((seed ^ 0x6a09e667) >>> 0).seed;

  /** Every card already in play, in any pile. */
  const inPlay = (p: GermanCardPiles) => new Set([...p.hand, ...p.drawPile, ...p.available, ...p.primaryDiscard, ...p.supplementalDiscard]);

  /** Cards drawn from the top of the draw pile up to the hand size; none when the hand is full. */
  function drawUp(p: GermanCardPiles, size: number): { piles: GermanCardPiles; drawn: string[] } {
    const drawn = p.drawPile.slice(0, Math.max(0, size - p.hand.length));
    return { piles: { ...p, hand: [...p.hand, ...drawn], drawPile: p.drawPile.slice(drawn.length) }, drawn };
  }

  /**
   * Game-turn 1 (example p10): the five primary cards and two supplemental cards drawn from
   * the other four (P41 goes to the hand) form the draw pile; three cards join P41 in hand.
   */
  function start(state: GameState, seed: number): Result {
    const initial = cards.filter((c) => c.entryTurn <= 1);
    const inHand = initial.filter((c) => c.startInHand).map((c) => c.id);
    const primary = initial.filter((c) => c.primary).map((c) => c.id);
    let s = shuffle(initial.filter((c) => !c.primary && !c.startInHand).map((c) => c.id), seedFrom(seed));
    const dealt = s.items.slice(0, supplementalCount(1));
    const available = s.items.slice(dealt.length);
    s = shuffle([...primary, ...dealt], s.seed);
    const drawn = drawUp({ hand: inHand, drawPile: s.items, available, primaryDiscard: [], supplementalDiscard: [], seed: s.seed }, handSize(1));
    return {
      state: { ...state, germanCards: drawn.piles },
      events: [{ type: "GermanCardsDealt", turn: 1, entered: initial.map((c) => c.id), supplemental: dealt.length, leftover: [], hand: drawn.piles.hand, pile: drawn.piles.drawPile.length }],
    };
  }

  /**
   * The Card Preparation Phase of a new game-turn (4.0 II), `state.turn` already the new one.
   * Cards never played last turn go to their discard box first (the turn ended without them).
   * Light mud: four supplemental cards; heavy mud: step 3 only, no hand (18.34).
   */
  function prepare(state: GameState, ground: "frozen" | "lightMud" | "heavyMud"): Result {
    const p0 = state.germanCards;
    if (!p0) return { state, events: [] };
    const turn = state.turn;
    const leftover = [...p0.hand, ...p0.drawPile];
    let p: GermanCardPiles = {
      ...p0, hand: [], drawPile: [],
      primaryDiscard: [...p0.primaryDiscard, ...leftover.filter(isPrimary)],
      supplementalDiscard: [...p0.supplementalDiscard, ...leftover.filter((id) => !isPrimary(id))],
    };
    if (ground === "heavyMud") {
      p = { ...p, available: [...p.available, ...p.supplementalDiscard], supplementalDiscard: [] };
      return { state: { ...state, germanCards: p }, events: [{ type: "GermanCardsDealt", turn, entered: [], supplemental: 0, leftover, hand: [], pile: 0, heavyMud: true }] };
    }
    // 1. Reinforcement cards: primary to the draw pile, supplemental to the available box.
    const present = inPlay(p);
    const entered = cards.filter((c) => c.entryTurn <= turn && !present.has(c.id)).map((c) => c.id);
    p = { ...p, drawPile: entered.filter(isPrimary), available: [...p.available, ...entered.filter((id) => !isPrimary(id))] };
    // 2. Supplemental cards dealt from the available box (not those of last turn: still discarded).
    const count = ground === "lightMud" ? Math.min(LIGHT_MUD_SUPPLEMENTAL, supplementalCount(turn)) : supplementalCount(turn);
    let s = shuffle(p.available, p.seed);
    const dealt = s.items.slice(0, count);
    p = { ...p, drawPile: [...p.drawPile, ...dealt], available: s.items.slice(dealt.length), seed: s.seed };
    // 3. Last turn's supplemental discards back to the available box; 4. primary discards to the draw pile.
    p = { ...p, available: [...p.available, ...p.supplementalDiscard], supplementalDiscard: [], drawPile: [...p.drawPile, ...p.primaryDiscard], primaryDiscard: [] };
    // 5. The draw pile shuffled, the initial hand drawn.
    s = shuffle(p.drawPile, p.seed);
    const drawn = drawUp({ ...p, drawPile: s.items, seed: s.seed }, handSize(turn));
    return {
      state: { ...state, germanCards: drawn.piles },
      events: [{ type: "GermanCardsDealt", turn, entered, supplemental: dealt.length, leftover, hand: drawn.piles.hand, pile: drawn.piles.drawPile.length }],
    };
  }

  /** A card played from the hand, for any purpose (5.1): to its discard box (5.6). */
  function play(state: GameState, card: string): Result | Message {
    const p = state.germanCards;
    if (!p) return msg("reject.germanCards.off");
    const slot = p.hand.indexOf(card);
    if (slot < 0) return msg("reject.germanCards.notInHand", { card });
    const piles: GermanCardPiles = {
      ...p, hand: p.hand.filter((c) => c !== card),
      ...(isPrimary(card) ? { primaryDiscard: [...p.primaryDiscard, card] } : { supplementalDiscard: [...p.supplementalDiscard, card] }),
    };
    return { state: { ...state, germanCards: piles }, events: [{ type: "GermanCardPlayed", card, slot }] };
  }

  /** 4.0 IV.2: after a command, the hand brought up to the hand size of the game-turn. */
  function refill(state: GameState, fill = false): Result {
    const p = state.germanCards;
    if (!p) return { state, events: [] };
    const size = handSize(state.turn);
    const { piles, drawn } = drawUp(p, size);
    if (!drawn.length) return { state, events: [] };
    return { state: { ...state, germanCards: piles }, events: [{ type: "GermanCardsDrawn", cards: drawn, pile: piles.drawPile.length, handSize: size, ...(fill ? { fill: true } : {}) }] };
  }

  /**
   * Q152: Soviet Intelligence in defense cancels the German combat tactics, and the cards played
   * as tactics go back to the hand (EVENTS & TACTICS player aid). The player says which ones.
   */
  function returnToHand(state: GameState, ids: string[]): Result | Message {
    const p = state.germanCards;
    if (!p) return msg("reject.germanCards.off");
    if (!ids.length) return msg("reject.germanCards.noneToReturn");
    const missing = ids.find((id) => !p.primaryDiscard.includes(id) && !p.supplementalDiscard.includes(id));
    if (missing) return msg("reject.germanCards.notDiscarded", { card: missing });
    const piles: GermanCardPiles = {
      ...p, hand: [...p.hand, ...ids],
      primaryDiscard: p.primaryDiscard.filter((c) => !ids.includes(c)),
      supplementalDiscard: p.supplementalDiscard.filter((c) => !ids.includes(c)),
    };
    return { state: { ...state, germanCards: piles }, events: [{ type: "GermanCardsReturned", cards: ids }] };
  }

  /** Why the Fill hand button cannot draw (Q147), or null. */
  function whyNotFill(state: GameState): Message | null {
    const p = state.germanCards;
    if (!p) return msg("reject.germanCards.off");
    if (!p.drawPile.length) return msg("reject.germanCards.pileEmpty");
    if (p.hand.length >= handSize(state.turn)) return msg("reject.germanCards.handFull", { size: handSize(state.turn) });
    return null;
  }

  return { start, prepare, play, refill, returnToHand, whyNotFill, handSize, card: (id: string) => byId.get(id) };
}

export type GermanCards = ReturnType<typeof createGermanCards>;
