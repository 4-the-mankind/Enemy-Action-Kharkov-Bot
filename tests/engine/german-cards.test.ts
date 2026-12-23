import { describe, expect, it } from "vitest";
import { parseGermanCards } from "../../src/core/german-cards";
import { parseSovietCards } from "../../src/core/soviet-cards";
import { parseUnits } from "../../src/core/units";
import { createEngine } from "../../src/engine/engine";
import { createGermanCards } from "../../src/engine/german-cards";
import { parseSetupAdjustments } from "../../src/engine/setup-adjustments";
import { emptyState, type GameEvent, type GameState, type GermanCardPiles } from "../../src/engine/types";
import type { CalendarSpace } from "../../src/engine/victory";
import { makeSave, parseSave, replay, sameState } from "../../src/game/state/save-file";
import { GameSession } from "../../src/game/state/session";
import { expectMessage } from "../i18n/expect-message";
import { json, realMap } from "./real-map";

// Task 5.11 (D19): the virtual German deck, a secret option. Presentation only (Q144): the
// piles follow 4.0 II, 5 and the example p10; the hand is refilled when the German impulse
// ends (Q145) or by the Fill hand button (Q147).

const cards = parseGermanCards(json("data/german-cards.json"));
const raw = json("data/calendar.json").turns as (CalendarSpace & { dates: string })[];
const calendar: CalendarSpace[] = raw.map(({ turn, far, victory, defeat, germanHand, germanSupplemental }) => ({ turn, far, victory, defeat, germanHand, germanSupplemental }));
const space = (turn: number) => calendar.find((t) => t.turn === turn);
const deck = createGermanCards({ cards, space });
const adjustments = parseSetupAdjustments(json("data/setup-adjustments.json")).adjustments;
const engine = createEngine({
  units: parseUnits(json("data/units.json")).units, ...realMap, cards: parseSovietCards(json("data/soviet-cards.json")),
  adjustments, calendar, germanCards: cards,
});

const primary = (id: string) => cards.find((c) => c.id === id)!.primary;
const all = (p: GermanCardPiles) => [...p.hand, ...p.drawPile, ...p.available, ...p.primaryDiscard, ...p.supplementalDiscard];
const ofType = <T extends GameEvent["type"]>(events: GameEvent[], type: T) => events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
const refused = (events: GameEvent[]) => ofType(events, "CommandRejected")[0].reason;

/** Set-up, adjustment and Start, with or without the German cards. */
function started(germanCards = true, seed = 4242) {
  let state = emptyState();
  for (const c of [{ type: "SetUpTurn1" }, { type: "ApplySetUpAdjustment", id: adjustments[0].id, roll: 1 }] as const) state = engine.step(state, c).state;
  return engine.step(state, { type: "StartGame", seed, germanCards });
}

describe("German cards data (P23-P45)", () => {
  it("has the 23 cards of the GERMAN COMMAND CARD DISPLAY, by game-turn of entry", () => {
    expect(cards.map((c) => c.id)).toEqual(Array.from({ length: 23 }, (_, i) => `P${23 + i}`));
    const at = (turn: number, p: boolean) => cards.filter((c) => c.entryTurn === turn && c.primary === p).length;
    // At start: 5 Primary, 5 Supplemental; GT 2: 4 S; GT 3: 2 S; GT 4: 1 P, 3 S; GT 5: 1 S; GT 6: 1 P, 1 S.
    expect([at(1, true), at(1, false), at(2, true), at(2, false), at(3, false), at(4, true), at(4, false), at(5, false), at(6, true), at(6, false)])
      .toEqual([5, 5, 0, 4, 2, 1, 3, 1, 1, 1]);
    expect(cards.filter((c) => c.startInHand).map((c) => c.id)).toEqual(["P41"]);
  });
});

describe("Game-turn 1 (example p10)", () => {
  it("deals P41 to the hand, a draw pile of 5 primary + 2 supplemental, and three cards more in hand", () => {
    const { state, events } = started();
    const p = state.germanCards!;
    expect(p.hand).toHaveLength(4);
    expect(p.hand[0]).toBe("P41");
    expect(p.hand.length + p.drawPile.length).toBe(8);
    const pileAndHand = [...p.hand.slice(1), ...p.drawPile];
    expect(pileAndHand.filter(primary)).toHaveLength(5);
    expect(pileAndHand.filter((c) => !primary(c))).toHaveLength(2);
    // The two supplemental cards not dealt stay available for turn 2.
    expect(p.available).toHaveLength(2);
    expect(all(p).sort()).toEqual(cards.filter((c) => c.entryTurn === 1).map((c) => c.id).sort());
    const dealt = ofType(events, "GermanCardsDealt")[0];
    expect(dealt).toMatchObject({ turn: 1, supplemental: 2, hand: p.hand, pile: 4 });
  });

  it("is absent without the option, and the same seed deals the same cards", () => {
    expect(started(false).state.germanCards).toBeUndefined();
    expect(started(true, 7).state.germanCards).toEqual(started(true, 7).state.germanCards);
  });
});

