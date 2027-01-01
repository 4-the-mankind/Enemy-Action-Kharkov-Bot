import { describe, expect, it } from "vitest";
import type { Engine } from "../../src/engine/engine";
import type { Command, GameEvent, GameState } from "../../src/engine/types";
import { msg } from "../../src/i18n/message";
import { expectMessage } from "../i18n/expect-message";
import { ger, position, sov, world } from "./synthetic-world";

// The German impulse entered by the player (task 5.1): German moves checked by the movement
// rules (Q59: 10.0-10.7, 11.1, Alt + drag places freely) and a German attack declared (12.0
// German combat sequence step 1, 12.1). Synthetic world: German map edge (supply) along row
// 10, Soviet edge along row 01; 0505 has 0504 east, 0506 west, 0404/0604, 0405/0605 around it.

const rejected = (r: { events: GameEvent[] }) => (r.events[0] as Extract<GameEvent, { type: "CommandRejected" }>).reason;

/** Every state the engine gets is frozen: a command that changed it in place would throw (undo, D12). */
function freeze<T>(o: T): T {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) freeze(v);
  }
  return o;
}
const step = (engine: Engine, state: GameState, command: Command) => engine.step(freeze(state), command);

describe("German moves of the player (Q59)", () => {
  const engine = world({
    units: [ger("g"), ger("m", 5, { type: "mechanized", movementValue: 6 }), ger("slow", 3, { movementValue: 1 }), ger("res", 3), sov("s", "10")],
  });

  it("accepts a hex within the unit's MPs and refuses one beyond, with what it needs", () => {
    const s = position({ at: { g: "0508", s: "0502" }, turn: 1 });
    expect(step(engine, s, { type: "MoveUnits", units: ["g"], to: "0504" }).state.units.g.at).toBe("0504");
    const far = step(engine, s, { type: "MoveUnits", units: ["g"], to: "0503" });
    expect(far.state).toBe(s);
    expectMessage(rejected(far), "reject.move.tooFar", { unit: "g", hex: "0503", cost: 5, mp: 4 });
    expectMessage(engine.whyNotDrop(s, ["g"], "0503"), "reject.move.tooFar", { unit: "g", hex: "0503", cost: 5, mp: 4 });
  });

  it("uses strategic movement (10.6) where only it gets there, from turn 2", () => {
    const s = position({ at: { g: "0510", s: "0502" }, turn: 2 });
    expect(engine.germanMoves.reach(s, "g").hexes.get("0506")).toEqual({ cost: 4, allowance: 4, strategic: false });
    expect(engine.germanMoves.reach(s, "g").hexes.get("0505")).toEqual({ cost: 5, allowance: 6, strategic: true });
    expect(step(engine, s, { type: "MoveUnits", units: ["g"], to: "0505" }).state.units.g.at).toBe("0505");
    // Turn 1: no strategic movement.
    expectMessage(engine.whyNotDrop({ ...s, turn: 1 }, ["g"], "0505"), "reject.move.tooFar", { unit: "g", hex: "0505", cost: 5, mp: 4 });
  });

  it("never enters an enemy-occupied hex, even placed freely (10.1)", () => {
    const s = position({ at: { g: "0504", s: "0503" } });
    expectMessage(rejected(step(engine, s, { type: "MoveUnits", units: ["g"], to: "0503", free: true })), "reject.move.enemyHex", { hex: "0503" });
    expectMessage(engine.whyNotMove(s, ["s"], "0504"), "reject.move.enemyHex", { hex: "0504" });
  });

  it("ends a move only where the unit can trace supply (10.5), unless it cannot reach such a hex", () => {
    // From 0503 the German edge is seven hexes away: supplied; from 0502, eight: not.
    const s = position({ at: { m: "0503", slow: "0501", s: "0909" }, turn: 1 });
    expect(engine.germanMoves.reach(s, "m").unsupplied.has("0502")).toBe(true);
    expectMessage(rejected(step(engine, s, { type: "MoveUnits", units: ["m"], to: "0502" })), "reject.move.noSupply", { unit: "m", hex: "0502" });
    // 1 MP from 0501 (turn 1: no strategic movement): no hex it reaches traces supply, so the limit does not bind it.
    expect(step(engine, s, { type: "MoveUnits", units: ["slow"], to: "0502" }).state.units.slow.at).toBe("0502");
  });

  it("explains a dispersed or isolated unit that cannot move", () => {
    const s = position({ at: { g: "0508", m: "0608", s: "0502" }, dispersed: ["g"], supply: { m: "isolated" } });
    expectMessage(engine.whyNotDrop(s, ["g"], "0507"), "reject.move.dispersed", { unit: "g" });
    expectMessage(engine.whyNotDrop(s, ["m"], "0607"), "reject.move.isolatedMech", { unit: "m" });
  });

  it("places units freely with Alt (corrections): no movement rule, the event says so", () => {
    const s = position({ at: { g: "0508", s: "0502" }, dispersed: ["g"] });
    expect(engine.whyNotDrop(s, ["g"], "0503", true)).toBeNull();
    const r = step(engine, s, { type: "MoveUnits", units: ["g"], to: "0503", free: true });
    expect(r.events).toEqual([{ type: "UnitsMoved", units: ["g"], from: ["0508"], to: "0503", free: true }]);
  });

  it("does not check Soviet units moved by the player; German reserves follow the deployment rules (7.1)", () => {
    const s = position({ at: { g: "0508", s: "0502", res: "reserve" } });
    expect(step(engine, s, { type: "MoveUnits", units: ["s"], to: "0909" }).state.units.s.at).toBe("0909");
    expect(engine.germanMoves.checked(s, ["res"])).toBe(false);
    expect(step(engine, s, { type: "MoveUnits", units: ["res"], to: "0510" }).state.units.res.at).toBe("0510");
    expect(step(engine, s, { type: "MoveUnits", units: ["res"], to: "0102" }).state.units.res.at).toBe("reserve");
  });
});

