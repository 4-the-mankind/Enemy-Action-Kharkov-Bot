import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseUnits } from "../../src/core/units";

function sampleUnit(overrides: Record<string, unknown> = {}) {
  return {
    id: "germ_1-lah-IISS_mech",
    side: "german",
    designation: "1 LAH IISS",
    armyOrCorps: "IISS",
    germanArmy: "4Pz",
    type: "mechanized",
    mechClass: "armor",
    combatValue: 5,
    selector: "01",
    movementValue: 6,
    steps: 4,
    entryHex: null,
    entryTurn: null,
    notUsedInSolo: false,
    front: null,
    isReducedReplacement: false,
    images: { front: "assets/counters/units/germ_1-lah-IISS_mech-frt.png", back: null, reduced: null },
    ...overrides,
  };
}

describe("reading units.json", () => {
  it("parses a minimal valid file", () => {
    const f = parseUnits({ units: [sampleUnit()] });
    expect(f.units).toHaveLength(1);
    expect(f.units[0]).toMatchObject({ id: "germ_1-lah-IISS_mech", side: "german", type: "mechanized" });
  });

  it("accepts a Soviet unit with a front", () => {
    const f = parseUnits({
      units: [
        sampleUnit({
          id: "sov_100-40th_infantry",
          side: "soviet",
          armyOrCorps: "40",
          germanArmy: undefined,
          type: "infantry",
          mechClass: undefined,
          front: "voronezh",
        }),
      ],
    });
    expect(f.units[0].front).toBe("voronezh");
  });

  it("rejects a German unit with a front set", () => {
    expect(() => parseUnits({ units: [sampleUnit({ front: "voronezh" })] })).toThrow("front");
  });

  it("rejects an invalid type or side", () => {
    expect(() => parseUnits({ units: [sampleUnit({ type: "cannon" })] })).toThrow("type");
    expect(() => parseUnits({ units: [sampleUnit({ side: "italian" })] })).toThrow("side");
  });

  it("reads the reduced faces, null when absent", () => {
    const back = { combatValue: 2, selector: "22", movementValue: 6, steps: 1, mechClass: "mechInfantry" };
    const u = parseUnits({ units: [sampleUnit({ backFace: back })] }).units[0];
    expect(u.backFace).toEqual(back);
    expect(u.reducedFace).toBeNull();
    expect(() => parseUnits({ units: [sampleUnit({ backFace: { ...back, steps: -1 } })] })).toThrow("backFace");
  });

  it("names the class of each face of a mechanized unit, and of no other unit (Q142)", () => {
    const back = { combatValue: 2, selector: "22", movementValue: 6, steps: 1 };
    expect(() => parseUnits({ units: [sampleUnit({ mechClass: undefined })] })).toThrow("mechClass");
    expect(() => parseUnits({ units: [sampleUnit({ mechClass: "tank" })] })).toThrow("mechClass");
    expect(() => parseUnits({ units: [sampleUnit({ backFace: back })] })).toThrow("backFace");
    expect(() => parseUnits({ units: [sampleUnit({ type: "infantry" })] })).toThrow("mechClass");
    // data/units.json, read from the counters: 16 one-step backs are mechanized infantry (half-track);
    // the Guards Cavalry Corps are armored cavalry; every other face is armor.
    const units = parseUnits(JSON.parse(readFileSync("data/units.json", "utf8"))).units;
    const infantryBacks = units.filter((u) => u.backFace?.mechClass === "mechInfantry").map((u) => u.designation).sort();
    expect(infantryBacks).toEqual(["1 LAH IISS", "10 Popov", "2 1G", "5G 40", "A/12 3T", "A3G 69", "AH LAH IISS", "B/15 3T",
      "B/1G 6", "B/2G 69", "B/4G Popov", "DF DR IISS", "DL DR IISS", "Ger Wik XL", "Pan GD XLVIII", "Tot Tot IISS"]);
    expect(units.filter((u) => u.mechClass === "armoredCavalry").map((u) => u.designation).sort()).toEqual(["1GC 3T", "2GC Popov", "6GC 3T"]);
    expect(units.filter((u) => u.type === "mechanized" && u.mechClass === "mechInfantry")).toEqual([]);
  });

  it("requires the solo-exclusion flag", () => {
    expect(parseUnits({ units: [sampleUnit({ notUsedInSolo: true })] }).units[0].notUsedInSolo).toBe(true);
    expect(() => parseUnits({ units: [sampleUnit({ notUsedInSolo: undefined })] })).toThrow("notUsedInSolo");
  });

  it("gives German units the army of their corps, Soviet units none (Q57)", () => {
    expect(() => parseUnits({ units: [sampleUnit({ germanArmy: undefined })] })).toThrow("germanArmy");
    expect(() => parseUnits({ units: [sampleUnit({ germanArmy: "6th" })] })).toThrow("germanArmy");
    expect(() => parseUnits({ units: [sampleUnit({ side: "soviet", front: "voronezh" })] })).toThrow("germanArmy");
    // data/units.json: III, XL → 1st Panzer Army; XLVIII, LVII, IISS → 4th Panzer Army; Raus → Army Detachment Kempf.
    const units = parseUnits(JSON.parse(readFileSync("data/units.json", "utf8"))).units.filter((u) => u.side === "german");
    const armies = Object.fromEntries(units.map((u) => [u.armyOrCorps, u.germanArmy]));
    expect(armies).toEqual({ III: "1Pz", XL: "1Pz", XLVIII: "4Pz", LVII: "4Pz", IISS: "4Pz", Raus: "Kempf" });
  });

  it("rejects duplicate ids", () => {
    expect(() => parseUnits({ units: [sampleUnit(), sampleUnit()] })).toThrow("Duplicate");
  });
});
