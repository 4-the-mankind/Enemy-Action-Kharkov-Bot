// German reserve deployment (7.1-7.3, task 5.15; Q173, Q179-Q181). A German unit the player
// drags from the Reserve Units box to a hex is deployed by the first method that allows the
// hex: tactical, then strategic (7.1). The player names no method (Q179): each unit takes its
// own (example p13: "some or all the units using strategic deployment"). Units dropped
// together go in one after the other, in any order (7.2): one placed counts at once for the
// next. The card played is not entered (D14): what it deploys is not checked, only the hexes.
// During the Reserve Phase (Q181), only the delayed reserves deploy (7.3). Alt + drag places
// units without these checks (corrections).
import type { GermanArmy, Unit } from "../core/units";
import { dynamicKey, msg, type Message } from "../i18n/message";
import type { Board } from "./board";
import type { Movement } from "./movement";
import type { PendingRules } from "./pending";
import { isHex, type DeployMethod, type GameState } from "./types";

export interface ReserveDeploymentData {
  board: Board;
  movement: Movement;
  rules: PendingRules;
  /** Units used in the solo game. */
  units: readonly Unit[];
  unit(id: string): Unit | undefined;
}

/** 7.1: hexes from the enemy for a tactical deployment, for a strategic one, and on a German map edge (both). */
const TACTICAL_GAP = 3, STRATEGIC_GAP = 5, EDGE_GAP = 2;
/** 7.1: a tactical deployment within three hexes of a unit of the same corps (else of the same army). */
const NEAR = 3;
/** 7.3: a reserve deploys without a card two game-turns after its printed game-turn. */
const DELAY = 2;

/** The nearest enemy of some kind: its hex and the distance (9.3). */
interface Nearest { at: string; dist: number }

/** What a unit may do in a position, before any unit dropped with it is placed. */
interface Analysis {
  army: GermanArmy | undefined;
  corps: string;
  /** Hexes open to a tactical deployment but for the corps or army rule. */
  tacticalBase: Set<string>;
  strategic: Set<string>;
  /** Hexes within three hexes of a unit of its corps, of its army, on the map. */
  corpsNear: Set<string>;
  armyNear: Set<string>;
  /** Some hex is open to a tactical deployment near its corps: the army does not count then (7.1). */
  corpsPossible: boolean;
  armyPossible: boolean;
}

/** The enemies a deployment keeps away from, in one position. */
interface Enemies {
  units: Map<string, Nearest>;
  towns: Map<string, Nearest>;
  garrisons: Map<string, Nearest>;
}

export type ReserveDeployment = ReturnType<typeof createReserveDeployment>;

