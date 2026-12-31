import { describe, expect, it } from "vitest";
import { COMBAT_CHITS } from "../../src/core/combat-chits";
import { parseSovietCards } from "../../src/core/soviet-cards";
import { parseUnits } from "../../src/core/units";
import { chitHits, drawChits, newCup, refillCup, setAside } from "../../src/engine/chit-cup";
import { createEngine, type Engine } from "../../src/engine/engine";
import { parseSetupAdjustments } from "../../src/engine/setup-adjustments";
import type { CalendarSpace } from "../../src/engine/victory";
import { emptyState, type ChitCup, type Command, type GameEvent, type GameState } from "../../src/engine/types";
import { expectMessage } from "../i18n/expect-message";
import { play } from "./combat-helpers";
import { json, realMap } from "./real-map";
import { ger as ger1, position, sov as sov1, world } from "./synthetic-world";

// Task 5.12 (D20): the combat chit cup, a secret option. The app draws the chits at random from
// the cup (2.22, 12.4: the maximum in a Soviet attack; the required ones, then the additional
// ones declared, in a German attack, Q153), reads them (12.41) and counts their hits (12.5,
// Q154). 12.42: the chits drawn stay out; a dark chit returns those of the earlier combats; the
// end of the turn returns them all (4.0 V). A chit drawn is never taken back (Q156).

const of = <T extends GameEvent["type"]>(events: GameEvent[], type: T) => events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
const rejected = (r: { events: GameEvent[] }) => of(r.events, "CommandRejected")[0]?.reason;
const cupOf = (chits: number[], aside: number[] = []): ChitCup => ({ cup: chits, aside, seed: 11 });
const DARK = COMBAT_CHITS.filter((c) => c.dark).map((c) => c.id);

