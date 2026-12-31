import { describe, expect, it } from "vitest";
import type { Unit } from "../../src/core/units";
import type { GameEvent, GameState } from "../../src/engine/types";
import { msg } from "../../src/i18n/message";
import { expectMessage } from "../i18n/expect-message";
import { ger, pad, position, sov, world } from "./synthetic-world";

// German reserves deployed by the player (task 5.15): 7.1 tactical and strategic deployment
// (Q179: the first method that allows the hex, unit by unit), 7.2 several units, 7.3 delayed
// reserves in the Reserve Phase (Q181). Synthetic world: German map edge along row 10, Soviet
// edge along row 01; in one column, rows are one hex apart.

const of = <T extends GameEvent["type"]>(events: GameEvent[], type: T) => events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
const rejected = (events: GameEvent[]) => of(events, "CommandRejected")[0]?.reason;
const move = (units: string[], to: string, free = false) => ({ type: "MoveUnits" as const, units, to, ...(free ? { free } : {}) });

/** XL and III Corps: 1st Panzer Army; LVII: 4th Panzer Army (Q57). */
const xl = (id: string, extra: Partial<Unit> = {}) => ger(id, 3, { armyOrCorps: "XL", germanArmy: "1Pz", ...extra });
const iii = (id: string) => ger(id, 3, { armyOrCorps: "III", germanArmy: "1Pz" });
const lvii = (id: string) => ger(id, 3, { armyOrCorps: "LVII", germanArmy: "4Pz" });

/** A road from the German map edge at 0810, where it leaves the map, to 0807: road supply heads 0809, 0808, 0807 (13.1). */
const ROAD = {
  hexes: { "0810": { mapEdge: "german" as const, edgeRoad: true } },
  sides: { "0809-0810": { road: true }, "0808-0809": { road: true }, "0807-0808": { road: true } },
};

const NOT_A_PLACE = { tactical: msg("reject.deploy.reason.tacticalPlace"), strategic: msg("reject.deploy.reason.strategicPlace") };

describe("Tactical deployment (7.1)", () => {
  const engine = world({ units: [xl("xl"), xl("r1"), iii("iii"), lvii("r4"), sov("s", "10")], hexes: { "0409": { terrain: "broken" }, "0507": { terrain: "town" } } });

  it("on a German map-edge hex, or a clear hex next to a supply head, near a unit of its corps; the log names the method", () => {
    const s = position({ at: { xl: "0508", r1: "reserve", s: "0502" } });
    const r = engine.step(s, move(["r1"], "0510"));
    expect(r.state.units.r1.at).toBe("0510");
    expect(of(r.events, "UnitsMoved")[0]).toMatchObject({ units: ["r1"], from: ["reserve"], to: "0510", deploy: { r1: "tactical" } });
    expect(engine.whyNotDrop(s, ["r1"], "0509")).toBeNull();
    // Not a supply head, nor next to one; a broken hex next to one.
    expectMessage(engine.whyNotDrop(s, ["r1"], "0507"), "reject.deploy.both", { unit: "r1", hex: "0507", ...NOT_A_PLACE });
    expectMessage(engine.whyNotDrop(s, ["r1"], "0409"), "reject.deploy.both", { unit: "r1", hex: "0409", ...NOT_A_PLACE });
  });

  it("three hexes from Soviet units, two on a German map edge; isolated units do not count", () => {
    const s = position({ at: { xl: "0508", r1: "reserve", s: "0507" } });
    expectMessage(engine.whyNotDrop(s, ["r1"], "0509"), "reject.deploy.both", {
      unit: "r1", hex: "0509", tactical: msg("reject.deploy.reason.enemyUnit", { count: 2, at: "0507", gap: 3 }), strategic: NOT_A_PLACE.strategic,
    });
    expect(engine.whyNotDrop(s, ["r1"], "0510")).toBeNull();
    expect(engine.whyNotDrop({ ...s, supply: { s: "isolated" } }, ["r1"], "0509")).toBeNull();
  });

  it("three hexes from Soviet towns and cities", () => {
    const s = position({ at: { xl: "0508", r1: "reserve", s: "0102" }, extra: { sovietTowns: ["0507"] } });
    expectMessage(engine.whyNotDrop(s, ["r1"], "0509"), "reject.deploy.both", {
      unit: "r1", hex: "0509", tactical: msg("reject.deploy.reason.enemyTown", { count: 2, at: "0507", gap: 3 }), strategic: NOT_A_PLACE.strategic,
    });
  });

  it("near a unit of its army only when no hex near its corps is open", () => {
    const withCorps = position({ at: { xl: "0208", iii: "0708", r1: "reserve", s: "0502" } });
    expectMessage(engine.whyNotDrop(withCorps, ["r1"], "0709"), "reject.deploy.both", {
      unit: "r1", hex: "0709", tactical: msg("reject.deploy.reason.corps", { corps: "XL" }), strategic: NOT_A_PLACE.strategic,
    });
    const armyOnly = position({ at: { iii: "0708", r1: "reserve", r4: "reserve", s: "0502" } });
    expect(engine.whyNotDrop(armyOnly, ["r1"], "0709")).toBeNull();
    // No unit of the 4th Panzer Army on the map: no tactical deployment at all.
    expectMessage(engine.whyNotDrop(armyOnly, ["r4"], "0709"), "reject.deploy.both", {
      unit: "r4", hex: "0709", tactical: msg("reject.deploy.reason.noneNear", { corps: "LVII" }), strategic: NOT_A_PLACE.strategic,
    });
  });
});

