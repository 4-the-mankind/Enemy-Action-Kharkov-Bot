import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { emptyState, type GameEvent, type GameState, type Outlook } from "../../src/engine/types";
import type { CalendarSpace } from "../../src/engine/victory";
import { signed, turnVpChanges, vpSheet, vpZones } from "../../src/game/state/vp-summary";
import { expectMessage, keys } from "../i18n/expect-message";

// Task 5.17 (Q192): the VP gauge of the turn bar and the sheet it opens.

const calendar: CalendarSpace[] = JSON.parse(readFileSync("data/calendar.json", "utf8")).turns;
const space = (turn: number) => calendar.find((c) => c.turn === turn);

const at = (turn: number, vp = 18): GameState => ({ ...emptyState(), started: true, turn, vp });
const vpEvent = (hex: string, from: number, to: number, why: "town" | "edgeTaken" | "edgeLeft" = "town"): GameEvent =>
  ({ type: "VictoryPointsChanged", from, to, hex, why });

describe("VP gauge zones (18.35)", () => {
  it("German victory up to one below the victory level, defeat from one above the defeat level", () => {
    expect(vpZones(space(6))).toEqual({ victoryMax: 16, victoryLevel: "strategic", defeatMin: 25, defeatLevel: "strategic" });
    expect(vpZones(space(12))).toEqual({ victoryMax: 15, victoryLevel: "tactical", defeatMin: 20, defeatLevel: "operational" });
  });

  it("game-turn 14: the defeat level is reached at 16, right above the victory zone", () => {
    expect(vpZones(space(14))).toEqual({ victoryMax: 15, victoryLevel: "tactical", defeatMin: 16, defeatLevel: "tactical" });
  });

  it("no zones before game-turn 4", () => {
    expect(vpZones(space(3))).toBeNull();
    expect(vpZones(undefined)).toBeNull();
  });
});

describe("VPs changed this turn (17.1)", () => {
  it("counts the steps that end in the turn, net per hex, in the order of their first change", () => {
    const steps = [
      { events: [vpEvent("1604", 15, 16)], after: at(5, 16) },
      // Next turn: its Supply Phase belongs to game-turn 6.
      { events: [vpEvent("2701", 16, 17, "edgeTaken")], after: at(6, 17) },
      { events: [vpEvent("1910", 17, 18)], after: at(6, 18) },
      { events: [vpEvent("1802", 18, 20), vpEvent("1802", 20, 18)], after: at(6, 18) },
    ];
    expect(turnVpChanges(steps, 6)).toEqual([
      { hex: "2701", delta: 1, town: false },
      { hex: "1910", delta: 1, town: true },
    ]);
    expect(turnVpChanges(steps, 5)).toEqual([{ hex: "1604", delta: 1, town: true }]);
    expect(turnVpChanges(steps, 7)).toEqual([]);
  });

  it("signs the changes with a true minus sign", () => {
    expect([signed(2), signed(-1), signed(0)]).toEqual(["+2", "−1", "±0"]);
  });
});

describe("VP sheet", () => {
  const check = (outcome: Extract<Outlook, { check: true }>["outcome"], turn: number, level?: "strategic" | "operational" | "tactical"): Outlook =>
    ({ check: true, outcome, level, victory: space(turn)!.victory!, defeat: space(turn)!.defeat! });

  it("game goes on: the levels of the turn and this turn's changes", () => {
    const changes = [{ hex: "1910", delta: 1, town: true }, { hex: "2701", delta: 1, town: false }];
    const s = vpSheet(at(6), check("goesOn", 6), vpZones(space(6)), "german", changes);
    expectMessage(s.title, "vpSheet.title", { vp: 18, turn: 6 });
    expect(s.result.cls).toBe("goesOn");
    expectMessage(s.result.text, "vpSheet.goesOn");
    expect(keys(s.lines)).toEqual(["vpSheet.victoryAt", "vpSheet.defeatAt"]);
    expectMessage(s.lines[0], "vpSheet.victoryAt", { level: { key: "vpSheet.level.strategic" }, vp: 16 });
    expectMessage(s.lines[1], "vpSheet.defeatAt", { level: { key: "vpSheet.level.strategic" }, vp: 25 });
    expectMessage(s.change, "vpSheet.turnChange", { delta: "+2" });
    expectMessage((s.change.params!.changes as never[])[1], "vpSheet.change", { place: { key: "vpSheet.edgeHex", params: { hex: "2701" } }, delta: "+1" });
  });

  it("names the result the check would give: a German tactical victory, an operational defeat", () => {
    const win = vpSheet(at(12, 15), check("victory", 12, "tactical"), vpZones(space(12)), "german", []);
    expect(win.result.cls).toBe("victory");
    expectMessage(win.result.text, "result.victory.tactical");
    expectMessage(win.change, "vpSheet.noChange");
    const loss = vpSheet(at(9, 24), check("defeat", 9, "operational"), vpZones(space(9)), "german", [{ hex: "1421", delta: -2, town: true }]);
    expect(loss.result.cls).toBe("defeat");
    expectMessage(loss.result.text, "result.defeat.operational");
    expectMessage(loss.change, "vpSheet.turnChange", { delta: "−2" });
  });

  it("Kharkov Soviet-owned: no German victory, said under the levels", () => {
    const s = vpSheet(at(10, 14), check("goesOn", 10), vpZones(space(10)), "soviet", []);
    expect(keys(s.lines)).toEqual(["vpSheet.victoryAt", "vpSheet.defeatAt", "vpSheet.kharkovSoviet"]);
  });

  it("no check (before game-turn 4, heavy mud): the reason instead of a result, no levels", () => {
    const early = vpSheet(at(2, 9), { check: false, why: "beforeTurn4" }, null, "german", []);
    expect(early.result.cls).toBe("none");
    expectMessage(early.result.text, "vpSheet.noCheck.beforeTurn4");
    expect(early.lines).toEqual([]);
    expectMessage(vpSheet(at(8), { check: false, why: "heavyMud" }, vpZones(space(8)), "german", []).result.text, "vpSheet.noCheck.heavyMud");
  });

  it("game over: the result, final", () => {
    const over = { ...at(14, 17), result: { outcome: "defeat", level: "tactical", turn: 14, vp: 17, kharkov: "soviet" } } as GameState;
    const s = vpSheet(over, { check: false, why: "beforeTurn4" }, vpZones(space(14)), "soviet", []);
    expectMessage(s.title, "vpSheet.titleOver", { vp: 17, turn: 14 });
    expect(s.result).toMatchObject({ cls: "defeat", final: true });
    expectMessage(s.result.text, "result.defeat.tactical");
    expect(s.lines).toEqual([]);
  });
});
