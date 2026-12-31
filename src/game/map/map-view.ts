// The game map viewport: background image, one SVG in grid coordinates split into
// fixed planes, pan/zoom, and pointer → hex/side resolution (D3).
import { hexAt, pointerTarget, type Hex, type MapGrid, type Point, type PointerTarget } from "../../core/geometry";
import { staticUrl } from "../../ui/static-url";

/**
 * Stacking order, bottom to top. Every feature draws into one plane, so adding a
 * layer never changes what covers what.
 *  - data:    debug layers over the printed map (grid, terrain, arrows, lines…)
 *  - marks:   hovered, pinned and drop-target hexes, bot trails and candidate hexes (3.5),
 *             under the counters they hold
 *  - units:   counters (task 2.2); the bot's counters walk here (3.5)
 *  - moves:   arrows that must cover the counters (attackers → target, I)
 *  - pointer: highlights that must cover everything
 */
export const PLANES = ["data", "marks", "units", "moves", "pointer"] as const;
export type Plane = (typeof PLANES)[number];

const SVG_NS = "http://www.w3.org/2000/svg";
const MIN_ZOOM = 0.03, MAX_ZOOM = 8;
/** Pointer travel (px) below which a press counts as a click, not a pan. */
const CLICK_SLOP = 4;
/** Zoom per wheel delta unit; a trackpad pinch (Ctrl + wheel in Chrome and Edge) sends far smaller deltas. */
const WHEEL_ZOOM = 0.0015, PINCH_WHEEL_ZOOM = 0.0075;
/** Press time (ms) on a counter before it is lifted for a drag (D17): a shorter press is a click. */
export const HOLD_MS = 250;
/** Touch screens (Q163): two taps at most this far apart in time (ms) and space (px) are a double tap. */
export const DOUBLE_TAP_MS = 300, DOUBLE_TAP_PX = 20;
/** Length (ms) of a camera glide (Q175), e.g. onto the hex the bot attacks. */
const GLIDE_MS = 900;
/** Ease-out (Q175): the camera sets off fast and slows down as it lands. */
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A rectangle of the map, in grid px. */
export interface Box { x: number; y: number; w: number; h: number }

/**
 * What a click landed on besides the hex: a counter (data-unit), whether Ctrl/Cmd was held, Shift,
 * and whether it was a finger tap (touch screen), not the mouse.
 */
export interface ClickInfo { unit: string | null; toggle: boolean; shift: boolean; touch: boolean }

export interface MapViewEvents {
  hover?: (target: PointerTarget | null) => void;
  click?: (target: PointerTarget, info: ClickInfo) => void;
  /** A counter held HOLD_MS without moving: the drag controller takes over the pointer. */
  lift?: (unit: string, at: { clientX: number; clientY: number }) => void;
  /** Right-click without panning, on a counter or beside: the context menu (L) of the counter, and of the hex (task 5.1b). */
  menu?: (unit: string | null, at: { clientX: number; clientY: number }, hex: string | null) => void;
  /**
   * Touch screens only (Q163): the second tap of a double tap, the first one already sent as a click.
   * True if it was taken (the context menu instead of the right-click); false sends it as a click too.
   */
  doubleTap?: (unit: string | null, at: { clientX: number; clientY: number }, hex: string) => boolean;
}

export class MapView {
  readonly svg: SVGSVGElement;
  private readonly stage: HTMLDivElement;
  private readonly bg: HTMLDivElement;
  private readonly planes = new Map<Plane, SVGGElement>();
  private readonly view = { tx: 0, ty: 0, z: 0.25 };
  private extent = { w: 1, h: 1 };
  private userMoved = false;
  private grid: MapGrid | null = null;
  /** The camera glide under way (its animation frame), 0 if none. */
  private glide = 0;

  constructor(private readonly viewport: HTMLElement, private readonly events: MapViewEvents = {}) {
    this.stage = document.createElement("div");
    this.stage.className = "stage";
    this.bg = document.createElement("div");
    this.bg.className = "bg";
    this.svg = document.createElementNS(SVG_NS, "svg");
    this.svg.classList.add("map-svg");
    for (const p of PLANES) {
      const g = document.createElementNS(SVG_NS, "g");
      g.dataset.plane = p;
      this.svg.append(g);
      this.planes.set(p, g);
    }
    this.stage.append(this.bg, this.svg);
    viewport.append(this.stage);
    this.wireNavigation();
    new ResizeObserver(() => { if (!this.userMoved) this.fit(); }).observe(viewport);
  }