describe("German attack declared (12.0 German combat sequence step 1, 12.1)", () => {
  const engine = world({
    units: [ger("g1", 4), ger("g2", 3), ger("far", 3), ger("arm", 5, { type: "mechanized", movementValue: 6 }), sov("s", "10"), sov("t", "11")],
    hexes: { "0404": { terrain: "marsh" } },
    sides: { "0505-0605": { river: "dnieprBlocked" } },
  });
  const at = { g1: "0506", g2: "0504", far: "0508", arm: "0404", s: "0505", t: "0505" };

  it("opens the combat sheet on its step 2, with the strengths of 12.41", () => {
    const s = position({ at });
    const r = step(engine, s, { type: "DeclareAttack", target: "0505", attackers: ["g2", "g1", "arm"] });
    expect(r.state.combat).toMatchObject({
      kind: "germanAttack", stage: "tactics", target: "0505", attackers: ["g1", "g2", "arm"],
      from: { g1: "0506", g2: "0504", arm: "0404" }, defenders: ["s", "t"],
    });
    // 4 + 3, and the armor attacking from a marsh hex halved: 5 / 2 = 2. Defense 3 + 3.
    expect(r.events).toEqual([
      { type: "GermanAttackDeclared", target: "0505", attackers: ["g1", "g2", "arm"], defenders: ["s", "t"], german: 9, soviet: 6 },
      { type: "CombatStarted", combat: r.state.combat },
    ]);
    expect(engine.combat.view(r.state)).toMatchObject({ attack: 9, defense: 6, odds: [1.5, 1] });
    // The sheet says why the strength is 9 and not 12 (12.41); nothing on the Soviet side.
    const v = engine.combat.view(r.state)!;
    expectMessage(v.halved.attack, "combat.halved.part", { part: 5, total: 12, halved: 2, why: msg("combat.halved.marsh") });
    expect(v.halved.defense).toBeNull();
  });

  it("says nothing of halving when no strength is halved", () => {
    const r = step(engine, position({ at }), { type: "DeclareAttack", target: "0505", attackers: ["g1"] });
    expect(engine.combat.view(r.state)!.halved).toEqual({ attack: null, defense: null });
  });

  it("refuses units that may not attack that hex, with the reason", () => {
    const s = position({ at: { ...at, g2: "0605" }, dispersed: ["g1"] });
    const why = (attackers: string[], target = "0505", state: GameState = s) => rejected(step(engine, state, { type: "DeclareAttack", target, attackers }));
    expectMessage(why([]), "reject.attack.noAttacker");
    expectMessage(why(["arm"], "0507"), "reject.attack.noSoviet", { hex: "0507" });
    expectMessage(why(["s"]), "reject.attack.notGerman", { unit: "s" });
    expectMessage(why(["far"]), "reject.attack.notAdjacent", { unit: "far", hex: "0505" });
    expectMessage(why(["g2"]), "reject.attack.blockedDniepr", { unit: "g2", hex: "0505" });
    expectMessage(why(["g1"]), "reject.attack.dispersed", { unit: "g1" });
    const unsupplied = position({ at, supply: { g1: "outOfSupply", g2: "outOfSupply", arm: "isolated" } });
    expectMessage(why(["arm"], "0505", unsupplied), "reject.attack.isolated", { unit: "arm" });
    expectMessage(why(["g1", "g2"], "0505", unsupplied), "reject.attack.noneSupplied");
    // An Out of Supply unit attacks alongside a supplied one (12.1).
    const one = position({ at, supply: { g1: "outOfSupply" } });
    expect(step(engine, one, { type: "DeclareAttack", target: "0505", attackers: ["g1", "g2"] }).state.combat?.attackers).toEqual(["g1", "g2"]);
    expect(engine.combat.whyNotAttack(one, ["g1", "g2"], "0505")).toBeNull();
  });

  it("holds the impulse: no second attack, no bot impulse, the attackers stay, until it is cancelled", () => {
    const s = position({ at });
    const open = step(engine, s, { type: "DeclareAttack", target: "0505", attackers: ["g1"] }).state;
    expectMessage(rejected(step(engine, open, { type: "DeclareAttack", target: "0505", attackers: ["g2"] })), "reject.combat.open", { hex: "0505" });
    expectMessage(rejected(step(engine, open, { type: "RunBotImpulse" })), "reject.combat.open", { hex: "0505" });
    expectMessage(rejected(step(engine, open, { type: "MoveUnits", units: ["g1"], to: "0507" })), "reject.combat.unitInCombat", { hex: "0505" });
    expect(step(engine, open, { type: "MoveUnits", units: ["far"], to: "0507" }).state.units.far.at).toBe("0507");
    const cancelled = step(engine, open, { type: "CancelAttack" });
    expect(cancelled.state).toEqual(s);
    expect(cancelled.events).toEqual([{ type: "AttackCancelled", target: "0505" }]);
    expectMessage(rejected(step(engine, s, { type: "CancelAttack" })), "reject.attack.noneToCancel");
  });

  it("waits for Start like every command of the player", () => {
    const s = { ...position({ at }), started: false, setUp: true };
    expectMessage(rejected(step(engine, s, { type: "DeclareAttack", target: "0505", attackers: ["g1"] })), "reject.pressStart");
  });
});

