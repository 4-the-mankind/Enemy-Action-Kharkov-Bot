import { hexCorners } from "../../../core/geometry";
import { resolveHex } from "../../../core/map-hexes";
import { sideSegment } from "../../../core/map-sides";
import { ARMY_AREA_COLOR, armyAreaLabel } from "../../../ui/map-symbols";
import { line, pointsAttr, type Layer } from "./layer";

/** German army deployment areas (2.1, task 5.15): a tint per area, a line where two areas meet. */
export const armyAreasLayer: Layer = {
  id: "armyAreas", label: "layers.armyAreas.label", description: "layers.armyAreas.description",
  color: ARMY_AREA_COLOR["4Pz"], plane: "data", defaultOn: false,
  render: ({ grid: g, hexes, sides, hexData }) => {
    const tints = hexes.map((h) => {
      const army = resolveHex(hexData, h.id).germanArmyArea;
      return army ? `<polygon class="tint" fill="${ARMY_AREA_COLOR[army]}" points="${pointsAttr(hexCorners(g, h))}"><title>${armyAreaLabel(army)}</title></polygon>` : "";
    }).join("");
    const borders = sides.filter((s) => {
      const a = resolveHex(hexData, s.a.id).germanArmyArea, b = resolveHex(hexData, s.b.id).germanArmyArea;
      return !!a && !!b && a !== b;
    }).map((s) => {
      const [p1, p2] = sideSegment(g, s.a, s.edge);
      return line(p1, p2);
    }).join("");
    return tints + `<g class="map-line" stroke="#26302a">${borders}</g>`;
  },
};