/** Plays commands one after the other; a refusal fails the test. */
function run(engine: Engine, state: GameState, commands: Command[]) {
  const events: GameEvent[] = [];
  for (const c of commands) {
    const r = play(engine, state, c);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}

describe("The cup (2.22, 12.42)", () => {
  it("holds the sixty chits at Start, its seed drawn from the game's", () => {
    const cup = newCup(5);
    expect(cup.cup).toEqual(COMBAT_CHITS.map((c) => c.id).sort((a, b) => a - b));
    expect(cup.cup).toHaveLength(60);
    expect(cup.aside).toEqual([]);
    expect(newCup(5)).toEqual(cup);
    expect(newCup(6).seed).not.toBe(cup.seed);
  });

  it("draws chits at random, each once; the same cup draws the same chits", () => {
    const cup = newCup(1);
    const d = drawChits({ ...cup, cup: cup.cup.filter((id) => !DARK.includes(id)) }, 8);
    expect(d.chits).toHaveLength(8);
    expect(new Set(d.chits).size).toBe(8);
    expect(d.cup.cup).toHaveLength(57 - 8);
    expect(d.chits.every((id) => !d.cup.cup.includes(id))).toBe(true);
    expect(d.replenished).toEqual([]);
    expect(drawChits({ ...cup, cup: cup.cup.filter((id) => !DARK.includes(id)) }, 8).chits).toEqual(d.chits);
  });

  it("a dark chit returns the chits set aside after earlier combats at once (12.42)", () => {
    const d = drawChits(cupOf([48], [1, 2, 3]), 1);
    expect(d.chits).toEqual([48]);
    expect(d.replenished).toEqual([{ chit: 48, returned: 3 }]);
    expect(d.cup.cup).toEqual([1, 2, 3]);
    expect(d.cup.aside).toEqual([]);
  });

  it("after a combat its chits are set aside, or go back to the cup when a dark chit was drawn (12.42)", () => {
    expect(setAside(cupOf([10], [1]), [4, 5], false)).toMatchObject({ cup: [10], aside: [1, 4, 5] });
    expect(setAside(cupOf([10], [1]), [48, 5], true)).toMatchObject({ cup: [5, 10, 48], aside: [1] });
  });

  it("the end of the turn returns every chit (4.0 V)", () => {
    const r = refillCup(cupOf([1, 2], [3, 4, 5]));
    expect(r.cup.cup).toHaveLength(60);
    expect(r.cup.aside).toEqual([]);
    expect(r.returned).toBe(58);
  });

  it("hits by nationality: A and D by the side attacking, G and S whoever attacks (12.5)", () => {
    expect(chitHits({ attacker: 1, defender: 2 }, true)).toEqual({ german: 1, soviet: 2 });
    expect(chitHits({ attacker: 1, defender: 2 }, false)).toEqual({ german: 2, soviet: 1 });
    expect(chitHits({ german: -1, soviet: 1 }, false)).toEqual({ german: -1, soviet: 1 });
    expect(chitHits({ attacker: -1, defender: 2 }, true)).toEqual({ german: -1, soviet: 2 });
  });
});

// Synthetic world (tests/engine/synthetic-world.ts): every hex clear; around 0505: 0506 west,
// 0405 and 0605 north-west and south-west.
const back = { backFace: { combatValue: 1, selector: "20", movementValue: 4, steps: 1 } };
const ger = (id: string) => ger1(id, 3, { ...back, germanArmy: "1Pz" });
const sov = (id: string, steps: 1 | 2) => sov1(id, "10", steps === 1 ? { steps: 1 } : back);

describe("A German attack with the cup (12.4, 12.41, Q153, Q154, Q156)", () => {
  const engine = world({ units: [ger("g1"), ger("g2"), ger("g3"), sov("s2", 2), sov("s1", 1)] });
  /** A started game with the cup; no Soviet card left for the defense. */
  const game = (at: Record<string, string>, chitCup: ChitCup) =>
    position({ at, extra: { sovietCards: { drawPile: [], removed: [], lastDrawn: [], seed: 7 }, chitCup } });
  const three = { g1: "0506", g2: "0405", g3: "0605", s2: "0505" };

  it("step 4 opens: the required chits drawn; then the additional ones declared, all at once", () => {
    const r = run(engine, game(three, cupOf([49, 51, 52])), [
      { type: "DeclareAttack", target: "0505", attackers: ["g1", "g2", "g3"] }, { type: "CombatTactics", tactics: [] },
    ]);
    // s2 has two steps: two chits required; three attackers of two steps: three at most (12.4).
    expect(r.state.combat).toMatchObject({ stage: "chits", chits: { min: 2, max: 3 } });
    expect(r.state.combat!.chitDraw!.ids).toHaveLength(2);
    expect(r.state.combat!.chitDraw!.required).toBe(2);
    expect(of(r.events, "ChitsDrawnFromCup")).toEqual([{ type: "ChitsDrawnFromCup", target: "0505", chits: r.state.combat!.chitDraw!.ids }]);
    expect(r.state.chitCup!.cup).toHaveLength(1);
    const more = play(engine, r.state, { type: "CombatChitsDrawn", chits: 3 });
    expect(more.state.combat).toMatchObject({ stage: "hits", drawn: 3 });
    expect([...more.state.combat!.chitDraw!.ids].sort()).toEqual([49, 51, 52]);
    expect(of(more.events, "ChitsDrawnFromCup")).toHaveLength(1);
    expect(of(more.events, "ChitsDrawnFromCup")[0]).toMatchObject({ extra: true, chits: [more.state.combat!.chitDraw!.ids[2]] });
    expect(more.state.chitCup!.cup).toEqual([]);
  });

  it("stopping at the required chits draws nothing more", () => {
    const r = run(engine, game(three, cupOf([49, 51, 52])), [
      { type: "DeclareAttack", target: "0505", attackers: ["g1", "g2", "g3"] }, { type: "CombatTactics", tactics: [] },
      { type: "CombatChitsDrawn", chits: 2 },
    ]);
    expect(r.state.combat!.chitDraw!.ids).toHaveLength(2);
    expect(of(r.events, "ChitsDrawnFromCup")).toHaveLength(1);
    expect(r.state.chitCup!.cup).toHaveLength(1);
  });

  it("step 5: the hits of the faces kept, counted by the app; other hits refused (12.41, 12.5)", () => {
    const r = run(engine, game(three, cupOf([49, 51, 52])), [
      { type: "DeclareAttack", target: "0505", attackers: ["g1", "g2", "g3"] }, { type: "CombatTactics", tactics: [] },
      { type: "CombatChitsDrawn", chits: 3 },
    ]);
    // Clear terrain: 49 Clear D1, 51 Clear A1, 52 Clear broken A1 D1 (their backs).
    const v = engine.combat.view(r.state)!.chitDraw!;
    expect(v.chits.map((x) => [x.id, x.kept, x.german, x.soviet]).sort()).toEqual([[49, "back", 0, 1], [51, "back", 1, 0], [52, "back", 1, 1]]);
    expect([v.german, v.soviet]).toEqual([2, 2]);
    expect(v.chits.filter((x) => x.extra)).toHaveLength(1);
    const wrong = engine.step(r.state, { type: "CombatHits", german: 0, soviet: 2 });
    expectMessage(rejected(wrong), "reject.combat.chitHitsFixed", { german: 2, soviet: 2 });
    const ok = play(engine, r.state, { type: "CombatHits", german: 2, soviet: 2 });
    expect(ok.state.combat!.chitHits).toEqual({ german: 2, soviet: 2 });
    expect(ok.state.combat!.chitDraw!.kept).toEqual(["back", "back", "back"]);
  });

  it("no Cancel attack once a chit is drawn (Q156)", () => {
    const declared = play(engine, game(three, cupOf([49, 51, 52])), { type: "DeclareAttack", target: "0505", attackers: ["g1", "g2", "g3"] }).state;
    expect(rejected(engine.step(declared, { type: "CancelAttack" }))).toBeUndefined();
    const drawn = play(engine, declared, { type: "CombatTactics", tactics: [] }).state;
    expectMessage(rejected(engine.step(drawn, { type: "CancelAttack" })), "reject.attack.chitsDrawn");
  });

  it("a chit naming your card's Command Value: the value asked at step 5 (12.41)", () => {
    const r = run(engine, game({ g1: "0506", s1: "0505" }, cupOf([58])), [
      { type: "DeclareAttack", target: "0505", attackers: ["g1"] }, { type: "CombatTactics", tactics: [] }, { type: "CombatChitsDrawn", chits: 1 },
    ]);
    const v = engine.combat.view(r.state)!;
    expect(v.needsCommandValue).toBe(true);
    expect(v.chitDraw!.chits[0]).toMatchObject({ id: 58, kept: "unknown", german: 0, soviet: 0 });
    expectMessage(rejected(engine.step(r.state, { type: "CombatHits", german: 0, soviet: 0 })), "reject.combat.chitCommandValue");
    // 58: Attacker command 3, 4 or 5 (front, D1); Attacker command 1 (back, A1).
    expect(engine.combat.view(r.state, { commandValue: 4 })!.chitDraw!.chits[0]).toMatchObject({ kept: "front", soviet: 1 });
    expect(engine.combat.view(r.state, { commandValue: 1 })!.chitDraw!.chits[0]).toMatchObject({ kept: "back", german: 1 });
    expect(engine.combat.view(r.state, { commandValue: 2 })!.chitDraw!.chits[0]).toMatchObject({ kept: "none" });
    const ok = play(engine, r.state, { type: "CombatHits", german: 0, soviet: 1, commandValue: 4 });
    expect(ok.state.combat!.chitDraw).toMatchObject({ kept: ["front"], commandValue: 4 });
  });

  it("a dark chit: the chits set aside back at once, the combat's own once it is over (12.42)", () => {
    const r = run(engine, game({ g1: "0506", s1: "0505" }, cupOf([48], [1, 2, 3])), [
      { type: "DeclareAttack", target: "0505", attackers: ["g1"] }, { type: "CombatTactics", tactics: [] },
    ]);
    expect(of(r.events, "ChitCupReplenished")).toEqual([{ type: "ChitCupReplenished", chit: 48, returned: 3 }]);
    expect(r.state.chitCup).toMatchObject({ cup: [1, 2, 3], aside: [] });
    expect(r.state.combat!.chitDraw!.replenished).toBe(true);
    // 48 in clear terrain, the defender supplied: neither side applies, no hits.
    const end = run(engine, r.state, [{ type: "CombatChitsDrawn", chits: 1 }, { type: "CombatHits", german: 0, soviet: 0 }, { type: "FinishCombat" }]);
    expect(end.state.combat).toBeUndefined();
    expect(end.state.chitCup).toMatchObject({ cup: [1, 2, 3, 48], aside: [] });
  });

  it("after the combat its chits are set aside until a dark chit or the end of the turn (12.42)", () => {
    // 44: Woods broken (front), Dispersed unsupplied (back): neither in clear terrain, no hits.
    const r = run(engine, game({ g1: "0506", s1: "0505" }, cupOf([44], [7])), [
      { type: "DeclareAttack", target: "0505", attackers: ["g1"] }, { type: "CombatTactics", tactics: [] },
      { type: "CombatChitsDrawn", chits: 1 }, { type: "CombatHits", german: 0, soviet: 0 },
    ]);
    expect(r.state.combat!.stage).toBe("advance");
    expect(r.state.chitCup).toMatchObject({ cup: [], aside: [7] });
    const end = play(engine, r.state, { type: "FinishCombat" });
    expect(of(end.events, "CombatEnded")).toHaveLength(1);
    expect(end.state.chitCup).toMatchObject({ cup: [], aside: [7, 44] });
  });

  it("without the option nothing is drawn", () => {
    const s = position({ at: three, extra: { sovietCards: { drawPile: [], removed: [], lastDrawn: [], seed: 7 } } });
    const r = run(engine, s, [{ type: "DeclareAttack", target: "0505", attackers: ["g1", "g2", "g3"] }, { type: "CombatTactics", tactics: [] }]);
    expect(r.state.combat!.chitDraw).toBeUndefined();
    expect(r.state.chitCup).toBeUndefined();
    expect(of(r.events, "ChitsDrawnFromCup")).toEqual([]);
    expect(engine.combat.view(r.state)!.chitDraw).toBeUndefined();
  });
});

describe("A Soviet attack with the cup: the maximum drawn when step 4 opens (12.4)", () => {
  const cards = parseSovietCards(json("data/soviet-cards.json"));
  const engine = createEngine({ units: parseUnits(json("data/units.json")).units, ...realMap, cards, calendar: [{ turn: 1, far: 0 }] });
  const setUp = engine.step(emptyState(), { type: "SetUpTurn1" }).state;
  // The attack on 1802 of tests/engine/combat.test.ts: a city.
  const pile = { drawPile: ["e17", "e01", "e11", "e02", "e03"], removed: [], lastDrawn: [], seed: 7 };
  // City faces, German hits and Soviet hits: 49, 50, 51, 52 D−1 (no P), 46 D−1 with P, 45 D−2 with P,
  // 47 A1 D−1 with P; their backs need clear, town, woods or broken terrain.
  const CITY: [number, number, number][] = [[49, -1, 0], [50, -1, 0], [51, -1, 0], [52, -1, 0], [46, -1, 0], [45, -2, 0], [47, -1, 1]];

  it("draws the maximum, reads the city faces and counts the German hits", () => {
    const probe = engine.step({ ...setUp, started: true, sovietCards: pile }, { type: "RunBotImpulse" }).state;
    const n = engine.combat.view(play(engine, probe, { type: "CombatTactics", tactics: [] }).state)!.chits.draw;
    expect(n).toBeLessThanOrEqual(CITY.length);
    const chits = CITY.slice(0, n).map(([id]) => id);
    const paused = engine.step({ ...setUp, started: true, sovietCards: pile, chitCup: cupOf(chits) }, { type: "RunBotImpulse" }).state;
    expect(paused.combat).toMatchObject({ kind: "sovietAttack", stage: "tactics", target: "1802" });
    expect(paused.combat!.chitDraw).toBeUndefined();
    const r = play(engine, paused, { type: "CombatTactics", tactics: [] });
    expect(r.state.combat!.chitDraw!.ids).toHaveLength(n);
    expect(r.state.chitCup!.cup).toEqual([]);
    const v = engine.combat.view(r.state)!.chitDraw!;
    expect(v.chits.every((x) => x.kept === "front")).toBe(true);
    const german = CITY.slice(0, n).reduce((sum, x) => sum + x[1], 0), soviet = CITY.slice(0, n).reduce((sum, x) => sum + x[2], 0);
    expect([v.german, v.soviet]).toEqual([german, soviet]);
    const hits = run(engine, r.state, [{ type: "CombatChitsDrawn" }, { type: "CombatHits", german, soviet }]);
    expect(hits.state.combat!.chitHits).toEqual({ german, soviet });
  });
});

describe("Start and the end of the turn (D20, 4.0 V)", () => {
  const adjustments = parseSetupAdjustments(json("data/setup-adjustments.json")).adjustments;
  const raw = json("data/calendar.json").turns as (CalendarSpace & { dates: string })[];
  const calendar: CalendarSpace[] = raw.map(({ turn, far, victory, defeat, germanHand, germanSupplemental }) => ({ turn, far, victory, defeat, germanHand, germanSupplemental }));
  const engine = createEngine({
    units: parseUnits(json("data/units.json")).units, ...realMap, cards: parseSovietCards(json("data/soviet-cards.json")), adjustments, calendar,
  });
  const started = (combatChits: boolean) => {
    let state = emptyState();
    for (const c of [{ type: "SetUpTurn1" }, { type: "ApplySetUpAdjustment", id: adjustments[0].id, roll: 1 }] as const) state = engine.step(state, c).state;
    return engine.step(state, { type: "StartGame", seed: 4242, combatChits });
  };

  it("Start fills the cup when the option is chosen, and only then", () => {
    const r = started(true);
    expect(r.state.chitCup!.cup).toHaveLength(60);
    expect(of(r.events, "ChitCupReady")).toEqual([{ type: "ChitCupReady", chits: 60 }]);
    expect(started(false).state.chitCup).toBeUndefined();
  });

  it("Next turn returns every chit to the cup", () => {
    const s = started(true).state;
    const r = engine.step({ ...s, sovietCards: { ...s.sovietCards!, drawPile: [] }, chitCup: { ...s.chitCup!, cup: s.chitCup!.cup.slice(5), aside: [1, 2, 3] } }, { type: "NextTurn" });
    expect(rejected(r)).toBeUndefined();
    expect(r.state.chitCup!.cup).toHaveLength(60);
    expect(r.state.chitCup!.aside).toEqual([]);
    expect(of(r.events, "ChitCupReplenished")).toEqual([{ type: "ChitCupReplenished", returned: 5 }]);
  });
});

// German Intelligence with the cup (task 5.16, Q187-Q189): "After all combat chits are drawn and
// revealed in the combat, remove one chit of your choice before applying results. You may also,
// at your option, replace the removed chit with another chit drawn from the cup." Q187: a chit
// kept only, and the removal is owed; Q188: the chit removed is set aside with the others.
describe("German Intelligence with the cup: one chit kept removed, another drawn or not (Q187, Q188)", () => {
  const engine = world({ units: [ger("g1"), ger("g2"), ger("g3"), sov("s2", 2), sov("s1", 1)] });
  const game = (at: Record<string, string>, chitCup: ChitCup, pile: string[] = []) =>
    position({ at, extra: { sovietCards: { drawPile: pile, removed: [], lastDrawn: [], seed: 7 }, chitCup } });
  const three = { g1: "0506", g2: "0405", g3: "0605", s2: "0505" };
  const intelligence: Command = { type: "CombatTactics", tactics: ["german-intelligence"] };
  const declare = (attackers: string[]): Command => ({ type: "DeclareAttack", target: "0505", attackers });

  it("refused until all the chits are drawn; then a chit kept removed, its hits gone; the hits wait for it", () => {
    // Clear terrain: 49 D1, 51 A1, 52 A1 D1 (their backs); 44 set aside (woods or broken; dispersed or unsupplied).
    const r = run(engine, game(three, cupOf([49, 51, 52, 44])), [declare(["g1", "g2", "g3"]), intelligence]);
    // Three attackers of two steps and the tactic: four chits at most (12.4).
    expect(r.state.combat!.chits).toEqual({ min: 2, max: 4 });
    const early = engine.combat.view(r.state)!.chitDraw!;
    expect(early.intelligence).toBe("later");
    expectMessage(early.chits[0].remove!, "reject.chitRemove.drawFirst");
    expectMessage(rejected(engine.step(r.state, { type: "RemoveChit", chit: early.chits[0].id, redraw: false })), "reject.chitRemove.drawFirst");

    const all = play(engine, r.state, { type: "CombatChitsDrawn", chits: 4 }).state;
    const v = engine.combat.view(all)!.chitDraw!;
    expect(v.intelligence).toBe("owed");
    expect([v.german, v.soviet]).toEqual([2, 2]);
    expect(v.chits.find((x) => x.id === 51)!.remove).toBeNull();
    expectMessage(v.chits.find((x) => x.id === 44)!.remove!, "reject.chitRemove.notKept", { chit: 44 });
    expectMessage(rejected(engine.step(all, { type: "CombatHits", german: 2, soviet: 2 })), "reject.chitRemove.owed");
    expectMessage(rejected(engine.step(all, { type: "RemoveChit", chit: 44, redraw: false })), "reject.chitRemove.notKept", { chit: 44 });
    expectMessage(rejected(engine.step(all, { type: "RemoveChit", chit: 7, redraw: false })), "reject.chitRemove.unknown", { chit: 7 });

    const removed = play(engine, all, { type: "RemoveChit", chit: 51, redraw: false });
    expect(of(removed.events, "ChitRemoved")).toEqual([{ type: "ChitRemoved", target: "0505", chit: 51, redraw: false }]);
    // Nothing drawn: Undo may take the removal back (Q156 stops it after a draw only).
    expect(of(removed.events, "ChitsDrawnFromCup")).toEqual([]);
    const w = engine.combat.view(removed.state)!.chitDraw!;
    expect(w.intelligence).toBe("done");
    expect(w.chits.find((x) => x.id === 51)).toMatchObject({ removed: true, kept: "back", german: 0, soviet: 0 });
    expect(w.chits.every((x) => x.remove === undefined)).toBe(true);
    expect([w.german, w.soviet]).toEqual([1, 2]);
    expectMessage(rejected(engine.step(removed.state, { type: "RemoveChit", chit: 49, redraw: false })), "reject.chitRemove.once", { chit: 51 });
    expectMessage(rejected(engine.step(removed.state, { type: "CombatHits", german: 2, soviet: 2 })), "reject.combat.chitHitsFixed", { german: 1, soviet: 2 });
    expect(play(engine, removed.state, { type: "CombatHits", german: 1, soviet: 2 }).state.combat!.chitHits).toEqual({ german: 1, soviet: 2 });
  });

  it("the chit removed is set aside with the others once the combat is over (Q188, 12.42)", () => {
    // One attacker and the tactic: two chits; 49 (D1) kept, 44 set aside.
    const r = run(engine, game({ g1: "0506", s1: "0505" }, cupOf([49, 44], [7])), [
      declare(["g1"]), intelligence, { type: "CombatChitsDrawn", chits: 2 }, { type: "RemoveChit", chit: 49, redraw: false },
    ]);
    const end = run(engine, r.state, [{ type: "CombatHits", german: 0, soviet: 0 }, { type: "FinishCombat" }]);
    expect(end.state.combat).toBeUndefined();
    expect(end.state.chitCup!.cup).toEqual([]);
    expect([...end.state.chitCup!.aside].sort((a, b) => a - b)).toEqual([7, 44, 49]);
  });

  it("Remove and redraw: another chit drawn from the cup in its place, read like the others", () => {
    const r = run(engine, game({ g1: "0506", s1: "0505" }, cupOf([49, 44])), [declare(["g1"]), intelligence, { type: "CombatChitsDrawn", chits: 2 }]);
    const s = { ...r.state, chitCup: { ...r.state.chitCup!, cup: [50] } };
    const x = play(engine, s, { type: "RemoveChit", chit: 49, redraw: true });
    expect(of(x.events, "ChitRemoved")).toEqual([{ type: "ChitRemoved", target: "0505", chit: 49, redraw: true }]);
    // A draw: Undo stops there (Q156).
    expect(of(x.events, "ChitsDrawnFromCup")).toEqual([{ type: "ChitsDrawnFromCup", target: "0505", chits: [50], replacement: true }]);
    expect(x.state.combat!.chitDraw).toMatchObject({ removed: 49, replacement: 50 });
    expect(x.state.chitCup!.cup).toEqual([]);
    const v = engine.combat.view(x.state)!.chitDraw!;
    // 50: Clear D1 (its back), like 49.
    expect(v.chits.find((c) => c.id === 50)).toMatchObject({ kept: "back", soviet: 1, replacement: true, extra: false, removed: false });
    expect([v.german, v.soviet]).toEqual([0, 1]);
    expect(play(engine, x.state, { type: "CombatHits", german: 0, soviet: 1 }).state.combat!.chitHits).toEqual({ german: 0, soviet: 1 });
  });

  it("a dark chit drawn in its place returns the chits set aside (12.42)", () => {
    const r = run(engine, game({ g1: "0506", s1: "0505" }, cupOf([49, 44], [1, 2])), [declare(["g1"]), intelligence, { type: "CombatChitsDrawn", chits: 2 }]);
    const x = play(engine, { ...r.state, chitCup: { ...r.state.chitCup!, cup: [48] } }, { type: "RemoveChit", chit: 49, redraw: true });
    expect(of(x.events, "ChitCupReplenished")).toEqual([{ type: "ChitCupReplenished", chit: 48, returned: 2 }]);
    expect(x.state.chitCup).toMatchObject({ cup: [1, 2], aside: [] });
    expect(x.state.combat!.chitDraw!.replenished).toBe(true);
  });

  it("no chit kept: nothing to remove, the hits go in", () => {
    const r = run(engine, game({ g1: "0506", s1: "0505" }, cupOf([44, 48])), [declare(["g1"]), intelligence, { type: "CombatChitsDrawn", chits: 2 }]);
    expect(engine.combat.view(r.state)!.chitDraw!.intelligence).toBe("nothing");
    expect(rejected(engine.step(r.state, { type: "CombatHits", german: 0, soviet: 0 }))).toBeUndefined();
  });

  it("refused without the tactic, and when Soviet Intelligence cancels it (Q63)", () => {
    const plain = run(engine, game({ g1: "0506", s1: "0505" }, cupOf([49, 44])), [declare(["g1"]), { type: "CombatTactics", tactics: [] }, { type: "CombatChitsDrawn", chits: 1 }]);
    expect(engine.combat.view(plain.state)!.chitDraw!.intelligence).toBeUndefined();
    expectMessage(rejected(engine.step(plain.state, { type: "RemoveChit", chit: plain.state.combat!.chitDraw!.ids[0], redraw: false })), "reject.chitRemove.noIntelligence");
    // E04 drawn for the Soviet defense: Intelligence; four chits at most with the tactic, not weak (12.39).
    const r = run(engine, game(three, cupOf([49, 51, 52]), ["e04", "e01", "e02", "e03"]), [declare(["g1", "g2", "g3"]), intelligence, { type: "CombatChitsDrawn", chits: 2 }]);
    expect(r.state.combat!.tactics[0]).toMatchObject({ name: "Intelligence", applies: true, cancelled: ["german-intelligence"] });
    expect(engine.combat.view(r.state, { commandValue: 3 })!.chitDraw!.intelligence).toBeUndefined();
    expectMessage(rejected(engine.step(r.state, { type: "RemoveChit", chit: r.state.combat!.chitDraw!.ids[0], redraw: false })), "combat.german.no.intelligence");
  });

  it("without the cup: refused, you remove the chit on the table", () => {
    const s = position({ at: { g1: "0506", s1: "0505" }, extra: { sovietCards: { drawPile: [], removed: [], lastDrawn: [], seed: 7 } } });
    const r = run(engine, s, [declare(["g1"]), intelligence, { type: "CombatChitsDrawn", chits: 2 }]);
    expectMessage(rejected(engine.step(r.state, { type: "RemoveChit", chit: 49, redraw: false })), "reject.chitRemove.noCup");
  });
});

describe("German Intelligence in defense, with the cup: the chit removed as soon as the Soviet chits are drawn (Q187)", () => {
  const cards = parseSovietCards(json("data/soviet-cards.json"));
  const engine = createEngine({ units: parseUnits(json("data/units.json")).units, ...realMap, cards, calendar: [{ turn: 1, far: 0 }] });
  const setUp = engine.step(emptyState(), { type: "SetUpTurn1" }).state;
  const pile = { drawPile: ["e17", "e01", "e11", "e02", "e03"], removed: [], lastDrawn: [], seed: 7 };
  // The attack on 1802 (a city): the city faces, German and Soviet hits (see above).
  const CITY: [number, number, number][] = [[49, -1, 0], [50, -1, 0], [51, -1, 0], [52, -1, 0], [46, -1, 0], [45, -2, 0], [47, -1, 1]];

  it("step 4 or 5: a chit kept removed, the hits counted without it", () => {
    const probe = engine.step({ ...setUp, started: true, sovietCards: pile }, { type: "RunBotImpulse" }).state;
    const n = engine.combat.view(play(engine, probe, { type: "CombatTactics", tactics: ["german-intelligence"] }).state)!.chits.draw;
    const chits = CITY.slice(0, n);
    const paused = engine.step({ ...setUp, started: true, sovietCards: pile, chitCup: cupOf(chits.map(([id]) => id)) }, { type: "RunBotImpulse" }).state;
    const r = play(engine, paused, { type: "CombatTactics", tactics: ["german-intelligence"] });
    expect(r.state.combat!.stage).toBe("chits");
    expect(engine.combat.view(r.state)!.chitDraw!.intelligence).toBe("owed");
    // 47: A1 D−1, one Soviet hit and one German hit less.
    const x = play(engine, r.state, { type: "RemoveChit", chit: 47, redraw: false });
    const rest = chits.filter(([id]) => id !== 47);
    const german = rest.reduce((sum, c) => sum + c[1], 0), soviet = rest.reduce((sum, c) => sum + c[2], 0);
    const v = engine.combat.view(x.state)!.chitDraw!;
    expect([v.german, v.soviet]).toEqual([german, soviet]);
    const hits = run(engine, x.state, [{ type: "CombatChitsDrawn" }, { type: "CombatHits", german, soviet }]);
    expect(hits.state.combat!.chitHits).toEqual({ german, soviet });
  });
});