describe("Halved strengths on the combat sheet (12.41): only when some strength is halved", () => {
  // 0505 across the Dniepr from 0404 (a bridge: still halved) and from 0506; 0604 is marsh.
  const engine = world({
    units: [ger("a", 4), ger("b", 3), ger("c", 2), ger("d", 2), ger("e", 3), ger("arm", 5, { type: "mechanized", movementValue: 6 }), sov("s", "10")],
    hexes: { "0604": { terrain: "marsh" } },
    sides: { "0404-0505": { river: "dniepr", road: true }, "0505-0506": { river: "dniepr" } },
  });
  const at = { a: "0506", b: "0404", c: "0404", d: "0404", e: "0504", arm: "0604", s: "0505" };

  it("every attacker across the Dniepr: 11 halved to 5, 1.5:1 against 3", () => {
    const r = step(engine, position({ at }), { type: "DeclareAttack", target: "0505", attackers: ["a", "b", "c", "d"] });
    const v = engine.combat.view(r.state)!;
    expect(v).toMatchObject({ attack: 5, defense: 3, odds: [1.5, 1] });
    expectMessage(v.halved.attack, "combat.halved.all", { total: 11, halved: 5, why: msg("combat.halved.dniepr") });
    expect(v.halved.defense).toBeNull();
  });

  it("some attackers across the Dniepr, an armor from a marsh, one counted whole: both reasons, halved together", () => {
    const r = step(engine, position({ at }), { type: "DeclareAttack", target: "0505", attackers: ["a", "arm", "e"] });
    const v = engine.combat.view(r.state)!;
    // 4 + 5 halved together: 4; with 3 whole, 7.
    expect(v.attack).toBe(7);
    expectMessage(v.halved.attack, "combat.halved.part", { part: 9, total: 12, halved: 4, why: msg("combat.halved.dnieprMarsh") });
  });

  it("mechanized defenders in a marsh: the defense halved, said on the Soviet side", () => {
    const marsh = world({
      units: [ger("a", 4), sov("m", "10", { type: "mechanized", combatValue: 4 }), sov("i", "11")],
      hexes: { "0505": { terrain: "marsh" } },
    });
    const r = step(marsh, position({ at: { a: "0506", m: "0505", i: "0505" } }), { type: "DeclareAttack", target: "0505", attackers: ["a"] });
    const v = marsh.combat.view(r.state)!;
    // 4 halved to 2, with the infantry's 3 whole: 5.
    expect(v.defense).toBe(5);
    expect(v.halved.attack).toBeNull();
    expectMessage(v.halved.defense, "combat.halved.part", { part: 4, total: 7, halved: 2, why: msg("combat.halved.marshDefense") });
  });
});

