// Log tab of the rail (D): the events of each step, newest first, in the player's words, each
// with the marks of the state tags that weighed on it (task 4.6b, Q88).
import type { Engine } from "../../engine/engine";
import { adjustmentName, armyName, frontName, sideName } from "../../engine/names";
import { isHex, type GameEvent, type GameState, type Location } from "../../engine/types";
import { logPlace, type ImpulseSide } from "./log-place";
import { msg, t, type Param } from "../../i18n/i18n";
import { dynamicKey, type Message } from "../../i18n/message";
import type { Decision } from "../playback/activation";
import type { GameSession } from "../state/session";
import { cardImage } from "./card-zoom";
import { tagMarks } from "./tag-chip";
import { objectiveChange, objectiveName } from "./objective-text";
import { hexName } from "../../engine/objectives";

const where = (at: Location): Param => (isHex(at) ? at : msg(`log.where.${at as "reserve" | "reinforcements" | "eliminated" | "outOfPlay"}`));

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** A card named in the log: its number, with the scan held up on hover (card-zoom). */
const card = (id: string) => `<span class="log-card" data-card="${id}" tabindex="0"><img src="${cardImage(id)}" alt="">${id.toUpperCase()}</span>`;

const MOVED = { eliminated: "eliminated", outOfPlay: "outOfPlay", reserve: "reserve", reinforcements: "reinforcements" } as const;

