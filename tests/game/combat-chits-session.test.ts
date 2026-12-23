import { describe, expect, it } from "vitest";
import { parseGermanCards } from "../../src/core/german-cards";
import { parseSovietCards } from "../../src/core/soviet-cards";
import { parseUnits } from "../../src/core/units";
import { createEngine } from "../../src/engine/engine";
import { parseSetupAdjustments } from "../../src/engine/setup-adjustments";
import { emptyState, type GameState } from "../../src/engine/types";
import type { CalendarSpace } from "../../src/engine/victory";
import { makeSave, parseSave, replay, sameState } from "../../src/game/state/save-file";
import { GameSession } from "../../src/game/state/session";
import { json, realMap } from "../engine/real-map";

// Task 5.12 (D20): the combat chit cup chosen during the set-up (the secret options, Q157; taken
// back while the window is open, Q159), kept until Start and in the save of a set-up, like the
// German cards (D19); a chit drawn is never taken back: Undo stops after each draw (Q156).

const adjustments = parseSetupAdjustments(json("data/setup-adjustments.json")).adjustments;
const cards = parseSovietCards(json("data/soviet-cards.json"));
const units = parseUnits(json("data/units.json")).units;
const engine = createEngine({ units, ...realMap, cards, adjustments });
const app = { version: "0.4.0", commit: "test", modified: false };

describe("The option in the session and the save (D20)", () => {
  it("is kept from the set-up through Undo and a save, then Start fills the cup", async () => {
    const session = new GameSession(engine);
    session.dispatch({ type: "SetUpTurn1" });
    expect(session.combatChits).toBe(false);
    session.chooseCombatChits();
    expect(session.combatChits).toBe(true);
    expect(session.dirty).toBe(true);
    session.undo();
    expect(session.combatChits).toBe(true);
    session.dispatch({ type: "SetUpTurn1" });
    session.dispatch({ type: "ApplySetUpAdjustment", id: adjustments[0].id, roll: 1 });
    const setUpSave = makeSave(app, session.start, session.commandsSince(0), session.state, undefined, session.germanCardsChosen, session.combatChitsChosen);
    expect(setUpSave.combatChits).toBe(true);
    expect(setUpSave.germanCards).toBeUndefined();
    session.dispatch({ type: "StartGame", seed: 99 });
    expect(session.state.chitCup!.cup).toHaveLength(60);
    expect(session.state.germanCards).toBeUndefined();
    // Chosen once: not again after Start, nor in a save of the game started.
    expect(session.combatChitsChosen).toBe(false);
    const parsed = parseSave(JSON.stringify(makeSave(app, session.start, session.commandsSince(0), session.state, undefined, false, session.combatChitsChosen)));
    if ("error" in parsed) throw new Error(parsed.error.key);
    expect(parsed.save.combatChits).toBeUndefined();
    const r = await replay(engine, parsed.save);
    expect(r.same).toBe(true);
    expect(sameState(r.state, session.state)).toBe(true);
  });

  it("is not chosen after Start", () => {
    const session = new GameSession(engine);
    session.dispatch({ type: "SetUpTurn1" });
    session.dispatch({ type: "ApplySetUpAdjustment", id: adjustments[0].id, roll: 1 });
    session.dispatch({ type: "StartGame", seed: 99 });
    session.chooseCombatChits();
    expect(session.combatChits).toBe(false);
  });

  it("taken back before Start (Q159: the window is still open), it is not in the game", () => {
    const session = new GameSession(engine);
    session.dispatch({ type: "SetUpTurn1" });
    session.dispatch({ type: "ApplySetUpAdjustment", id: adjustments[0].id, roll: 1 });
    session.chooseCombatChits();
    session.withdrawCombatChits();
    expect(session.combatChits).toBe(false);
    expect(session.combatChitsChosen).toBe(false);
    session.chooseGermanCards();
    session.withdrawGermanCards();
    expect(session.germanCards).toBe(false);
    session.dispatch({ type: "StartGame", seed: 99 });
    expect(session.state.chitCup).toBeUndefined();
    expect(session.state.germanCards).toBeUndefined();
  });

  it("not taken back after Start", () => {
    const session = new GameSession(engine);
    session.dispatch({ type: "SetUpTurn1" });
    session.dispatch({ type: "ApplySetUpAdjustment", id: adjustments[0].id, roll: 1 });
    session.chooseCombatChits();
    session.dispatch({ type: "StartGame", seed: 99 });
    session.withdrawCombatChits();
    expect(session.combatChits).toBe(true);
    expect(session.state.chitCup!.cup).toHaveLength(60);
  });

  it("a loaded set-up brings it back; a new game forgets it", () => {
    const session = new GameSession(engine);
    session.restore(emptyState(), [], emptyState(), false, true);
    expect(session.combatChits).toBe(true);
    expect(session.dirty).toBe(false);
    session.restore(emptyState(), [], emptyState());
    expect(session.combatChits).toBe(false);
  });

  it("both options together", () => {
    const raw = json("data/calendar.json").turns as (CalendarSpace & { dates: string })[];
    const calendar: CalendarSpace[] = raw.map(({ turn, far, victory, defeat, germanHand, germanSupplemental }) => ({ turn, far, victory, defeat, germanHand, germanSupplemental }));
    const session = new GameSession(createEngine({ units, ...realMap, cards, adjustments, calendar, germanCards: parseGermanCards(json("data/german-cards.json")) }));
    session.dispatch({ type: "SetUpTurn1" });
    session.dispatch({ type: "ApplySetUpAdjustment", id: adjustments[0].id, roll: 1 });
    session.chooseGermanCards();
    session.chooseCombatChits();
    session.dispatch({ type: "StartGame", seed: 99 });
    expect(session.state.germanCards!.hand).toHaveLength(4);
    expect(session.state.chitCup!.cup).toHaveLength(60);
  });
});

describe("Undo stops after a draw from the cup (Q156)", () => {
  // The Soviet attack on 1802 of tests/engine/combat.test.ts, at step 3 (your tactics).
  const combatEngine = createEngine({ units, ...realMap, cards, calendar: [{ turn: 1, far: 0 }] });
  const setUp = combatEngine.step(emptyState(), { type: "SetUpTurn1" }).state;
  const start = (chits: boolean): GameState => ({
    ...setUp, started: true, sovietCards: { drawPile: ["e17", "e01", "e11", "e02", "e03"], removed: [], lastDrawn: [], seed: 7 },
    ...(chits ? { chitCup: { cup: [49, 50, 51, 52, 46, 45, 47, 1, 2, 3], aside: [], seed: 3 } } : {}),
  });

  function atTactics(chits: boolean) {
    const session = new GameSession(combatEngine);
    session.restore(start(chits), [], start(chits));
    session.dispatch({ type: "RunBotImpulse" });
    expect(session.state.combat?.stage).toBe("tactics");
    session.dispatch({ type: "CombatTactics", tactics: [] });
    expect(session.state.combat?.stage).toBe("chits");
    return session;
  }

  it("with the cup: the tactics that drew the chits are not undone", () => {
    const session = atTactics(true);
    expect(session.state.combat!.chitDraw!.ids.length).toBeGreaterThan(0);
    expect(session.canUndo()).toBe(false);
    session.dispatch({ type: "CombatChitsDrawn" });
    expect(session.canUndo()).toBe(true);
    session.undo();
    expect(session.state.combat?.stage).toBe("chits");
    expect(session.canUndo()).toBe(false);
  });

  it("without the cup: Undo as before", () => {
    const session = atTactics(false);
    expect(session.canUndo()).toBe(true);
  });
});