  plane(p: Plane): SVGGElement { return this.planes.get(p)!; }

  /** Sizes the SVG to the grid's bounding box (grid px). */
  setGrid(grid: MapGrid, width: number, height: number) {
    this.grid = grid;
    this.extent = { w: width, h: height };
    this.svg.setAttribute("width", String(width));
    this.svg.setAttribute("height", String(height));
    this.svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  }

  /** Places the map image under the grid, as calibrated (D9). */
  async setBackground(grid: MapGrid) {
    const b = grid.background;
    if (!b.image) { this.bg.hidden = true; return; }
    const url = staticUrl(b.image.split("/").map(encodeURIComponent).join("/"));
    const img = new Image();
    img.src = url;
    await img.decode();
    Object.assign(this.bg.style, {
      backgroundImage: `url("${url}")`,
      left: `${b.x}px`, top: `${b.y}px`,
      width: `${img.naturalWidth * b.scale}px`, height: `${img.naturalHeight * b.scale}px`,
    });
    this.bg.hidden = false;
  }

  setBackgroundVisible(on: boolean) { this.bg.classList.toggle("off", !on); }

  /** Fits the whole grid in the viewport. */
  fit() {
    this.stopGlide();
    const r = this.viewport.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.view.z = Math.min(r.width / this.extent.w, r.height / this.extent.h) * 0.96;
    this.view.tx = (r.width - this.extent.w * this.view.z) / 2;
    this.view.ty = (r.height - this.extent.h * this.view.z) / 2;
    this.apply();
  }

  resetView() { this.userMoved = false; this.fit(); }