/** One log line for the event, or null when it adds nothing to the lines around it. */
function describe(e: GameEvent, engine: Engine): { html: string; refused?: boolean } | null {
  const name = (id: string) => engine.unit(id)?.designation ?? id;
  const line = (html: string) => ({ html });
  /** A German card: its number with the scan on hover, then its formation. */
  const germanCard = (id: string) => `${card(id)} ${esc(engine.germanCard(id)?.title ?? "")}`;
  switch (e.type) {
    case "SetUpApplied":
      return line(t("log.setUp", { placed: e.placed.length, reserve: e.reserve.length, reinforcements: e.reinforcements.length }));
    case "SetUpCleared":
      return line(t("log.setUpCleared"));
    case "UnitsMoved": {
      const who = e.units.length > 1 ? msg("log.moved.many", { count: e.units.length, units: e.units.map(name) }) : msg("log.moved.one", { unit: name(e.units[0]) });
      const from = [...new Set(e.from)];
      const kind = isHex(e.to) ? "hex" : MOVED[e.to as keyof typeof MOVED];
      // German reserves deployed (7.1, Q179): the method of each unit; with Alt, unchecked.
      if (isHex(e.to) && from.length === 1 && from[0] === "reserve" && (e.deploy || e.free)) {
        if (e.free) return line(t("log.moved.deployedFree", { who, to: e.to }));
        const used = [...new Set(Object.values(e.deploy!))];
        const methods = used.length === 1 ? msg(`log.deploy.${used[0]}`)
          : e.units.map((u) => msg("log.deploy.unit", { unit: name(u), method: msg(`log.deploy.${e.deploy![u]}`) }));
        return line(t("log.moved.deployed", { who, to: e.to, methods }));
      }
      // Placed with Alt, without the movement rules (Q59).
      if (e.free && isHex(e.to))
        return line(from.length === 1 ? t("log.moved.hexFromFree", { who, to: e.to, from: where(from[0]) }) : t("log.moved.hexFree", { who, to: e.to }));
      return line(from.length === 1
        ? t(`log.moved.${kind}From`, { who, to: e.to, from: where(from[0]) })
        : t(`log.moved.${kind}`, { who, to: e.to }));
    }
    case "UnitRestacked":
      return line(t(`log.restacked.${e.to}`, { unit: name(e.unit), hex: e.at }));
    case "StepRemoved":
      return line(t(e.to === "reduced" ? "log.stepRemovedR" : "log.stepRemoved", { unit: name(e.unit) }));
    case "DispersedSet":
      return line(t(e.dispersed ? "log.dispersed" : "log.undispersed", { units: e.units.map(name) }));
    case "VictoryPointsSet":
      return line(t("log.vp", { from: e.from, to: e.to }));
    case "SovietCardDiscarded":
      return line(t(e.discarded ? "log.cardDiscarded" : "log.cardUndiscarded", { card: card(e.card) }));
    case "SovietCardsDrawn":
      return line(e.auxiliary
        ? t("log.drawn.pair", { command: card(e.command), auxiliary: card(e.auxiliary), why: esc(t(e.why)), count: e.left })
        : t("log.drawn.single", { command: card(e.command), why: esc(t(e.why)), count: e.left }));
    case "SovietCommandCard":
      return e.second ? line(t("log.secondImpulse", { card: card(e.card) })) : null;
    case "SovietCommandChecked": {
      const text = engine.sovietCards?.card(e.card)?.commands[e.index]?.text;
      const what = { card: card(e.card), line: esc(text ?? t("log.line", { n: e.index + 1 })) };
      return e.played
        ? line(t("log.linePlayed", { ...what, what: esc(e.reason ? t(e.reason) : t("log.lineDone")) }))
        : line(t("log.linePassed", { ...what, reason: esc(e.reason ? t(e.reason) : "") }));
    }
    case "SovietCardReturned":
      return line(t("log.cardReturned", { card: card(e.card), count: e.left }));
    case "SovietCardRemoved":
      return line(t("log.cardRemoved", { card: card(e.card) }));
    case "ReminderAdded":
      return line(t("log.reminder", { title: esc(t(e.reminder.title)), text: esc(t(e.reminder.text)) }));
    case "ReminderDismissed":
      return line(t("log.reminderDone"));
    case "ReservePhaseStarted":
      return line(t("log.turn.reservePhase", { turn: e.turn })
        + (e.toReserve.length ? t("log.turn.toReserve", { count: e.toReserve.length, units: e.toReserve.map(name) }) : "")
        + t("log.turn.delayed", { count: e.delayed.length, units: e.delayed.map(name) }));
    case "TurnStarted":
      return line(t(e.afterReserve ? "log.turn.afterReserve" : "log.turn.begins", { turn: e.turn })
        + (e.toReserve.length ? t("log.turn.toReserve", { count: e.toReserve.length, units: e.toReserve.map(name) }) : "")
        + (e.cardsAdded.length ? t("log.turn.pileNew", { count: e.pile, cards: e.cardsAdded.map(card) }) : t("log.turn.pile", { count: e.pile })));
    case "ObjectivePlaced":
      return line(e.at
        ? t("log.objectivePlaced", { marker: objectiveName(e.front, e.face), hex: e.at })
        : t("log.objectiveRemoved", { marker: objectiveName(e.front) }));
    case "ObjectiveChanged":
      return line(t("log.objectiveChanged", { marker: objectiveName(e.marker, e.face), change: objectiveChange(e), why: esc(t(e.why)), rule: e.rule }));
    case "SetUpAdjustmentApplied": {
      const params = {
        die: e.id.replace("-", ","), name: adjustmentName(e.id), count: e.commands,
        how: e.roll ? msg("log.adjustmentRoll", { roll: e.roll }) : msg("log.adjustmentChosen"),
      };
      return line(e.replaces ? t("log.adjustmentReplaces", { ...params, replaced: adjustmentName(e.replaces) }) : t("log.adjustment", params));
    }
    case "GameStarted":
      return line(t("log.gameStarted"));
    // The virtual German deck (D19): what the player may know, never the draw pile's cards.
    case "GermanCardsDealt": {
      if (e.heavyMud) return line(t("log.germanCards.heavyMud"));
      const hand = e.hand.map(germanCard);
      if (e.turn === 1) return line(t("log.germanCards.first", { count: e.entered.length, supplemental: e.supplemental, hand, pile: e.pile }));
      return line(t("log.germanCards.dealt", { supplemental: e.supplemental, hand, pile: e.pile })
        + (e.entered.length ? t("log.germanCards.entered", { cards: e.entered.map(germanCard) }) : "")
        + (e.leftover.length ? t("log.germanCards.leftover", { cards: e.leftover.map(germanCard) }) : ""));
    }
    case "GermanCardPlayed":
      return line(t("log.germanCards.played", { card: germanCard(e.card) }));
    case "GermanCardsReturned":
      return line(t("log.germanCards.returned", { cards: e.cards.map(germanCard) }));
    case "GermanCardsDrawn":
      return line(t(e.fill ? "log.germanCards.filled" : "log.germanCards.drawn", { size: e.handSize, cards: e.cards.map(germanCard), pile: e.pile }));
    case "SupplyPhaseDone": {
      const changes = e.changes.map((c) => msg("log.supply.change", { unit: name(c.unit), marker: msg(`log.supply.marker.${c.to}`) }));
      const german = e.germanSurrender.map((g) => msg("log.supply.stack", { hex: g.hex, units: g.units.map(name) }));
      return line((changes.length ? t("log.supply.phase", { turn: e.turn, changes }) : t("log.supply.phaseNone", { turn: e.turn }))
        + (german.length ? t("log.supply.surrender", { stacks: { list: german, separator: "semicolon" } }) : "")
        + (e.supportLine ? t(e.supportLine === "west" ? "log.supply.lineWest" : "log.supply.lineEast") : ""));
    }
    case "GermanSurrendered":
      // The step itself follows (StepRemoved, or the unit out of play).
      return line(t(e.auto ? "log.supply.surrendered.alone" : "log.supply.surrendered.chosen", { unit: name(e.unit), hex: e.hex }));
    case "SupplyStatusSet":
      return line(t(`log.supply.set.${e.status}`, { units: e.units.map(name) }));
    case "ForwardSupportSet":
      return line(e.hexes.length ? t("log.forwardSupport", { hexes: e.hexes }) : t("log.forwardSupportRemoved"));
    case "TownCaptured":
      return line(t("log.townCaptured", { hex: e.hex, side: sideName(e.owner) }));
    case "FormationActivated":
      return line(t(e.desperation ? "log.activatedDesperate" : "log.activated", { army: armyName(e.army), front: frontName(e.front), methods: e.methods }));
    case "DecisionTraced": {
      if (e.outcome === "noMove") return line(t("log.decision.noMove", { unit: name(e.unit) }));
      const by = { unit: name(e.unit), from: e.from, to: e.to, method: e.method ?? "", title: e.title ?? "" };
      return line(t(e.outcome === "frozen" ? "log.decision.stays" : "log.decision.moved", by));
    }
    case "CommandRejected":
      return { html: t("log.rejected", { reason: e.reason }), refused: true };
    // Soviet attacks (4.4) and the combat sheet (4.5a, D18).
    case "AttackChecked":
      return line(esc(t("log.attack.checked", { unit: name(e.lead), hex: e.target, soviet: e.situational[0], german: e.situational[1], reason: e.reason })));
    case "AttackLeadRefused":
      return null;
    case "ReservePlaced":
      return e.hex ? line(esc(t("log.reserve.placed", { unit: name(e.unit), hex: e.hex, rule: e.rule })))
        : line(esc(t("log.reserve.notPlaced", { unit: name(e.unit), reason: e.reason ?? "" })));
    case "SovietAttackDeclared":
      return line(esc(t("log.attack.declared", { hex: e.target, attackers: e.attackers.map(name), defenders: e.defenders.map(name), soviet: e.soviet, german: e.german })));
    case "RemovalChecked":
      return e.removed ? line(esc(t("log.removal", { unit: name(e.unit), hex: e.hex, reason: e.reason }))) : null;
    case "ImprovedPositionSet":
      return line(esc(e.placed ? (e.rule ? t("log.ip.placedRule", { hex: e.hex, rule: e.rule }) : t("log.ip.placed", { hex: e.hex }))
        : e.reason ? t("log.ip.removedWhy", { hex: e.hex, reason: e.reason }) : t("log.ip.removed", { hex: e.hex })));
    case "ActivationEnded":
      return line(esc(t("log.attack.activationEnded", { army: armyName(e.army) })));
    case "CombatStarted":
    case "CombatCleanedUp":
      return null;
    case "GermanAttackDeclared":
      return line(esc(t("log.attack.germanDeclared", { hex: e.target, attackers: e.attackers.map(name), defenders: e.defenders.map(name), german: e.german, soviet: e.soviet })));
    case "AttackCancelled":
      return line(esc(t("log.attack.cancelled", { hex: e.target })));
    case "SovietTacticsApplied": {
      const used = e.tactics.filter((x) => x.applies).map((x) => x.card ? `${x.name} (${x.card.toUpperCase()})` : x.name);
      // Step 3 of a German attack: the card drawn for the Soviet defense (12.3).
      if (e.defense) {
        if (!e.card) return line(esc(t(e.noCard ?? msg("combat.noCard.noCards"))));
        return line(used.length ? t("log.defense.tactics", { hex: e.target, tactics: used }) : t("log.defense.noEffect", { hex: e.target, card: card(e.card.id) }));
      }
      return line(used.length ? t("log.attack.tactics", { hex: e.target, tactics: used })
        : esc(t("log.attack.noTactics", { hex: e.target, why: e.noCard ?? "" })));
    }
    case "ActivationNamed": {
      const a = e.activation, corps = a.corps ? msg(dynamicKey(`names.corps.${a.corps}`)) : null;
      if (!("hex" in a)) return line(esc(t("log.activation.corps", { corps: corps! })));
      return line(esc(corps ? t("log.activation.kampfgruppeCorps", { corps, hex: a.hex, range: a.range })
        : t("log.activation.kampfgruppe", { hex: a.hex, range: a.range })));
    }
    case "SovietHitTaken": {
      const h = e.hit, base = { n: h.n, hex: e.target };
      if (h.priority === "12.75") return line(t("log.defense.hit.second", base));
      // The step itself follows (StepRemoved, or the unit eliminated).
      if (h.priority === "A") return line(t("log.defense.hit.step", base));
      if (h.priority === "B") return line(t("log.defense.hit.retreat", base));
      const hold = { ...base, chance: h.hold?.chance ?? 0, roll: h.hold?.roll ?? 0 };
      return line(t(h.result === "step" ? "log.defense.hit.holds" : "log.defense.hit.gives", hold));
    }
    case "GermanAdvanced":
      return line(esc(t("log.attack.germanAdvanced", { units: e.units.map(name), from: e.from, to: e.to })));
    case "ReinforcementMoved":
      return line(esc(t(e.defense ? "log.defense.reinforce" : "log.attack.reinforce", { unit: name(e.unit), hex: e.hex })));
    case "CombatTargetChosen":
      return line(t("log.attack.target", { hex: e.hex }));
    case "GermanTacticsPlayed": {
      const tactics = e.tactics.map((x) => msg(dynamicKey(`names.tactic.${x}`)));
      if (e.joined?.length) return line(esc(t("log.attack.germanJoined", { tactics, units: e.joined.map(name) })));
      if (e.skipped) return line(esc(t("log.attack.germanSkipped", { why: e.skipped })));
      return line(e.tactics.length ? esc(t("log.attack.german", { tactics })) : t("log.attack.germanNone"));
    }
    case "StepRestored":
      // A replacement step: its ReplacementAssigned line says it all.
      return e.replacement ? null : line(esc(t("log.attack.restored", { unit: name(e.unit) })));
    case "CombatChitsDrawn":
      return line(t("log.attack.chits", { count: e.chits }));
    // The combat chit cup (D20): the chits drawn and what goes back in the cup.
    case "ChitCupReady":
      return line(t("log.chits.ready", { count: e.chits }));
    case "ChitsDrawnFromCup": {
      const chits = e.chits.map((id) => msg("log.chits.chit", { id }));
      return line(t(e.replacement ? "log.chits.replacement" : e.extra ? "log.chits.extra" : "log.chits.drawn", { count: e.chits.length, chits, hex: e.target }));
    }
    case "ChitRemoved":
      return line(t(e.redraw ? "log.chits.removedRedraw" : "log.chits.removed", { chit: msg("log.chits.chit", { id: e.chit }) }));
    case "ChitCupReplenished":
      if (e.chit === undefined) return line(t("log.chits.endOfTurn", { count: e.returned }));
      return line(t(e.returned ? "log.chits.dark" : "log.chits.darkNone", { count: e.returned, chit: msg("log.chits.chit", { id: e.chit }) }));
    case "CombatHitsEntered":
      return line(t("log.attack.hits", { german: e.hits.german, soviet: e.hits.soviet, chitsGerman: e.chitHits.german, chitsSoviet: e.chitHits.soviet }));
    case "GermanLossesChosen":
      return line(e.disperse ? t("log.attack.lossesDispersed", { count: e.steps }) : t("log.attack.losses", { steps: e.steps, hexes: e.retreat }));
    case "RetreatEntered":
      return line(esc(t(e.costsStep ? "log.attack.retreatStep" : "log.attack.retreat", { units: e.units.map(name), from: e.from, to: e.to, priority: e.priority })));
    case "GermanHitsApplied":
      return line(t(e.attack ? "log.attack.appliedGerman" : "log.attack.applied"));
    case "SovietLossesApplied": {
      const r = e.report, hit = [...(r.first ? [r.first.unit] : []), ...r.removed];
      return line(esc(hit.length || r.dispersed.length ? t("log.attack.sovietLosses", { hex: e.target, units: [...hit, ...r.dispersed.map((d) => msg("log.dispersedUnit", { unit: name(d) }))].map((u) => (typeof u === "string" ? name(u) : u)) })
        : t("log.attack.sovietNoLoss", { hex: e.target })));
    }
    case "AdvanceChecked": {
      const c = e.check;
      if (!c.hex || (c.reason && c.chance == null)) return line(esc(t("log.attack.noAdvance", { unit: name(c.unit), why: c.reason ?? msg("advance.no.secondHex") })));
      if (c.chance === "advance") return line(esc(t("log.attack.advanced", { unit: name(c.unit), hex: c.hex, route: c.route! })));
      if (typeof c.chance === "number" && c.roll !== undefined)
        return line(esc(t(c.advanced ? "log.attack.advancedRoll" : "log.attack.stays", { unit: name(c.unit), hex: c.hex, route: c.route!, roll: c.roll, need: c.chance })));
      return line(esc(t("log.attack.full", { unit: name(c.unit), hex: c.hex, route: c.route ?? "", count: c.occupants ?? 2 })));
    }
    case "CombatEnded":
      return line(t("log.attack.ended", { hex: e.target }));
    // Task 4.6: VPs, garrisons, replacements, ground, victory, German events.
    case "VictoryPointsChanged":
      return line(esc(t(`log.vpChange.${e.why}`, { hex: hexName(e.hex), from: e.from, to: e.to })));
    case "GarrisonsPlaced":
      return line(garrisonTrace(e));
    case "GarrisonSet":
      return line(esc(t(e.placed ? "log.garrison.placed" : "log.garrison.removed", { hex: hexName(e.hex), reason: e.reason, rule: e.rule })));
    case "GarrisonsChecked":
      return e.removed.length
        ? line(esc(t("log.garrison.checkedRemoved", { removed: { list: e.removed.map((r) => msg("log.garrison.hexWhy", { hex: r.hex, reason: r.reason })), separator: "semicolon" } })))
        : e.kept.length ? line(t("log.garrison.checkedKept", { count: e.kept.length })) : null;
    case "ReplacementAssigned": {
      const by = e.side === "german" ? msg("log.replacement.byYou") : e.army ? msg("log.replacement.byArmy", { army: armyName(e.army) })
        : msg("log.replacement.byFront", { front: frontName(e.front!) });
      const params = { unit: name(e.unit), by, priority: e.priority, rule: e.rule };
      const text = t(isHex(e.from) ? "log.replacement.flipped" : "log.replacement.rebuilt", params)
        + (e.tied && e.tied.length > 1 ? t("log.replacement.tied", { units: e.tied.map(name) }) : "")
        + (e.refused?.length ? t("log.replacement.refused", { units: { list: e.refused.map((r) => msg("log.replacement.unitWhy", { unit: name(r.unit), reason: r.reason })), separator: "semicolon" } }) : "");
      return line(esc(text));
    }
    case "GroundMarkersPlaced":
      return line(t("log.ground.placed", { first: e.turns[0], last: e.turns[e.turns.length - 1], aside: e.aside }));
    case "GroundRevealed":
      return line(t("log.ground.revealed", { turn: e.turn, ground: msg(`ground.${e.ground}`) }));
    case "HeavyMudTurn":
      return line(t(e.stavkaRemoved ? "log.ground.heavyMudStavka" : "log.ground.heavyMud", { turn: e.turn }));
    case "VictoryChecked": {
      const levels = {
        turn: e.turn, vp: e.vp, kharkov: sideName(e.kharkov), below: e.victory.below,
        defeat: e.defeat.atLeast !== undefined ? msg("log.victory.atLeast", { vp: e.defeat.atLeast }) : msg("log.victory.above", { vp: e.defeat.above! }),
      };
      return line(t(e.result ? "log.victory.ends" : "log.victory.goesOn", levels));
    }
    case "VictorySkipped":
      return line(t("log.victory.skipped", { turn: e.turn }));
    case "GameEnded":
      return line(t("log.victory.result", { result: resultName(e.result) }));
    case "GermanEventPlayed":
      if (e.event === "stavkaConfused") return line(t("log.event.stavkaConfused", { cards: (e.cards ?? []).map(card) }));
      if (e.event === "okwExpedites") return line(esc(t("log.event.okwExpedites", { count: e.units?.length ?? 0 })));
      return line(t("log.event.airInterdiction", { hex: e.hex ?? "" }));
  }
}

