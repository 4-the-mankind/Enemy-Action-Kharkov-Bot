// The Soviet VP gauge of the turn bar and its sheet (task 5.17, Q192): the zones of the
// calendar space (18.35), what the victory check at the end of the turn would give if the VPs
// stay so, and the VPs gained and lost this turn (17.1), read from the steps' events like the log.
import { hexName } from "../../engine/objectives";
import type { GameEvent, GameResult, GameState, Outlook, VictoryLevel } from "../../engine/types";
import type { CalendarSpace } from "../../engine/victory";
import { dynamicKey, msg, type Message } from "../../i18n/message";

/** The gauge's zones (18.35): a German victory up to `victoryMax` VPs, a defeat from `defeatMin`. */
export interface VpZones { victoryMax: number; victoryLevel: VictoryLevel; defeatMin: number; defeatLevel: VictoryLevel }

/** The zones of a calendar space; null without Victory Levels (before GT 4). */
export function vpZones(space: CalendarSpace | undefined): VpZones | null {
  if (!space?.victory || !space.defeat) return null;
  const { victory, defeat } = space;
  return { victoryMax: victory.below - 1, victoryLevel: victory.level, defeatMin: defeat.atLeast ?? (defeat.above ?? Infinity) + 1, defeatLevel: defeat.level };
}

/** A hex whose VPs changed hands this turn, net: `town` for a town or city, else a map-edge VP hex. */
export interface VpChange { hex: string; delta: number; town: boolean }

/**
 * The net VP change of each hex during `turn`, in the order of their first change. A step
 * belongs to the turn its state ends in: the Supply Phase of a new turn counts for that turn.
 */
export function turnVpChanges(steps: readonly { events: readonly GameEvent[]; after: GameState }[], turn: number): VpChange[] {
  const out = new Map<string, VpChange>();
  for (const { events, after } of steps) {
    if (after.turn !== turn) continue;
    for (const e of events) {
      if (e.type !== "VictoryPointsChanged") continue;
      const c = out.get(e.hex) ?? { hex: e.hex, delta: 0, town: e.why === "town" };
      c.delta += e.to - e.from;
      out.set(e.hex, c);
    }
  }
  return [...out.values()].filter((c) => c.delta !== 0);
}

/** "+2", "−1" (a true minus sign), "±0". */
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "±0");

/** Color of the result: blue victory, red defeat, amber draw, grey otherwise. */
export type VpResultClass = "victory" | "defeat" | "draw" | "goesOn" | "none";

export interface VpSheet {
  title: Message;
  result: { cls: VpResultClass; text: Message; final: boolean };
  /** The levels of the turn, and why no German victory is possible (Kharkov Soviet-owned). */
  lines: Message[];
  change: Message;
}

const resultName = (r: Pick<GameResult, "outcome" | "level">): Message =>
  r.outcome === "draw" ? msg("result.draw") : msg(dynamicKey(`result.${r.outcome}.${r.level}`));

/**
 * The sheet under the gauge: the VPs, what the check at the end of the turn gives if they stay
 * so (or why there is none, or the result of a game over), the levels and this turn's changes.
 */
export function vpSheet(state: GameState, outlook: Outlook, zones: VpZones | null, kharkov: "german" | "soviet", changes: VpChange[]): VpSheet {
  const total = changes.reduce((n, c) => n + c.delta, 0);
  const change = changes.length
    ? msg("vpSheet.turnChange", {
      delta: signed(total),
      changes: changes.map((c) => msg("vpSheet.change", { place: c.town ? hexName(c.hex) : msg("vpSheet.edgeHex", { hex: c.hex }), delta: signed(c.delta) })),
    })
    : msg("vpSheet.noChange");
  if (state.result) {
    return { title: msg("vpSheet.titleOver", { vp: state.vp, turn: state.result.turn }), result: { cls: state.result.outcome, text: resultName(state.result), final: true }, lines: [], change };
  }
  const title = msg("vpSheet.title", { vp: state.vp, turn: state.turn });
  if (!outlook.check) return { title, result: { cls: "none", text: msg(`vpSheet.noCheck.${outlook.why}`), final: false }, lines: [], change };
  const lines: Message[] = [];
  if (zones) {
    lines.push(msg("vpSheet.victoryAt", { level: msg(`vpSheet.level.${zones.victoryLevel}`), vp: zones.victoryMax }));
    lines.push(msg("vpSheet.defeatAt", { level: msg(`vpSheet.level.${zones.defeatLevel}`), vp: zones.defeatMin }));
  }
  if (kharkov === "soviet") lines.push(msg("vpSheet.kharkovSoviet"));
  const text = outlook.outcome === "goesOn" ? msg("vpSheet.goesOn") : resultName({ outcome: outlook.outcome, level: outlook.level });
  return { title, result: { cls: outlook.outcome, text, final: false }, lines, change };
}