export function createReserveDeployment({ board, movement, rules, units, unit }: ReserveDeploymentData) {
  const name = (id: string) => unit(id)?.designation ?? id;
  // Until the dev has painted the army areas (Q180), the area rule cannot be checked: left out.
  const areasPainted = board.hexes.some((h) => board.hex(h).germanArmyArea);
  const inArea = (hex: string, army: GermanArmy | undefined) => !areasPainted || (!!army && board.hex(hex).germanArmyArea === army);
  const germanEdge = (hex: string) => board.hex(hex).mapEdge === "german";
  const clear = (hex: string) => (board.hex(hex).terrain ?? "clear") === "clear";

  /** True for German units all in the Reserve Units box: their drop on a hex is a deployment (7.1). */
  function checked(state: GameState, ids: string[]): boolean {
    return ids.length > 0 && ids.every((id) => unit(id)?.side === "german" && state.units[id]?.at === "reserve");
  }

  /**
   * 7.3 [GT 3+]: the full-strength German reserves printed two game-turns before this one or
   * earlier, which deploy in the Reserve Phase without a card. A unit back from the eliminated
   * box (16.1) is reduced, so it never is one.
   */
  function delayed(state: GameState): string[] {
    return units.filter((u) => u.side === "german" && u.entryTurn !== null && u.entryTurn <= state.turn - DELAY
      && state.units[u.id]?.at === "reserve" && state.units[u.id].face === "front").map((u) => u.id);
  }

  /** For each hex within `max` of one of the sources, the nearest source (lowest hex on a tie). */
  function nearest(sources: string[], max: number): Map<string, Nearest> {
    const out = new Map<string, Nearest>();
    for (const at of [...new Set(sources)].sort())
      for (const [hex, dist] of board.distancesFrom(at)) {
        if (dist >= max) continue;
        const cur = out.get(hex);
        if (!cur || dist < cur.dist) out.set(hex, { at, dist });
      }
    return out;
  }

  const enemiesCache = new WeakMap<GameState, Enemies>();
  /** 7.1: the non-isolated Soviet units, the Soviet towns and cities, the garrisons. */
  function enemies(state: GameState): Enemies {
    let e = enemiesCache.get(state);
    if (e) return e;
    const soviets = Object.entries(state.units).filter(([id, s]) => unit(id)?.side === "soviet" && isHex(s.at) && rules.supplyStatus(state, id) !== "isolated");
    const towns = board.hexes.filter((h) => movement.townOwner(state, h) === "soviet");
    e = {
      units: nearest(soviets.map(([, s]) => s.at), STRATEGIC_GAP),
      towns: nearest(towns, STRATEGIC_GAP),
      garrisons: nearest(board.hexes.filter((h) => rules.garrisonAt(state, h)), STRATEGIC_GAP),
    };
    enemiesCache.set(state, e);
    return e;
  }

  const gapOf = (hex: string, method: DeployMethod) => (germanEdge(hex) ? EDGE_GAP : method === "tactical" ? TACTICAL_GAP : STRATEGIC_GAP);
  const tooClose = (m: Map<string, Nearest>, hex: string, gap: number) => {
    const n = m.get(hex);
    return n && n.dist < gap ? n : null;
  };

  /** 7.1, tactical: a supply head (German map edge or road, 13.1), or a clear hex next to one. */
  function tacticalPlace(heads: ReadonlySet<string>, hex: string): boolean {
    return heads.has(hex) || (clear(hex) && board.neighbors(hex).some((n) => heads.has(n.hex) && board.areAdjacent(hex, n.hex)));
  }

  /** Hexes within three hexes of the German units on the map of which `same` holds. */
  function near(state: GameState, same: (u: Unit) => boolean): Set<string> {
    const out = new Set<string>();
    for (const [id, s] of Object.entries(state.units)) {
      const u = unit(id);
      if (!u || u.side !== "german" || !isHex(s.at) || !same(u)) continue;
      for (const [hex, dist] of board.distancesFrom(s.at)) if (dist <= NEAR) out.add(hex);
    }
    return out;
  }

  const analysisCache = new WeakMap<GameState, Map<string, Analysis>>();
  function analysis(state: GameState, id: string): Analysis {
    let byId = analysisCache.get(state);
    const cached = byId?.get(id);
    if (cached) return cached;
    const u = unit(id)!;
    const heads = rules.supplyHeads(state, "german");
    const e = enemies(state);
    const tacticalBase = new Set<string>(), strategic = new Set<string>();
    for (const hex of board.hexes) {
      if (!inArea(hex, u.germanArmy) || rules.garrisonAt(state, hex)) continue;
      const t = gapOf(hex, "tactical"), s = gapOf(hex, "strategic");
      if (tacticalPlace(heads, hex) && !tooClose(e.units, hex, t) && !tooClose(e.towns, hex, t)) tacticalBase.add(hex);
      if (heads.has(hex) && !tooClose(e.units, hex, s) && !tooClose(e.towns, hex, s) && !tooClose(e.garrisons, hex, s)) strategic.add(hex);
    }
    const corpsNear = near(state, (o) => o.armyOrCorps === u.armyOrCorps);
    const armyNear = near(state, (o) => !!u.germanArmy && o.germanArmy === u.germanArmy);
    const a: Analysis = {
      army: u.germanArmy, corps: u.armyOrCorps, tacticalBase, strategic, corpsNear, armyNear,
      corpsPossible: [...tacticalBase].some((h) => corpsNear.has(h)),
      armyPossible: [...tacticalBase].some((h) => armyNear.has(h)),
    };
    if (!byId) analysisCache.set(state, (byId = new Map()));
    byId.set(id, a);
    return a;
  }

  /**
   * The method that deploys the unit in the hex, the units in `placed` (dropped with it) being
   * there already (7.2), or null. Tactical first: near a unit of its corps; near one of its army
   * only if no hex near its corps is open (7.1).
   */
  function method(state: GameState, id: string, hex: string, placed: string[]): DeployMethod | null {
    const a = analysis(state, id);
    if (a.tacticalBase.has(hex)) {
      const corpsHere = placed.some((p) => unit(p)!.armyOrCorps === a.corps);
      const armyHere = placed.some((p) => !!a.army && unit(p)!.germanArmy === a.army);
      if (corpsHere || (a.corpsPossible ? a.corpsNear.has(hex) : a.armyNear.has(hex) || armyHere)) return "tactical";
    }
    return a.strategic.has(hex) ? "strategic" : null;
  }

  /** The units dropped together, placed in some order (7.2); each one's method, or null. */
  function methods(state: GameState, ids: string[], hex: string): Record<string, DeployMethod> | null {
    for (const order of orders(ids)) {
      const out: Record<string, DeployMethod> = {};
      const placed: string[] = [];
      for (const id of order) {
        const m = method(state, id, hex, placed);
        if (!m) break;
        out[id] = m;
        placed.push(id);
      }
      if (placed.length === order.length) return out;
    }
    return null;
  }

  /** Why these German reserves may not deploy in the hex, or null. Other drops: null. */
  function whyNot(state: GameState, ids: string[], hex: string): Message | null {
    if (!isHex(hex) || !checked(state, ids)) return null;
    // Q181: in the Reserve Phase, only the delayed reserves deploy (7.3).
    if (state.reservePhase) {
      const ok = new Set(delayed(state));
      const late = ids.find((id) => !ok.has(id));
      if (late) return msg("reject.deploy.notDelayed", { unit: name(late), turn: state.turn - DELAY });
    }
    for (const id of ids) {
      const army = unit(id)!.germanArmy;
      if (!inArea(hex, army)) return msg("reject.deploy.area", { unit: name(id), hex, army: msg(dynamicKey(`names.germanArmy.${army}`)) });
    }
    // 7.2: stacking limits observed (10.4).
    if (!movement.canEndIn(state, hex, ids)) return msg("reject.deploy.stacking", { hex });
    if (methods(state, ids, hex)) return null;
    // The first unit that finds no method, in the order given (the others placed before it).
    const placed: string[] = [];
    for (const id of ids) {
      if (!method(state, id, hex, placed)) return refusal(state, id, hex);
      placed.push(id);
    }
    return refusal(state, ids[0], hex);
  }

  /** Q179: the reason of each method, one after the other. */
  function refusal(state: GameState, id: string, hex: string): Message {
    return msg("reject.deploy.both", { unit: name(id), hex, tactical: whyNotTactical(state, id, hex), strategic: whyNotStrategic(state, hex) });
  }

  function distanceReason(key: "enemyUnit" | "enemyTown" | "garrison", n: Nearest, gap: number): Message {
    return msg(dynamicKey(`reject.deploy.reason.${key}`), { count: n.dist, at: n.at, gap });
  }

  function whyNotTactical(state: GameState, id: string, hex: string): Message {
    const a = analysis(state, id), e = enemies(state), gap = gapOf(hex, "tactical");
    if (!tacticalPlace(rules.supplyHeads(state, "german"), hex)) return msg("reject.deploy.reason.tacticalPlace");
    const u = tooClose(e.units, hex, gap);
    if (u) return distanceReason("enemyUnit", u, gap);
    const t = tooClose(e.towns, hex, gap);
    if (t) return distanceReason("enemyTown", t, gap);
    if (a.corpsPossible) return msg("reject.deploy.reason.corps", { corps: a.corps });
    if (a.armyPossible) return msg("reject.deploy.reason.army", { army: msg(dynamicKey(`names.germanArmy.${a.army}`)) });
    return msg("reject.deploy.reason.noneNear", { corps: a.corps });
  }

  function whyNotStrategic(state: GameState, hex: string): Message {
    const e = enemies(state), gap = gapOf(hex, "strategic");
    if (!rules.supplyHeads(state, "german").has(hex)) return msg("reject.deploy.reason.strategicPlace");
    const u = tooClose(e.units, hex, gap);
    if (u) return distanceReason("enemyUnit", u, gap);
    const t = tooClose(e.towns, hex, gap);
    if (t) return distanceReason("enemyTown", t, gap);
    const g = tooClose(e.garrisons, hex, gap);
    if (g) return distanceReason("garrison", g, gap);
    return msg("reject.deploy.reason.strategicPlace");
  }

  /**
   * Where the units carried together may deploy (to light the hexes during a drag): the hex and
   * the method of the unit placed first, tactical when every unit deploys tactically.
   */
  function hexes(state: GameState, ids: string[]): Map<string, DeployMethod> {
    const out = new Map<string, DeployMethod>();
    if (!checked(state, ids)) return out;
    if (state.reservePhase) {
      const ok = new Set(delayed(state));
      if (ids.some((id) => !ok.has(id))) return out;
    }
    // The unit placed first deploys alone: its hexes hold every answer.
    const candidates = new Set<string>();
    for (const id of ids) {
      const a = analysis(state, id);
      for (const h of a.strategic) candidates.add(h);
      for (const h of a.tacticalBase) if (method(state, id, h, []) === "tactical") candidates.add(h);
    }
    for (const hex of candidates) {
      // canEndIn: stacking (7.2, 10.4), and no Soviet unit in the hex (10.1).
      if (!ids.every((id) => inArea(hex, unit(id)!.germanArmy)) || !movement.canEndIn(state, hex, ids)) continue;
      const m = methods(state, ids, hex);
      if (m) out.set(hex, Object.values(m).every((x) => x === "tactical") ? "tactical" : "strategic");
    }
    return out;
  }

  return { checked, delayed, whyNot, methods, hexes, areasPainted };
}

/** Every order of the units (three at most in a hex, 10.4): six orders at most. */
function orders(ids: string[]): string[][] {
  if (ids.length <= 1) return [ids];
  return ids.flatMap((id, i) => orders([...ids.slice(0, i), ...ids.slice(i + 1)]).map((rest) => [id, ...rest]));
}
