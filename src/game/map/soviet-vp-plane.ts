// Soviet VP hexes on the map (task 5.17, Q192): the Soviet ownership marker centered on every hex that
// gives VPs to the Soviets (17.1) and holds neither unit nor garrison; a stack or a garrison
// already says the hex is Soviet. A map-edge VP hex counts only while a Soviet unit holds it,
// so it never shows the marker. Under the counters; shown from the Overlays tab, on by default.
import type { GameState } from "../../engine/types";
import { t } from "../../i18n/i18n";
import type { MapData } from "../data/map-data";
import type { MapView } from "./map-view";
import { OTHERS } from "./status-markers";

const SVG_NS = "http://www.w3.org/2000/svg";
/** Marker size (grid px), the size of a garrison marker. */
const MARKER = 118;
/** The game's Soviet ownership marker (14.1), as on the turn bar's Kharkov chip. */
const MARKER_IMAGE = `${OTHERS}marker-sovietownership26.png`;

export class SovietVpPlane {
  private readonly root: SVGGElement;
  private drawn = "";

  constructor(view: MapView, private readonly data: MapData) {
    this.root = document.createElementNS(SVG_NS, "g");
    this.root.classList.add("soviet-vp");
    view.plane("data").append(this.root);
  }

  get shown(): boolean { return this.root.style.display !== "none"; }

  setShown(on: boolean) { this.root.style.display = on ? "" : "none"; }

  render(state: GameState) {
    const occupied = new Set([...Object.values(state.units).map((u) => u.at), ...(state.garrisons ?? [])]);
    const hexes = [...new Set([...state.sovietTowns, ...(state.edgeVp ?? [])])].filter((h) => !occupied.has(h)).sort();
    const key = hexes.join(" ");
    if (key === this.drawn) return;
    this.drawn = key;
    const title = t("map.sovietVp");
    this.root.innerHTML = hexes.map((id) => {
      const h = this.data.hexById.get(id);
      return h ? `<image data-hex="${id}" href="${MARKER_IMAGE}" x="${h.x - MARKER / 2}" y="${h.y - MARKER / 2}" width="${MARKER}" height="${MARKER}"><title>${title}</title></image>` : "";
    }).join("");
  }
}
