// Counters on the map (plane "units"): one SVG image per unit, centered on its hex (D9),
// stacked with a small offset per level, drawn from the game state only (§3: hexes, no pixels).
import type { MapData } from "../data/map-data";
import { faceImage } from "../data/game-data";
import type { Engine } from "../../engine/engine";
import { armyObjective } from "../../engine/objectives";
import { isHex, OBJECTIVE_ARMIES, OBJECTIVE_FRONTS, type GameState, type ObjectiveFace, type ObjectiveFront } from "../../engine/types";
import type { Selection } from "../state/selection";
import type { MapView } from "./map-view";
import { t } from "../../i18n/i18n";
import { objectiveName } from "../panels/objective-text";
import { BADGE, BADGE_FRAME, BADGE_MARGIN, BADGE_STEP, BADGE_Y, COUNTER, IP_IMAGE, OTHERS, statusMarkers } from "./status-markers";

const SVG_NS = "http://www.w3.org/2000/svg";
/** Offset of each stacking level, up and left, in grid px. */
const STACK_STEP = 14;
/** Objective markers, in grid px. */
const OBJECTIVE = 104;
/**
 * Status badges (task 5.14, status-markers.ts): each counter carries its own badges, so a counter
 * above hides those of the counter below; the top counter of a stack adds a numbered badge, the count
 * of units under it with a marker (Improved Position included). First center, in grid px; a row of
 * four tightens to stay on the counter (BADGE_ROW).
 */
const BADGE_X = BADGE_MARGIN + BADGE / 2;
const BADGE_ROW = COUNTER - 2 * BADGE_MARGIN - BADGE;
const badgeClip = (side: "german" | "soviet") => `badge-clip-${side}`;
const BADGE_DEFS = `<defs>${(["german", "soviet"] as const).map((side) => {
  const f = BADGE_FRAME[side];
  return `<clipPath id="${badgeClip(side)}" clipPathUnits="objectBoundingBox"><circle cx="${f.cx}" cy="${f.cy}" r="${f.d / 2}"/></clipPath>`;
}).join("")}</defs>`;
/** Image of a Front Objective marker (assets/counters/others/). */
const objectiveImage = (front: ObjectiveFront, face: ObjectiveFace) =>
  `${OTHERS}marker-sov${front === "voronezh" ? "veronezhfront" : "swfront"}-obj${face === "west" ? "W" : "S"}.png`;
/** Army Objective markers (9.13), West side only. */
const ARMY_OBJECTIVE_IMAGE = { "40": "marker-sov40tharmy-objW.png", "1G": "marker-sov1stGrdsarmy-objW.png" };
/** Soviet garrison marker (15): the back of a Soviet ownership marker, alone in its hex. */
const GARRISON = 118;
const GARRISON_IMAGE = `${OTHERS}marker-sovietownershipbck_sovietgarrison.png`;

/** One status badge centered on (cx, cy): the marker scan scaled so its round symbol fills the circle. */
function badge(side: "german" | "soviet", img: string, title: string, cx: number, cy: number) {
  const f = BADGE_FRAME[side], size = BADGE / f.d;
  return `<g class="badge"><title>${title}</title>` +
    `<image href="${img}" x="${cx - f.cx * size}" y="${cy - f.cy * size}" width="${size}" height="${size}" clip-path="url(#${badgeClip(side)})"/>` +
    `<circle class="badge-ring" cx="${cx}" cy="${cy}" r="${BADGE / 2}"/></g>`;
}

/** The numbered badge of a stack's top counter: how many units under it carry a marker. */
function countBadge(count: number, title: string, cx: number, cy: number) {
  return `<g class="badge"><title>${title}</title><circle class="badge-count" cx="${cx}" cy="${cy}" r="${BADGE / 2}"/>` +
    `<text class="badge-count-text" x="${cx}" y="${cy}">${count}</text></g>`;
}

export class UnitsPlane {
  private readonly root: SVGGElement;
  /** Garrisons drawn last time: new ones land, removed ones fade out (task 4.6). */
  private garrisons: string[] | null = null;