describe("Strategic deployment (7.1)", () => {
  const engine = world({ units: [xl("xl"), xl("r1"), sov("s", "10")], ...ROAD });

  it("on a supply head five hexes from the enemy, away from its corps: the first method that allows the hex (Q179)", () => {
    const s = position({ at: { xl: "0209", r1: "reserve", s: "0102" } });
    const r = engine.step(s, move(["r1"], "0807"));
    expect(r.state.units.r1.at).toBe("0807");
    expect(of(r.events, "UnitsMoved")[0].deploy).toEqual({ r1: "strategic" });
    expect(engine.reserveDeployment.hexes(s, ["r1"]).get("0807")).toBe("strategic");
    expect(engine.reserveDeployment.hexes(s, ["r1"]).get("0210")).toBe("tactical");
  });

  it("each method gives its reason (Q179)", () => {
    const s = position({ at: { xl: "0209", r1: "reserve", s: "0803" } });
    expectMessage(engine.whyNotDrop(s, ["r1"], "0807"), "reject.deploy.both", {
      unit: "r1", hex: "0807",
      tactical: msg("reject.deploy.reason.corps", { corps: "XL" }),
      strategic: msg("reject.deploy.reason.enemyUnit", { count: 4, at: "0803", gap: 5 }),
    });
  });

  it("five hexes from garrisons too, which only keep a tactical deployment out of their own hex", () => {
    const s = position({ at: { xl: "0209", r1: "reserve", s: "0102" }, extra: { garrisons: ["0804"] } });
    expectMessage(engine.whyNotDrop(s, ["r1"], "0807"), "reject.deploy.both", {
      unit: "r1", hex: "0807", tactical: msg("reject.deploy.reason.corps", { corps: "XL" }), strategic: msg("reject.deploy.reason.garrison", { count: 3, at: "0804", gap: 5 }),
    });
  });
});

describe("Army deployment areas (2.1, 7.1)", () => {
  // Columns 01-05: 1st Panzer Army; 06-10: 4th Panzer Army.
  const hexes: Record<string, { germanArmyArea: "1Pz" | "4Pz" }> = {};
  for (let c = 1; c <= 10; c++) for (let r = 1; r <= 10; r++) hexes[`${pad(c)}${pad(r)}`] = { germanArmyArea: c <= 5 ? "1Pz" : "4Pz" };
  const engine = world({ units: [xl("xl"), xl("r1"), sov("s", "10")], hexes });

  it("once painted, a unit deploys only in its army's area", () => {
    const s = position({ at: { xl: "0508", r1: "reserve", s: "0102" } });
    expect(engine.whyNotDrop(s, ["r1"], "0510")).toBeNull();
    expectMessage(engine.whyNotDrop(s, ["r1"], "0610"), "reject.deploy.area", { unit: "r1", hex: "0610", army: msg("names.germanArmy.1Pz") });
  });
});

