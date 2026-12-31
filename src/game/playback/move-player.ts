// Plays the bot's moves on the map (§3bis B): each counter walks its path hex by hex, one
// unit after the other, while its trail is drawn in grease pencil under the counters (so
// their values stay readable). The trails stay until the next activation. Counters are
// already drawn at their end hex (units plane): the player only offsets them back along the
// path, so a redraw mid-play simply shows the final position.
import { hexCorners } from "../../core/geometry";
import type { MapData } from "../data/map-data";
import type { MapView } from "../map/map-view";
import { walks, type Activation, type Decision } from "./activation";

const SVG_NS = "http://www.w3.org/2000/svg";

export type Speed = "slow" | "normal" | "fast";
/** Time per hex walked, in ms. */
export const STEP_MS: Record<Speed, number> = { slow: 560, normal: 300, fast: 130 };
/** Pause on a unit that does not move, and between two units, in steps. */
const HOLD_STEPS = 1.4, GAP_STEPS = 0.8;
const SPEED_KEY = "ea-kharkov.game.speed";

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export class MovePlayer {
  private readonly trails: SVGGElement;
  private readonly options: SVGGElement;
  private readonly units: SVGGElement;
  private timers: number[] = [];
  private running: Animation[] = [];
  private finishPlay: (() => void) | null = null;
  private current: Activation | null = null;
  private readonly playingListeners: ((playing: boolean) => void)[] = [];
  private readonly landedListeners: ((d: Decision) => void)[] = [];
  /** The walks of the activation playing that reached their end hex. */
  private landed = new Set<Decision>();
  speed: Speed = "normal";

  constructor(view: MapView, private readonly data: MapData) {
    this.units = view.plane("units");
    // Candidate hexes and trails sit under the counters, with the hover and pin marks.
    this.options = document.createElementNS(SVG_NS, "g");
    this.options.classList.add("bot-options");
    this.trails = document.createElementNS(SVG_NS, "g");
    this.trails.classList.add("bot-trails");
    view.plane("marks").append(this.options, this.trails);
    try {
      const saved = localStorage.getItem(SPEED_KEY);
      if (saved === "slow" || saved === "normal" || saved === "fast") this.speed = saved;
    } catch { /* storage blocked */ }
  }

  setSpeed(speed: Speed) {
    this.speed = speed;
    try { localStorage.setItem(SPEED_KEY, speed); } catch { /* storage blocked */ }
  }

  get playing(): boolean { return this.finishPlay !== null; }

  /** Called when an activation starts and stops playing (the supply lines wait for the end). */
  onPlaying(f: (playing: boolean) => void) { this.playingListeners.push(f); }

  /** Called when a counter of the activation playing reaches its end hex (all at once on skip). */
  onLanded(f: (d: Decision) => void) { this.landedListeners.push(f); }

  private land(d: Decision) {
    if (this.landed.has(d)) return;
    this.landed.add(d);
    this.landedListeners.forEach((f) => f(d));
  }

  private setPlaying(end: (() => void) | null) {
    const was = this.playing;
    this.finishPlay = end;
    if (was !== this.playing) this.playingListeners.forEach((f) => f(this.playing));
  }

  /**
   * Plays an activation: `beat(i)` when the bot takes up its i-th decision, `done` at the end
   * (also after skip). Without motion, everything lands at once.
   */
  play(activation: Activation, beat: (i: number) => void, done: () => void) {
    this.stop();
    this.current = activation;
    this.drawTrails(activation);
    const moving = activation.decisions.filter(walks);
    this.landed = new Set();
    for (const d of moving) this.hold(d);
    const end = () => {
      this.timers.forEach(clearTimeout);
      this.timers = [];
      this.running.forEach((a) => a.finish());
      this.running = [];
      for (const d of moving) { this.release(d); this.land(d); }
      this.trails.querySelectorAll(".trail").forEach((t) => t.classList.add("drawn"));
      this.setPlaying(null);
      done();
    };
    this.setPlaying(end);
    if (reducedMotion() || !activation.decisions.length) { activation.decisions.forEach((_, i) => beat(i)); end(); return; }
    const step = STEP_MS[this.speed];
    let t = 0;
    activation.decisions.forEach((d, i) => {
      this.timers.push(window.setTimeout(() => { beat(i); if (walks(d)) this.walk(d, step); }, t));
      t += (walks(d) ? (d.path.length - 1) * step : HOLD_STEPS * step) + GAP_STEPS * step;
    });
    this.timers.push(window.setTimeout(end, t));
  }

  /** Lands every counter of the activation now. */
  skip() { this.finishPlay?.(); }

  /** Walks one decision again (Replay move). The unit must still stand at its end hex. */
  replay(d: Decision) {
    if (!walks(d) || this.playing) return;
    this.hold(d);
    this.walk(d, STEP_MS[this.speed], reducedMotion());
  }

  /** True while trails of the last activation are on the map. */
  get hasTrails(): boolean { return this.trails.childElementCount > 0; }

  /** Wipes the trails off the map (the player's call); Replay all draws them again. */
  clearTrails() { if (!this.playing) this.trails.innerHTML = ""; }

  /** Removes the trails and candidate rings (new game position, undo of the activation). */
  clear() {
    this.stop();
    this.current = null;
    this.trails.innerHTML = "";
    this.options.innerHTML = "";
  }

  /**
   * Outlines the hexes of a decision: its destination in red; `stress` (the hexes kept by the
   * step the player points at in "Why this move") dark and dashed. The other candidates
   * are not drawn: they would cover the map around every move.
   */
  showOptions(d: Decision | null, stress: string[] = []) {
    if (!d) { this.options.innerHTML = ""; return; }
    // Hex outlines: a ring would hide under a stack. Classes: "option" (dark, dashed),
    // "option chosen" (red, solid), "option chosen kept" (red, solid, dark inside: kept by the step), then
    // "option edge" (dark, dashed, empty) over its red edge.
    const ring = (id: string, cls: string) => {
      const h = this.data.hexById.get(id);
      return h ? `<polygon class="${cls}" points="${hexCorners(this.data.grid, h).map((c) => `${c.x},${c.y}`).join(" ")}"/>` : "";
    };
    // The destination last, on top; dashed over its red edge while the step pointed at keeps it.
    this.options.innerHTML = stress.filter((id) => id !== d.to).map((id) => ring(id, "option")).join("") + (stress.includes(d.to) ? ring(d.to, "option chosen kept") + ring(d.to, "option edge") : ring(d.to, "option chosen"));
    for (const t of this.trails.querySelectorAll<SVGElement>(".trail")) t.classList.toggle("focus", t.dataset.unit === d.unit);
  }

  private stop() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.running.forEach((a) => a.cancel());
    this.running = [];
    if (this.current) for (const d of this.current.decisions.filter(walks)) this.release(d);
    this.setPlaying(null);
  }

  private counter(unit: string) { return this.units.querySelector<SVGGElement>(`[data-unit="${CSS.escape(unit)}"]`); }

  /** Offset (grid px) from the unit's end hex to a hex of its path. */
  private offset(d: Decision, hex: string) {
    const a = this.data.hexById.get(hex), b = this.data.hexById.get(d.to);
    return a && b ? { x: a.x - b.x, y: a.y - b.y } : { x: 0, y: 0 };
  }

  /** Puts the counter back on its start hex until its turn comes. */
  private hold(d: Decision) {
    const g = this.counter(d.unit), o = this.offset(d, d.path[0]);
    if (g) g.style.transform = `translate(${o.x}px, ${o.y}px)`;
    this.trails.querySelector(`.trail[data-unit="${CSS.escape(d.unit)}"]`)?.classList.remove("drawn");
  }

  private release(d: Decision) {
    const g = this.counter(d.unit);
    if (g) g.style.transform = "";
  }

  private walk(d: Decision, step: number, instant = false) {
    const g = this.counter(d.unit), trail = this.trails.querySelector<SVGGElement>(`.trail[data-unit="${CSS.escape(d.unit)}"]`);
    const duration = instant ? 1 : (d.path.length - 1) * step;
    const line = trail?.querySelector<SVGPolylineElement>("polyline");
    trail?.classList.add("drawn");
    if (line) this.running.push(line.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration, easing: "linear" }));
    if (!g) return;
    g.classList.add("walking");
    const frames = d.path.map((hex) => { const o = this.offset(d, hex); return { transform: `translate(${o.x}px, ${o.y}px)` }; });
    const a = g.animate(frames, { duration, easing: "ease-in-out" });
    this.running.push(a);
    g.style.transform = "";
    a.finished.then(() => { g.classList.remove("walking"); this.land(d); }, () => g.classList.remove("walking"));
  }

  private drawTrails(activation: Activation) {
    const parts: string[] = [];
    for (const d of activation.decisions.filter(walks)) {
      const pts = d.path.map((id) => this.data.hexById.get(id)).filter((h) => !!h);
      const start = pts[0];
      parts.push(`<g class="trail" data-unit="${d.unit}">` +
        `<polyline pathLength="1" points="${pts.map((h) => `${h.x},${h.y}`).join(" ")}"/>` +
        `<circle class="origin" cx="${start.x}" cy="${start.y}" r="22"/></g>`);
    }
    this.trails.innerHTML = parts.join("");
  }
}