/** "German operational victory", "German tactical defeat", "Draw" (17.3, 18.35). */
export const resultName = (r: { outcome: "victory" | "defeat" | "draw"; level?: string }): Message =>
  r.outcome === "draw" ? msg("result.draw") : msg(dynamicKey(`result.${r.outcome}.${r.level}`));

/**
 * The garrison placement process (15.1, 15.11): one line for what was placed, each hex checked
 * listed under it, in the order of the process, with the requirement that failed (example p44).
 */
function garrisonTrace(e: Extract<GameEvent, { type: "GarrisonsPlaced" }>): string {
  // Placed and still there at the end of the step; those removed again by a later placement apart.
  const removed = e.checks.flatMap((c) => c.removes ?? []);
  const placed = e.checks.filter((c) => c.placed && !removed.includes(c.hex)).map((c) => c.hex);
  const head = e.front
    ? t(placed.length ? "log.garrison.frontPlaced" : "log.garrison.frontNone", { front: frontName(e.front), hexes: placed })
    : t(placed.length ? "log.garrison.phasePlaced" : "log.garrison.phaseNone", { hexes: placed });
  const rows = e.checks.map((c) => `<li class="${c.placed ? "yes" : "no"}"><b>${c.hex}</b> ${esc(t(c.placed ? "log.garrison.yes" : "log.garrison.no", { reason: c.reason }))}` +
    (c.removes?.length ? esc(t("log.garrison.removes", { hexes: c.removes })) : "") + `</li>`).join("");
  return esc(head) + (removed.length ? esc(t("log.garrison.removedBy", { hexes: removed })) : "")
    + (rows ? `<details class="garrison-trace"><summary>${t("log.garrison.details", { count: e.checks.length })}</summary><ol>${rows}</ol></details>` : "");
}