  constructor(private readonly view: MapView, private readonly data: MapData, private readonly engine: Engine,
    private readonly selection: Selection) {
    this.root = view.plane("units");
  }

  render(state: GameState, fly?: { clientX: number; clientY: number; units: string[] }) {
    const level = new Map<string, number>();
    const parts: string[] = [BADGE_DEFS];
    const ips = new Set(state.improvedPositions ?? []);
    // The units of each hex, bottom to top: the last one is the top counter.
    const stacks = new Map<string, string[]>();
    for (const id of state.order) {
      const at = state.units[id]?.at;
      if (at && isHex(at) && this.engine.unit(id) && this.data.hexById.has(at)) stacks.set(at, [...(stacks.get(at) ?? []), id]);
    }
    const markersOf = (id: string) => statusMarkers(this.engine, state, id, ips);
    for (const id of state.order) {
      const s = state.units[id], u = this.engine.unit(id), hex = s && isHex(s.at) ? this.data.hexById.get(s.at) : undefined;
      if (!u || !hex) continue;
      const k = level.get(hex.id) ?? 0;
      level.set(hex.id, k + 1);
      const x = hex.x - COUNTER / 2 - k * STACK_STEP, y = hex.y - COUNTER / 2 - k * STACK_STEP;
      const marks = markersOf(id), stack = stacks.get(hex.id)!;
      // On the top counter: how many units under it carry a marker (Q170: a count, no list).
      const below = stack.at(-1) !== id ? 0 : stack.slice(0, -1).filter((b) => markersOf(b).length).length;
      const n = marks.length + (below ? 1 : 0), step = n > 1 ? Math.min(BADGE_STEP, BADGE_ROW / (n - 1)) : 0;
      const cx = (i: number) => x + BADGE_X + i * step, cy = y + BADGE_Y;
      const count = below ? countBadge(below, t("map.markersBelow", { count: below }), cx(marks.length), cy) : "";
      parts.push(`<g class="counter ${u.side}${this.selection.has(id) ? " selected" : ""}" data-unit="${id}">` +
        `<image href="${faceImage(u, s.face)}" x="${x}" y="${y}" width="${COUNTER}" height="${COUNTER}"><title>${u.designation}</title></image>` +
        marks.map((m, i) => badge(u.side, m.img, m.title, cx(i), cy)).join("") + count +
        `<rect class="sel-ring" x="${x}" y="${y}" width="${COUNTER}" height="${COUNTER}" rx="4"/></g>`);
    }
    // Front Objective markers sit on top of the hex, shifted down and right so the stack shows.
    for (const front of OBJECTIVE_FRONTS) {
      const m = state.objectives[front], hex = m && this.data.hexById.get(m.at);
      if (!m || !hex) continue;
      const x = hex.x - OBJECTIVE / 2 + 40, y = hex.y - OBJECTIVE / 2 + 40;
      parts.push(`<image class="objective" href="${objectiveImage(front, m.face)}" x="${x}" y="${y}" width="${OBJECTIVE}" height="${OBJECTIVE}">` +
        `<title>${t(objectiveName(front, m.face))}</title></image>`);
    }
    // Army Objective markers in play (9.13): shifted down and left.
    for (const army of OBJECTIVE_ARMIES) {
      const at = armyObjective(state, army), hex = at && this.data.hexById.get(at);
      if (!hex) continue;
      const x = hex.x - OBJECTIVE / 2 - 40, y = hex.y - OBJECTIVE / 2 + 40;
      parts.push(`<image class="objective" href="${OTHERS}${ARMY_OBJECTIVE_IMAGE[army]}" x="${x}" y="${y}" width="${OBJECTIVE}" height="${OBJECTIVE}">` +
        `<title>${t(objectiveName(army))}</title></image>`);
    }
    // Improved Positions (14.2) are badges on their units; one left in a hex without a counter keeps
    // the full marker, shifted up and left (14.24 removes it, but a correction may leave it there).
    for (const at of ips) {
      const hex = this.data.hexById.get(at);
      if (!hex || level.has(at)) continue;
      parts.push(`<image class="objective" href="${OTHERS}${IP_IMAGE.german}" x="${hex.x - OBJECTIVE / 2 - 40}" ` +
        `y="${hex.y - OBJECTIVE / 2 - 40}" width="${OBJECTIVE}" height="${OBJECTIVE}"><title>${t("map.improvedPosition")}</title></image>`);
    }
    // Forward Support markers (13.53): on top of the hex, shifted up and right.
    for (const at of state.forwardSupport ?? []) {
      const hex = this.data.hexById.get(at);
      if (!hex) continue;
      parts.push(`<image class="objective" href="${OTHERS}marker-sovietfwrdsupp.png" x="${hex.x - OBJECTIVE / 2 + 40}" ` +
        `y="${hex.y - OBJECTIVE / 2 - 40}" width="${OBJECTIVE}" height="${OBJECTIVE}"><title>${t("map.forwardSupport")}</title></image>`);
    }
    // Soviet garrisons (15): the marker centered on its hex, which holds no unit.
    const garrisons = state.garrisons ?? [];
    for (const at of garrisons) {
      const hex = this.data.hexById.get(at);
      if (!hex) continue;
      parts.push(`<image class="garrison" data-garrison="${at}" href="${GARRISON_IMAGE}" x="${hex.x - GARRISON / 2}" y="${hex.y - GARRISON / 2}" ` +
        `width="${GARRISON}" height="${GARRISON}"><title>${t("map.garrison")}</title></image>`);
    }
    this.root.innerHTML = parts.join("");
    const motion = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (fly && motion) this.flyIn(fly);
    if (this.garrisons && motion) this.animateGarrisons(this.garrisons, garrisons);
    this.garrisons = garrisons;
  }