describe("German stacking at the end of the impulse (10.4, Q193)", () => {
  const engine = world({
    units: [ger("a"), ger("b"), ger("c"), ger("d"), ger("e"), ger("f"), ger("big", 3, { steps: 3 }), sov("s", "10"), sov("t", "11"), sov("u", "12"), sov("v", "13")],
  });
  const pile = (drawPile: string[] = []) => ({ sovietCards: { drawPile, removed: [], lastDrawn: [], seed: 7 } });
  const refusals = (r: { events: GameEvent[] }) => r.events.filter((e) => e.type === "CommandRejected");

  it("a checked move may end over the limits; Run bot impulse and Next turn are then refused, the hexes named", () => {
    // 0505: four two-step units once d has moved in; 0707: three units, 3 + 2 + 2 = 7 steps.
    const s = position({ at: { a: "0505", b: "0505", c: "0505", d: "0506", big: "0707", e: "0707", f: "0707", s: "0303" }, extra: pile() });
    const moved = step(engine, s, { type: "MoveUnits", units: ["d"], to: "0505" });
    expect(refusals(moved)).toEqual([]);
    for (const type of ["RunBotImpulse", "NextTurn"] as const) {
      const r = step(engine, moved.state, { type });
      expectMessage(rejected(r), "reject.overStacked", { hexes: ["0505", "0707"] });
      expect(r.state).toBe(moved.state);
    }
  });

  it("three units or six steps are within the limits", () => {
    // 0505: three two-step units, 6 steps; 0707: 3 + 2 = 5 steps.
    const s = position({ at: { a: "0505", b: "0505", c: "0505", big: "0707", e: "0707" }, extra: pile() });
    const next = step(engine, s, { type: "NextTurn" });
    expect(refusals(next)).toEqual([]);
    expect(next.state.turn).toBe(5);
    expect(refusals(step(engine, { ...s, ...pile(["e12"]) }, { type: "RunBotImpulse" }))).toEqual([]);
  });

  it("Soviet hexes are not checked", () => {
    const s = position({ at: { s: "0303", t: "0303", u: "0303", v: "0303" }, extra: pile() });
    expect(refusals(step(engine, s, { type: "NextTurn" }))).toEqual([]);
  });
});
