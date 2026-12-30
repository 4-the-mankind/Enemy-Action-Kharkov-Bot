import { describe, expect, it } from "vitest";
import { tacticText } from "../../src/core/combat-tactics";
import { GERMAN_ATTACK_TACTICS, GERMAN_DEFENSE_TACTICS } from "../../src/engine/combat";

describe("combat tactics texts (task 5.13)", () => {
  it("has a text for every German tactic of the combat sheet, attack and defense", () => {
    for (const id of GERMAN_DEFENSE_TACTICS) expect(tacticText(id, "defense"), id).toBeTruthy();
    for (const id of GERMAN_ATTACK_TACTICS) expect(tacticText(id, "attack"), id).toBeTruthy();
  });

  it("gives Combat Engineer the text of the side that plays it", () => {
    expect(tacticText("german-combat-engineer", "defense")).toMatch(/^Place an IP marker on the defending units\./);
    expect(tacticText("german-combat-engineer", "attack")).toMatch(/^Add one to the attacker's combat strength/);
  });

  it("has no text for a tactic the other side only plays", () => {
    expect(tacticText("german-assault-coordination", "defense")).toBeNull();
    expect(tacticText("german-battlefield-replacements", "attack")).toBeNull();
    expect(tacticText("german-screen", "attack")).toBeNull();
  });

  it("joins the text for both sides and the text for one side", () => {
    const text = tacticText("soviet-reinforce-battle", "defense")!;
    expect(text).toMatch(/^Select an active or inactive on-map Soviet unit/);
    expect(text).toMatch(/The unit\/stack moves into the defending units' hex\./);
  });

  it("has no text for an unknown tactic", () => {
    expect(tacticText("german-unknown", "attack")).toBeNull();
  });
});
