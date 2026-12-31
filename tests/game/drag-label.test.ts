import { describe, expect, it } from "vitest";
import { sentenceLines } from "../../src/game/drag";

// Q183: the drop label shows each sentence on its own line.
describe("drop label lines", () => {
  it("breaks after each sentence", () => {
    expect(sentenceLines("2 LAH IISS cannot deploy in 0707. Tactical: 2 hexes from the Soviet unit in 1004, 3 required. Strategic: not a German map-edge hex."))
      .toBe("2 LAH IISS cannot deploy in 0707.\nTactical: 2 hexes from the Soviet unit in 1004, 3 required.\nStrategic: not a German map-edge hex.");
  });

  it("keeps rule numbers and one-sentence texts whole", () => {
    expect(sentenceLines("Reserve Phase: only the delayed reserves deploy (7.3). The units on the map wait."))
      .toBe("Reserve Phase: only the delayed reserves deploy (7.3).\nThe units on the map wait.");
    expect(sentenceLines("Deploy on 0805: tactical deployment")).toBe("Deploy on 0805: tactical deployment");
  });
});