/**
 * The log, one turn at a time (filter above it) or all turns; each turn's impulses in panels,
 * newest first, their lines in play order (Q130-Q133). An undo removes the lines of the step it
 * takes back; refused commands stay (they changed nothing). A click on a bot decision line shows
 * its "Why this move" slip.
 */
export function mountLogPanel(root: HTMLElement, session: GameSession, onDecision: (d: Decision, line: HTMLLIElement) => void) {
  const decisions = new WeakMap<HTMLLIElement, Decision>();
  root.addEventListener("click", (e) => {
    const li = (e.target as Element).closest("li");
    const d = li && decisions.get(li);
    if (d) onDecision(d, li);
  });
  root.addEventListener("keydown", (e) => {
    const li = (e.target as Element).closest("li");
    const d = li && decisions.get(li);
    if (d && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onDecision(d, li); }
  });

  // The turn filter: one turn, or all of them.
  const bar = document.createElement("label");
  bar.className = "log-filter";
  bar.innerHTML = `<span>${t("log.filter.label")}</span><select></select>`;
  const select = bar.querySelector("select")!;
  root.before(bar);
  /** The turn shown, or every turn. */
  let shown: number | "all" = session.state.turn;

  const turnGroup = (turn: number) => {
    let group = root.querySelector<HTMLElement>(`:scope > [data-turn="${turn}"]`);
    if (group) return group;
    group = document.createElement("section");
    group.className = "log-turn";
    group.dataset.turn = String(turn);
    group.innerHTML = `<h3 class="log-turn-head">${t("log.filter.turn", { turn })}</h3><ol class="log"></ol>`;
    // Newest turn first.
    const later = [...root.children].find((g) => Number((g as HTMLElement).dataset.turn) < turn);
    root.insertBefore(group, later ?? null);
    return group;
  };
  const turnList = (turn: number) => turnGroup(turn).querySelector<HTMLOListElement>(":scope > ol")!;
  /** The panel of an impulse (Q130), created closed or open as the filter wants it. */
  const panel = (turn: number, side: ImpulseSide, n: number) => {
    const list = turnList(turn), key = `${side}-${n}`;
    let li = list.querySelector<HTMLLIElement>(`:scope > [data-impulse="${key}"]`);
    if (!li) {
      li = document.createElement("li");
      li.className = `log-impulse ${side}`;
      li.dataset.impulse = key;
      li.innerHTML = `<details${openByDefault(turn) ? " open" : ""}><summary>${t(`log.impulse.${side}`, { n })}</summary><ol class="log"></ol></details>`;
      list.prepend(li);
    }
    return li;
  };
  /** Q133: panels open in the current turn and with all turns shown, closed in a past turn. */
  const openByDefault = (turn: number) => shown === "all" || turn === session.state.turn;

  /** The turn on screen: a new choice sets its panels open or closed (Q133); the same one keeps them as they are. */
  let displayed: number | "all" | null = null;
  const show = (turn: number | "all") => {
    const reset = turn !== displayed;
    shown = displayed = turn;
    for (const g of root.children as HTMLCollectionOf<HTMLElement>) {
      const n = Number(g.dataset.turn);
      g.hidden = turn !== "all" && n !== turn;
      g.querySelector<HTMLElement>(".log-turn-head")!.hidden = turn !== "all";
      if (reset) for (const d of g.querySelectorAll<HTMLDetailsElement>(":scope > ol > .log-impulse > details")) d.open = openByDefault(n);
    }
    select.value = String(turn);
  };
  /** The filter's choices: all turns, then each turn with lines, newest first. */
  const refreshFilter = () => {
    const turns = [...root.children].map((g) => Number((g as HTMLElement).dataset.turn));
    const current = session.state.turn;
    select.innerHTML = `<option value="all">${t("log.filter.all")}</option>` +
      turns.map((n) => `<option value="${n}">${t(n === current ? "log.filter.current" : "log.filter.turn", { turn: n })}</option>`).join("");
    if (shown !== "all" && !turns.includes(shown)) shown = current;
    show(shown);
  };
  select.addEventListener("change", () => show(select.value === "all" ? "all" : Number(select.value)));

  /** A line outside the impulse panels, newest first, in the current turn. */
  const add = (html: string, cls = "") => {
    const li = document.createElement("li");
    li.innerHTML = html;
    li.className = cls;
    turnList(session.state.turn).prepend(li);
    return li;
  };
  /** Lines of each step that changed the state, in the order of the undo history. */
  const steps: HTMLLIElement[][] = [];
  /** The lines of one step; refused commands' lines are not part of the step (Undo leaves them). */
  const write = (before: GameState, events: GameEvent[], after: GameState, fresh = true): HTMLLIElement[] => {
    const lines: HTMLLIElement[] = [], all: HTMLLIElement[] = [];
    // A set-up adjustment is one step: its own actions are listed under it, in play order.
    // So is a Soviet impulse, and the start of a turn.
    const grouped = ["SetUpAdjustmentApplied", "SovietCardsDrawn", "TurnStarted", "ReservePhaseStarted", "GermanHitsApplied", "CombatEnded", "CombatHitsEntered"].includes(events[0]?.type);
    for (const [i, e] of events.entries()) {
      const line = describe(e, session.engine);
      if (!line) continue;
      // The state tags that weighed on it (task 4.6b, Q88).
      const marks = tagMarks(e.tags), fold = line.html.indexOf("<details");
      const html = fold < 0 ? line.html + marks : line.html.slice(0, fold) + marks + line.html.slice(fold);
      const li = document.createElement("li");
      li.innerHTML = html;
      li.className = [line.refused && "refused", fresh && "fresh", grouped && i > 0 && "sub"].filter(Boolean).join(" ");
      if (e.type === "DecisionTraced") {
        decisions.set(li, e);
        li.classList.add("decision");
        li.tabIndex = 0;
        li.title = t("log.showWhy");
      }
      all.push(li);
      if (!line.refused) lines.push(li);
    }
    if (!all.length) return lines;
    const at = logPlace(before, events, after);
    if (at.impulse) {
      // In a panel, play order (Q133 a); a panel getting a new line opens (Q133 d).
      const p = panel(at.turn, at.impulse.side, at.impulse.n);
      p.querySelector("ol")!.append(...all);
      if (fresh) p.querySelector("details")!.open = true;
    } else turnList(at.turn).prepend(...(grouped ? all : all.reverse()));
    // A new line in a turn not shown: the filter goes to it (Q133 b, Next turn).
    if (fresh && shown !== "all" && shown !== at.turn) shown = at.turn;
    return lines;
  };
  /** Panels and turns left empty by an undo go. */
  const prune = () => {
    for (const li of root.querySelectorAll(".log-impulse")) if (!li.querySelector("details > ol > li")) li.remove();
    for (const g of [...root.children]) if (!g.querySelector("li")) g.remove();
  };

  add(t("log.newGame"));
  refreshFilter();
  let last = session.state;
  session.subscribe((state, events, undo) => {
    const before = last;
    last = state;
    if (undo) { steps.pop()?.forEach((li) => li.remove()); prune(); refreshFilter(); return; }
    const lines = write(before, events, state);
    // One entry per state change, even one without a line, so that Undo takes back the right lines.
    if (session.depth > steps.length) steps.push(lines);
    refreshFilter();
  });

  // A loaded game (task 5.2): the log written again from the steps replayed, then the load's own lines.
  let loaded: { intro: string; notes: string[] } | null = null;
  session.onRestore(() => {
    root.replaceChildren();
    steps.length = 0;
    shown = session.state.turn;
    displayed = null;
    turnList(session.start.turn).prepend(Object.assign(document.createElement("li"), { innerHTML: loaded?.intro ?? t("log.newGame") }));
    for (const { before, events, after } of session.entries()) steps.push(write(before, events, after, false));
    for (const note of loaded?.notes ?? []) add(note, "fresh");
    loaded = null;
    last = session.state;
    refreshFilter();
  });
  return {
    /** A line outside the undo history (a game saved). */
    note(html: string) { add(html, "fresh"); refreshFilter(); },
    /** The first line and the closing lines of the log written for the next loaded game. */
    onLoad(intro: string, notes: string[]) { loaded = { intro, notes }; },
  };
}