  /** Zooms by `factor` around a viewport point (default: its center). */
  zoomBy(factor: number, at?: { clientX: number; clientY: number }) {
    this.stopGlide();
    const r = this.viewport.getBoundingClientRect();
    const cx = at ? at.clientX : r.left + r.width / 2, cy = at ? at.clientY : r.top + r.height / 2;
    const p = this.toGrid(cx, cy);
    this.view.z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.view.z * factor));
    this.view.tx = cx - r.left - p.x * this.view.z;
    this.view.ty = cy - r.top - p.y * this.view.z;
    this.userMoved = true;
    this.apply();
  }

  toGrid(clientX: number, clientY: number): Point {
    const r = this.viewport.getBoundingClientRect();
    return { x: (clientX - r.left - this.view.tx) / this.view.z, y: (clientY - r.top - this.view.ty) / this.view.z };
  }

  private targetAt(clientX: number, clientY: number): PointerTarget | null {
    return this.grid ? pointerTarget(this.grid, this.toGrid(clientX, clientY)) : null;
  }

  /** Hex under a client point (sides ignored), or null outside the grid. */
  hexAtClient(clientX: number, clientY: number): Hex | null {
    return this.grid ? hexAt(this.grid, this.toGrid(clientX, clientY)) : null;
  }

  contains(el: Element | null): boolean { return !!el && this.viewport.contains(el); }

  private apply() {
    this.stage.style.transform = `translate(${this.view.tx}px, ${this.view.ty}px) scale(${this.view.z})`;
  }

  /** Pans so a grid point stands in the viewport, `margin` px from its edges (the combat in view, D18). */
  ensureVisible(p: Point, margin = 40) {
    const r = this.viewport.getBoundingClientRect();
    const x = this.view.tx + p.x * this.view.z, y = this.view.ty + p.y * this.view.z;
    if (x >= margin && x <= r.width - margin && y >= margin && y <= r.height - margin) return;
    this.stopGlide();
    this.view.tx = r.width / 2 - p.x * this.view.z;
    this.view.ty = r.height / 2 - p.y * this.view.z;
    this.userMoved = true;
    this.apply();
  }

  /**
   * Glides the camera until `box` fills the viewport, centred (Q174-Q176: onto the hex the bot
   * attacks), ease-out over GLIDE_MS. A zoom or pan of the player stops it where it stands;
   * with reduced motion, the view jumps there.
   */
  glideTo(box: Box) {
    this.stopGlide();
    const r = this.viewport.getBoundingClientRect();
    if (!r.width || !r.height || box.w <= 0 || box.h <= 0) return;
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.min(r.width / box.w, r.height / box.h) * 0.96));
    const to = { z, tx: r.width / 2 - (box.x + box.w / 2) * z, ty: r.height / 2 - (box.y + box.h / 2) * z };
    const from = { ...this.view };
    this.userMoved = true;
    const land = () => { Object.assign(this.view, to); this.apply(); };
    if (reducedMotion()) { land(); return; }
    // A zoom scales the screen about one fixed point: the camera dives straight at it, the zoom
    // eased on its log scale. With no zoom to make, a plain pan.
    const k = to.z / from.z;
    const fixed = Math.abs(k - 1) > 1e-3 ? { x: (to.tx - k * from.tx) / (1 - k), y: (to.ty - k * from.ty) / (1 - k) } : null;
    const start = performance.now();
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / GLIDE_MS), e = easeOut(t);
      if (t >= 1) { this.glide = 0; land(); return; }
      if (fixed) {
        const s = k ** e;
        this.view.z = from.z * s;
        this.view.tx = fixed.x + s * (from.tx - fixed.x);
        this.view.ty = fixed.y + s * (from.ty - fixed.y);
      } else {
        this.view.tx = from.tx + (to.tx - from.tx) * e;
        this.view.ty = from.ty + (to.ty - from.ty) * e;
      }
      this.apply();
      this.glide = requestAnimationFrame(frame);
    };
    this.glide = requestAnimationFrame(frame);
  }

  /** Stops a camera glide where it stands: the player's zoom or pan takes over. */
  private stopGlide() {
    if (this.glide) cancelAnimationFrame(this.glide);
    this.glide = 0;
  }

  /** Pans by a screen distance (arrow keys). */
  panBy(dx: number, dy: number) {
    this.stopGlide();
    this.view.tx += dx;
    this.view.ty += dy;
    this.userMoved = true;
    this.apply();
  }

  /**
   * Wheel = zoom; drag (any button) = pan; a press without travel = click; a counter held still = lift;
   * two fingers = pinch zoom around their midpoint, panning with it; a finger's double tap = the
   * right-click (Q163, the mouse never makes one).
   */
  private wireNavigation() {
    const vp = this.viewport;
    /** The last finger tap sent as a click, waiting for a second one to make a double tap. */
    let lastTap: { time: number; clientX: number; clientY: number } | null = null;
    vp.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? PINCH_WHEEL_ZOOM : WHEEL_ZOOM)), e);
    }, { passive: false });
    vp.addEventListener("contextmenu", (e) => e.preventDefault());

    let drag: { x: number; y: number; tx: number; ty: number; moved: boolean; unit: string | null; hold?: number } | null = null;
    let last = { clientX: 0, clientY: 0 };
    /** Pointers down on the map; two of them make a pinch (its finger spread and midpoint). */
    const pointers = new Map<number, { clientX: number; clientY: number }>();
    let pinch: { ids: [number, number]; dist: number; mid: { clientX: number; clientY: number } } | null = null;
    const spread = (a: number, b: number) => {
      const p = pointers.get(a)!, q = pointers.get(b)!;
      return { dist: Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY), mid: { clientX: (p.clientX + q.clientX) / 2, clientY: (p.clientY + q.clientY) / 2 } };
    };
    vp.addEventListener("pointerdown", (e) => {
      // A pan or pinch starts from the view as it stands: a camera glide stops there.
      this.stopGlide();
      // The mouse, or the first finger of a new touch: no pointer left over from an earlier gesture
      // (a counter lifted by the drag controller never comes back up here).
      if (e.isPrimary) { pointers.clear(); pinch = null; }
      pointers.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
      if (pinch) return;
      if (pointers.size === 2) {
        // A second finger: the pinch takes over, the first finger's click, lift and pan are dropped.
        if (drag) clearTimeout(drag.hold);
        drag = null;
        try { vp.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
        const ids = [...pointers.keys()] as [number, number];
        pinch = { ids, ...spread(ids[0], ids[1]) };
        lastTap = null;
        this.userMoved = true;
        vp.classList.add("panning");
        return;
      }
      if (pointers.size > 2) return;
      vp.focus({ preventScroll: true });
      const unit = (e.target as Element).closest<SVGElement>("[data-unit]")?.dataset.unit ?? null;
      drag = { x: e.clientX, y: e.clientY, tx: this.view.tx, ty: this.view.ty, moved: false, unit };
      last = { clientX: e.clientX, clientY: e.clientY };
      try { vp.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      if (unit && e.button === 0 && this.events.lift) {
        drag.hold = window.setTimeout(() => {
          if (!drag || drag.moved) return;
          drag = null;
          vp.releasePointerCapture(e.pointerId);
          this.events.lift!(unit, last);
        }, HOLD_MS);
      }
    });
    vp.addEventListener("pointermove", (e) => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
      if (pinch) {
        if (!pinch.ids.includes(e.pointerId)) return;
        // The grid point under the old midpoint goes under the new one, at the zoom of the new spread.
        const now = spread(pinch.ids[0], pinch.ids[1]);
        const r = this.viewport.getBoundingClientRect(), p = this.toGrid(pinch.mid.clientX, pinch.mid.clientY);
        if (pinch.dist > 0) this.view.z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.view.z * (now.dist / pinch.dist)));
        this.view.tx = now.mid.clientX - r.left - p.x * this.view.z;
        this.view.ty = now.mid.clientY - r.top - p.y * this.view.z;
        this.apply();
        pinch.dist = now.dist;
        pinch.mid = now.mid;
        return;
      }
      last = { clientX: e.clientX, clientY: e.clientY };
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.abs(dx) + Math.abs(dy) > CLICK_SLOP) {
          drag.moved = true;
          clearTimeout(drag.hold);
          lastTap = null;
          this.userMoved = true;
          vp.classList.add("panning");
        }
        if (drag.moved) {
          this.view.tx = drag.tx + dx;
          this.view.ty = drag.ty + dy;
          this.apply();
          return;
        }
      }
      this.events.hover?.(this.targetAt(e.clientX, e.clientY));
    });
    /** A finger of the pinch lifted: the other one goes on panning, nothing is clicked. */
    const endPinch = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (!pinch) return false;
      if (pinch.ids.includes(e.pointerId)) {
        pinch = null;
        const rest = [...pointers.values()][0];
        drag = rest ? { x: rest.clientX, y: rest.clientY, tx: this.view.tx, ty: this.view.ty, moved: true, unit: null } : null;
        if (!rest) vp.classList.remove("panning");
      }
      return true;
    };
    vp.addEventListener("pointercancel", (e) => {
      if (endPinch(e)) return;
      if (drag) clearTimeout(drag.hold);
      drag = null;
      vp.classList.remove("panning");
    });
    vp.addEventListener("pointerup", (e) => {
      if (endPinch(e)) return;
      if (drag) clearTimeout(drag.hold);
      if (drag && !drag.moved && e.button === 0) {
        const t = this.targetAt(e.clientX, e.clientY);
        const touch = e.pointerType === "touch";
        if (t && touch && lastTap && e.timeStamp - lastTap.time <= DOUBLE_TAP_MS &&
          Math.hypot(e.clientX - lastTap.clientX, e.clientY - lastTap.clientY) <= DOUBLE_TAP_PX) {
          // A third tap starts afresh.
          lastTap = null;
          if (this.events.doubleTap?.(drag.unit, e, t.hex.id)) {
            drag = null;
            vp.classList.remove("panning");
            return;
          }
        } else lastTap = t && touch ? { time: e.timeStamp, clientX: e.clientX, clientY: e.clientY } : null;
        if (t) this.events.click?.(t, { unit: drag.unit, toggle: e.ctrlKey || e.metaKey, shift: e.shiftKey, touch });
      }
      if (drag && !drag.moved && e.button === 2) {
        const t = this.targetAt(e.clientX, e.clientY);
        if (drag.unit || t) this.events.menu?.(drag.unit, e, t?.hex.id ?? null);
      }
      drag = null;
      vp.classList.remove("panning");
    });
    vp.addEventListener("pointerleave", () => { if (!drag) this.events.hover?.(null); });
    vp.addEventListener("keydown", (e) => {
      if (e.key === "+" || e.key === "=") this.zoomBy(1.25);
      else if (e.key === "-") this.zoomBy(0.8);
      else return;
      e.preventDefault();
    });
  }
}