describe("Several units (7.2)", () => {
  const engine = world({ units: [iii("iii"), xl("r1"), xl("r2"), xl("a"), xl("b"), xl("c"), sov("s", "10")] });

  it("units dropped together are placed one after the other: the first counts for the next", () => {
    // No unit of the XL Corps on the map: the first one deploys near its army, the second near it.
    const s = position({ at: { iii: "0308", r1: "reserve", r2: "reserve", s: "0502" } });
    const r = engine.step(s, move(["r1", "r2"], "0310"));
    expect(of(r.events, "UnitsMoved")[0].deploy).toEqual({ r1: "tactical", r2: "tactical" });
    // Now a unit of its corps is on the map: the next one deploys near it, not near the army alone.
    expect(engine.whyNotDrop({ ...s, units: { ...s.units, r1: { at: "0910", face: "front" } } }, ["r2"], "0309"))
      .toMatchObject({ key: "reject.deploy.both", params: { tactical: msg("reject.deploy.reason.corps", { corps: "XL" }) } });
  });

  it("keeps the stacking limits", () => {
    const s = position({ at: { a: "0510", b: "0510", c: "0510", r1: "reserve", s: "0502" } });
    expectMessage(engine.whyNotDrop(s, ["r1"], "0510"), "reject.deploy.stacking", { hex: "0510" });
  });

  it("Alt places a reserve anywhere, without the deployment check", () => {
    const s = position({ at: { iii: "0308", r1: "reserve", s: "0502" } });
    const r = engine.step(s, move(["r1"], "0505", true));
    expect(r.state.units.r1.at).toBe("0505");
    expect(of(r.events, "UnitsMoved")[0]).toMatchObject({ free: true });
    expect(of(r.events, "UnitsMoved")[0].deploy).toBeUndefined();
  });
});

describe("Reserve Phase: delayed reserves (7.3, Q181)", () => {
  const back = { combatValue: 1, selector: "12", movementValue: 4, steps: 1 };
  const engine = world({
    units: [xl("xl", { entryTurn: null, entryHex: "0508" }), xl("old"), xl("late", { entryTurn: 3 }), xl("red", { backFace: back }), sov("s", "10")],
  });
  const pile = { sovietCards: { drawPile: [], removed: [], lastDrawn: [], seed: 7 } };
  const at = (turn: number): GameState => {
    const s = position({ at: { xl: "0508", s: "0502", old: "reserve", late: "reinforcements", red: "reserve" }, turn, extra: pile });
    return { ...s, units: { ...s.units, red: { at: "reserve", face: "back" } } };
  };

  it("from Game-turn 3, Next turn stops after the Reserve Phase while full-strength units printed two turns before wait in reserve", () => {
    const r = engine.step(at(2), { type: "NextTurn" });
    expect(r.state.turn).toBe(3);
    expect(r.state.reservePhase).toEqual({ delayed: ["old"] });
    expect(r.events[0]).toEqual({ type: "ReservePhaseStarted", turn: 3, toReserve: ["late"], delayed: ["old"] });
    expect(of(r.events, "SupplyPhaseDone")).toEqual([]);
    expect(engine.reserveDeployment.delayed(r.state)).toEqual(["old"]);
  });

  it("only the delayed reserves deploy then; the impulses and the units on the map wait", () => {
    const s = engine.step(at(2), { type: "NextTurn" }).state;
    expectMessage(rejected(engine.step(s, { type: "RunBotImpulse" }).events), "reject.reservePhase.open", { turn: 3 });
    expectMessage(rejected(engine.step(s, { type: "NextTurn" }).events), "reject.reservePhase.open", { turn: 3 });
    expectMessage(engine.whyNotDrop(s, ["late"], "0510"), "reject.deploy.notDelayed", { unit: "late", turn: 1 });
    expectMessage(engine.whyNotDrop(s, ["xl"], "0507"), "reject.reservePhase.noMoves");
    expect(engine.reserveDeployment.hexes(s, ["late"]).size).toBe(0);
    expect(engine.step(s, move(["old"], "0510")).state.units.old.at).toBe("0510");
  });

  it("ContinueTurn plays phases II and III", () => {
    const s = engine.step(at(2), { type: "NextTurn" }).state;
    const r = engine.step(engine.step(s, move(["old"], "0510")).state, { type: "ContinueTurn" });
    expect(r.state.reservePhase).toBeUndefined();
    expect(of(r.events, "TurnStarted")[0]).toMatchObject({ turn: 3, toReserve: [], afterReserve: true });
    expect(of(r.events, "SupplyPhaseDone")).toHaveLength(1);
    expectMessage(rejected(engine.step(r.state, { type: "ContinueTurn" }).events), "reject.reservePhase.none");
  });

  it("a turn without delayed reserves goes on (Game-turn 2, or none left)", () => {
    const r = engine.step(at(1), { type: "NextTurn" });
    expect(r.state.reservePhase).toBeUndefined();
    expect(of(r.events, "TurnStarted")).toHaveLength(1);
    const none = at(2);
    const r3 = engine.step({ ...none, units: { ...none.units, old: { at: "0510", face: "front" } } }, { type: "NextTurn" });
    expect(r3.state.reservePhase).toBeUndefined();
  });
});
