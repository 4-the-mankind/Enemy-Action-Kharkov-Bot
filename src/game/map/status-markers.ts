// Status markers of a unit (task 5.14): supply (13.2), dispersed and Improved Position (14.2),
// drawn as round badges on its counter, on the map (units-plane.ts) and in the inspector stack
// (stack-list.ts, Q169), with the same geometry.
import type { Engine } from "../../engine/engine";
import type { GameState } from "../../engine/types";
import { t } from "../../i18n/i18n";
import { staticUrl } from "../../ui/static-url";

export const OTHERS = staticUrl("assets/counters/others/");

/** Counter side on the map, in grid px (a hex is about 190 grid px flat to flat). */
export const COUNTER = 150;
/**
 * Status badges (Q166-Q167): round crops of the marker scans with a white ring, in a row along the
 * counter's top band, from its top left corner. Diameter, distance between centers, margin, center
 * height, in grid px of a counter of COUNTER.
 */
export const BADGE = 42;
export const BADGE_STEP = 44;
export const BADGE_MARGIN = 8;
export const BADGE_Y = 25;
/**
 * Where the round symbol sits in each side's marker scans (fractions of the image): German scans fill
 * the image; Soviet "-sml" scans hold a smaller counter in the bottom left corner.
 */
export const BADGE_FRAME = { german: { cx: 0.5, cy: 0.5, d: 0.8 }, soviet: { cx: 0.37, cy: 0.62, d: 0.55 } };

const DISPERSED_IMAGE = { german: "marker-germandispersed.png", soviet: "marker-sovietdispersed-sml.png" };
/** Supply markers (13.2). */
const SUPPLY_IMAGE = {
  german: { outOfSupply: "marker-germanoos.png", isolated: "marker-germanisolated.png" },
  soviet: { outOfSupply: "marker-sovietoos10-sml.png", isolated: "marker-sovietisolated-sml.png" },
};
/** Improved Position markers (14.2). */
export const IP_IMAGE = { german: "marker-germanimprvdposit.png", soviet: "marker-sovietimprvdposit-sml.png" };

/** A marker on a unit: its image URL and its name. */
export type StatusMarker = { img: string; title: string };

/**
 * The markers of a unit, in badge order: supply, dispersed, Improved Position (it belongs to every
 * unit of its hex, 14.2). `ips`: the hexes holding an Improved Position.
 */
export function statusMarkers(engine: Engine, state: GameState, id: string, ips: ReadonlySet<string>): StatusMarker[] {
  const s = state.units[id], side = engine.unit(id)!.side, supply = state.supply?.[id], list: StatusMarker[] = [];
  if (supply) list.push({ img: OTHERS + SUPPLY_IMAGE[side][supply], title: t(`map.supplyMarker.${supply}`) });
  if (s.dispersed) list.push({ img: OTHERS + DISPERSED_IMAGE[side], title: t("map.dispersed") });
  if (ips.has(s.at)) list.push({ img: OTHERS + IP_IMAGE[side], title: t("map.improvedPosition") });
  return list;
}