describe("Playing and drawing (4.0 IV.2, Q145, Q147)", () => {
  it("plays a card to its discard box without drawing; the bot impulse refills the hand", () => {
    const s0 = started().state;
    const [a, b] = s0.germanCards!.hand;
    const r1 = engine.step(s0, { type: "PlayGermanCard", card: b });
    expect(ofType(r1.events, "GermanCardPlayed")[0]).toMatchObject({ card: b, slot: 1 });
    const r2 = engine.step(r1.state, { type: "PlayGermanCard", card: a });
    const p = r2.state.germanCards!;
    expect(p.hand).toHaveLength(2);
    expect(p.drawPile).toHaveLength(4);
    expect([...p.primaryDiscard, ...p.supplementalDiscard].sort()).toEqual([a, b].sort());
    expect(p.primaryDiscard.every(primary)).toBe(true);
    const run = engine.step(r2.state, { type: "RunBotImpulse" });
    const drawn = ofType(run.events, "GermanCardsDrawn")[0];
    expect(drawn).toMatchObject({ cards: p.drawPile.slice(0, 2), pile: 2, handSize: 4 });
    expect(run.events[0].type).toBe("GermanCardsDrawn");
    expect(run.state.germanCards!.hand).toEqual([...p.hand, ...p.drawPile.slice(0, 2)]);
  });

  it("refuses a card not in hand, and Fill hand when the hand is full", () => {
    const s0 = started().state;
    const notInHand = s0.germanCards!.drawPile[0];
    expectMessage(refused(engine.step(s0, { type: "PlayGermanCard", card: notInHand }).events), "reject.germanCards.notInHand", { card: notInHand });
    expectMessage(refused(engine.step(s0, { type: "DrawGermanCards" }).events), "reject.germanCards.handFull", { size: 4 });
    const off = started(false).state;
    expectMessage(refused(engine.step(off, { type: "PlayGermanCard", card: "P23" }).events), "reject.germanCards.off");
  });

  it("Fill hand draws up to the hand size", () => {
    const s0 = started().state;
    const played = engine.step(s0, { type: "PlayGermanCard", card: s0.germanCards!.hand[2] }).state;
    const r = engine.step(played, { type: "DrawGermanCards" });
    expect(ofType(r.events, "GermanCardsDrawn")[0]).toMatchObject({ cards: [played.germanCards!.drawPile[0]], fill: true });
    expect(r.state.germanCards!.hand).toHaveLength(4);
  });
});

describe("Cards back to the hand (Soviet Intelligence, Q152)", () => {
  it("returns cards played to the hand, and refuses a card not played", () => {
    const s0 = started().state;
    const [a, b] = s0.germanCards!.hand;
    let s = engine.step(s0, { type: "PlayGermanCard", card: a }).state;
    s = engine.step(s, { type: "PlayGermanCard", card: b }).state;
    const r = engine.step(s, { type: "ReturnGermanCards", cards: [b, a] });
    expect(ofType(r.events, "GermanCardsReturned")[0].cards).toEqual([b, a]);
    const p = r.state.germanCards!;
    expect(p.hand.slice(-2)).toEqual([b, a]);
    expect([...p.primaryDiscard, ...p.supplementalDiscard]).toEqual([]);
    const notPlayed = s0.germanCards!.hand[2];
    expectMessage(refused(engine.step(s, { type: "ReturnGermanCards", cards: [notPlayed] }).events), "reject.germanCards.notDiscarded", { card: notPlayed });
    expectMessage(refused(engine.step(s, { type: "ReturnGermanCards", cards: [] }).events), "reject.germanCards.noneToReturn");
  });
});