  /** A garrison placed lands on its hex; one removed lingers a moment and fades. */
  private animateGarrisons(before: string[], after: string[]) {
    for (const at of after.filter((h) => !before.includes(h)))
      this.root.querySelector(`[data-garrison="${at}"]`)?.animate(
        [{ transform: "scale(1.35)", opacity: 0 }, { transform: "none", opacity: 1 }],
        { duration: 320, easing: "cubic-bezier(.2,.7,.2,1)" });
    for (const at of before.filter((h) => !after.includes(h))) {
      const hex = this.data.hexById.get(at);
      if (!hex) continue;
      const ghost = document.createElementNS(SVG_NS, "image");
      ghost.setAttribute("class", "garrison leaving");
      ghost.setAttribute("href", GARRISON_IMAGE);
      for (const [k, v] of [["x", hex.x - GARRISON / 2], ["y", hex.y - GARRISON / 2], ["width", GARRISON], ["height", GARRISON]] as const) ghost.setAttribute(k, String(v));
      this.root.append(ghost);
      ghost.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(0.85)" }], { duration: 420, easing: "ease-in", fill: "forwards" })
        .finished.then(() => ghost.remove(), () => ghost.remove());
    }
  }

  /** Set-up cascade: counters fly from the button that placed them to their hex. */
  private flyIn(fly: { clientX: number; clientY: number; units: string[] }) {
    const from = this.view.toGrid(fly.clientX, fly.clientY);
    fly.units.forEach((id, i) => {
      const g = this.root.querySelector<SVGGElement>(`[data-unit="${CSS.escape(id)}"]`);
      const img = g?.querySelector("image");
      if (!g || !img) return;
      const dx = from.x - (Number(img.getAttribute("x")) + COUNTER / 2), dy = from.y - (Number(img.getAttribute("y")) + COUNTER / 2);
      g.animate([{ transform: `translate(${dx}px, ${dy}px)`, opacity: 0 }, { transform: "none", opacity: 1 }],
        { duration: 520, delay: i * 22, easing: "cubic-bezier(.2,.7,.2,1)", fill: "backwards" });
    });
  }
}