describe("Card Preparation Phase (4.0 II)", () => {
  /** The piles at the end of turn 1: every card played, P41 and the two dealt supplementals discarded. */
  function endOfTurn1(): GameState {
    let state = started().state;
    while (state.germanCards!.hand.length) {
      state = engine.step(state, { type: "PlayGermanCard", card: state.germanCards!.hand[0] }).state;
      state = { ...state, germanCards: deck.refill(state).state.germanCards };
    }
    return state;
  }

  it("turn 2: 4 supplemental cards from the 6 available (example p10), the 3 played on turn 1 back afterwards", () => {
    const end1 = endOfTurn1();
    const playedSupplemental = end1.germanCards!.supplementalDiscard;
    expect(playedSupplemental).toHaveLength(3);
    const r = deck.prepare({ ...end1, turn: 2 }, "frozen");
    const p = r.state.germanCards!;
    const dealt = ofType(r.events, "GermanCardsDealt")[0];
    expect(dealt.entered.sort()).toEqual(["P24", "P27", "P28", "P43"]);
    expect(dealt.supplemental).toBe(4);
    // Draw pile and hand: 5 primary + 4 supplemental, none of turn 1's supplemental cards.
    const pile = [...p.hand, ...p.drawPile];
    expect(pile).toHaveLength(9);
    expect(pile.filter(primary)).toHaveLength(5);
    expect(pile.some((c) => playedSupplemental.includes(c))).toBe(false);
    expect(p.hand).toHaveLength(4);
    expect(p.available.sort()).toEqual([...playedSupplemental, ...end1.germanCards!.available, ...dealt.entered].filter((c) => !pile.includes(c)).sort());
    expect(p.primaryDiscard).toEqual([]);
    expect(p.supplementalDiscard).toEqual([]);
  });

  it("discards the cards never played, deals 4 supplementals in light mud and none in heavy mud (18.34)", () => {
    const s = started().state;
    const left = [...s.germanCards!.hand, ...s.germanCards!.drawPile];
    const turn8 = { ...s, turn: 8 };
    const light = deck.prepare(turn8, "lightMud");
    expect(ofType(light.events, "GermanCardsDealt")[0]).toMatchObject({ leftover: left, supplemental: 4 });
    expect(light.state.germanCards!.hand).toHaveLength(6);
    const heavy = deck.prepare(turn8, "heavyMud");
    const h = heavy.state.germanCards!;
    expect(h.hand).toEqual([]);
    expect(h.drawPile).toEqual([]);
    expect(h.primaryDiscard.sort()).toEqual(left.filter(primary).sort());
    expect(h.supplementalDiscard).toEqual([]);
    expect(h.available.sort()).toEqual([...s.germanCards!.available, ...left.filter((c) => !primary(c))].sort());
  });

  it("runs in Next turn, once the Soviet draw pile is empty", () => {
    const s = started().state;
    const r = engine.step({ ...s, sovietCards: { ...s.sovietCards!, drawPile: [] } }, { type: "NextTurn" });
    const dealt = ofType(r.events, "GermanCardsDealt")[0];
    expect(dealt.turn).toBe(2);
    expect(r.state.germanCards!.hand).toHaveLength(4);
  });
});

describe("Session and save (D19)", () => {
  it("keeps the option chosen during the set-up through Undo, a save and Start", () => {
    const session = new GameSession(engine);
    session.dispatch({ type: "SetUpTurn1" });
    session.chooseGermanCards();
    session.undo();
    expect(session.germanCards).toBe(true);
    session.dispatch({ type: "SetUpTurn1" });
    session.dispatch({ type: "ApplySetUpAdjustment", id: adjustments[0].id, roll: 1 });
    const app = { version: "0.4.0", commit: "test", modified: false };
    const setUpSave = makeSave(app, session.start, session.commandsSince(0), session.state, undefined, session.germanCardsChosen);
    expect(setUpSave.germanCards).toBe(true);
    session.dispatch({ type: "StartGame", seed: 99 });
    expect(session.state.germanCards?.hand).toHaveLength(4);
    // Chosen once: not again after Start.
    expect(session.germanCardsChosen).toBe(false);
    const parsed = parseSave(JSON.stringify(makeSave(app, session.start, session.commandsSince(0), session.state)));
    if ("error" in parsed) throw new Error(parsed.error.key);
    return replay(engine, parsed.save).then((r) => {
      expect(r.same).toBe(true);
      expect(sameState(r.state, session.state)).toBe(true);
    });
  });

  it("a new game forgets the option", () => {
    const session = new GameSession(engine);
    session.chooseGermanCards();
    session.restore(emptyState(), [], emptyState());
    expect(session.germanCards).toBe(false);
  });
});
