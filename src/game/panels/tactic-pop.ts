// Description of a German combat tactic (task 5.13, Q165). A tactic of the combat sheet (12.3:
// step 3 of a Soviet attack, step 2 of a German attack) carries data-tactic-info="<id>" and
// data-tactic-use="attack" | "defense"; its printed text (player aid "Combat Tactics",
// core/combat-tactics.ts) shows in a paper slip beside the combat sheet:
// - mouse: on hover, after a short delay; from one tactic to the next, at once;
// - keyboard: when the tactic's checkbox gets the keyboard focus;
// - touch (Q165): after a long press on the tactic, which then does not tick it; the slip stays
//   up until the next touch.
// Closed by leaving the tactic, Escape, a scroll or a resize. The sheet is drawn again after each
// tick: refreshTacticPop() moves the slip to the new element, or closes it if the tactic is gone.
import { tacticText, type TacticUse } from "../../core/combat-tactics";
import { t } from "../../i18n/i18n";
import { dynamicKey } from "../../i18n/message";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** Milliseconds of hover before the slip opens; of a touch held still before it opens. */
const HOVER_DELAY = 250, LONG_PRESS = 500;
/** Pixels a touch may move and still be a long press. */
const PRESS_TOLERANCE = 10;
const SELECTOR = "[data-tactic-info]";

/** Attributes of a tactic of the combat sheet that describes itself. */
export const tacticInfoAttrs = (id: string, use: TacticUse) => ` data-tactic-info="${esc(id)}" data-tactic-use="${use}"`;

let refresh = () => {};

/** After the combat sheet is drawn again: the slip follows its tactic, or closes. */
export const refreshTacticPop = () => refresh();

let mounted = false;

export function mountTacticPop() {
  if (mounted) return;
  mounted = true;
  const pop = document.createElement("div");
  pop.className = "info-pop tactic-pop";
  pop.id = "tactic-pop";
  pop.setAttribute("role", "tooltip");
  pop.hidden = true;
  document.body.append(pop);

  /** "id:use" of the tactic shown, and of the one waiting for the hover delay. */
  let shown: string | null = null, pending: string | null = null;
  let timer = 0;
  /** What opened the slip: a long press keeps it until the next touch; the keyboard focus, until the focus leaves. */
  let source: "hover" | "focus" | "touch" | null = null;
  /** A touch on a tactic, until it is held long enough, moves or ends. */
  let press: { id: number; x: number; y: number; el: HTMLElement; timer: number } | null = null;
  /** The release of a long press must not tick the tactic. */
  let swallowClick = false;
  let described: HTMLElement | null = null;
  /** The last input was a key, not a pointer: a focused tactic then opens its slip. The page
   * focuses the checkbox again after each tick, and the browser may count that as a keyboard
   * focus, even after a touch. */
  let keyboard = false;

  const keyOf = (el: HTMLElement) => `${el.dataset.tacticInfo}:${el.dataset.tacticUse}`;
  const tacticOf = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>(SELECTOR) : null);

  const hide = () => {
    clearTimeout(timer);
    pending = null;
    pop.hidden = true;
    pop.classList.remove("held");
    shown = null;
    source = null;
    described?.removeAttribute("aria-describedby");
    described = null;
  };

  /** Left of the combat sheet, level with the tactic; under it (or over it) without room on the left. */
  const place = (el: HTMLElement) => {
    const r = el.getBoundingClientRect(), sheet = (el.closest(".combat-sheet") ?? el).getBoundingClientRect();
    const w = pop.offsetWidth, h = pop.offsetHeight, gap = 10, margin = 8;
    if (sheet.left - gap - w >= margin) {
      pop.style.left = `${sheet.left - gap - w}px`;
      pop.style.top = `${Math.min(Math.max(margin, r.top + r.height / 2 - h / 2), innerHeight - h - margin)}px`;
    } else {
      pop.style.left = `${Math.max(margin, Math.min(r.left, innerWidth - w - margin))}px`;
      pop.style.top = `${r.bottom + 6 + h <= innerHeight - margin ? r.bottom + 6 : Math.max(margin, r.top - 6 - h)}px`;
    }
  };

  const show = (el: HTMLElement, by: "hover" | "focus" | "touch") => {
    clearTimeout(timer);
    pending = null;
    const id = el.dataset.tacticInfo!, text = tacticText(id, el.dataset.tacticUse as TacticUse);
    if (!text) { hide(); return; }
    const key = keyOf(el);
    if (shown !== key) {
      pop.innerHTML = `<header><b>${esc(t(dynamicKey(`names.tactic.${id}`)))}</b></header><p>${esc(text)}</p>`;
      shown = key;
    }
    pop.hidden = false;
    source = by;
    pop.classList.toggle("held", by === "touch");
    described?.removeAttribute("aria-describedby");
    described = el.querySelector<HTMLElement>("input") ?? el;
    described.setAttribute("aria-describedby", pop.id);
    place(el);
  };

  refresh = () => {
    if (pop.hidden || !shown) return;
    const [id, use] = shown.split(":");
    const el = document.querySelector<HTMLElement>(`[data-tactic-info="${id}"][data-tactic-use="${use}"]`);
    if (el) show(el, source ?? "hover"); else hide();
  };

  // Mouse (and pen): hover.
  document.addEventListener("pointerover", (e) => {
    if (e.pointerType === "touch") return;
    // After the sheet is drawn again, the browser names the parent of the element it removed:
    // the element under the pointer decides.
    const el = tacticOf(e) ?? document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(SELECTOR) ?? null;
    if (!el) { if (source !== "touch") hide(); return; }
    const key = keyOf(el);
    if (shown === key) { show(el, source === "touch" ? "touch" : "hover"); return; }
    if (pending === key) return;
    if (shown) { show(el, "hover"); return; }
    clearTimeout(timer);
    pending = key;
    timer = window.setTimeout(() => show(el, "hover"), HOVER_DELAY);
  });
  // The pointer leaves the window.
  document.addEventListener("pointerout", (e) => { if (e.pointerType !== "touch" && !e.relatedTarget && source !== "touch") hide(); });

  // Keyboard: the checkbox focused by the keyboard (not by a click or a touch).
  document.addEventListener("focusin", (e) => {
    const el = tacticOf(e);
    if (el && keyboard) show(el, "focus");
  });
  document.addEventListener("focusout", (e) => { if (source === "focus" && e.target === described) hide(); });
  document.addEventListener("keydown", (e) => {
    keyboard = true;
    if (e.key === "Escape" && !pop.hidden) { e.preventDefault(); hide(); }
  }, true);

  // Touch (Q165): a long press.
  const cancelPress = () => { if (press) clearTimeout(press.timer); press = null; };
  const longPress = (el: HTMLElement) => {
    cancelPress();
    swallowClick = true;
    show(el, "touch");
  };
  document.addEventListener("pointerdown", (e) => {
    keyboard = false;
    swallowClick = false;
    if (source === "touch" && !(e.target instanceof Element && e.target.closest(".tactic-pop"))) hide();
    if (e.pointerType !== "touch") return;
    const el = tacticOf(e);
    cancelPress();
    if (!el) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, el, timer: window.setTimeout(() => longPress(el), LONG_PRESS) };
  }, true);
  document.addEventListener("pointermove", (e) => {
    if (press && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > PRESS_TOLERANCE) cancelPress();
  }, true);
  document.addEventListener("pointerup", (e) => { if (press?.id === e.pointerId) cancelPress(); }, true);
  document.addEventListener("pointercancel", (e) => { if (press?.id === e.pointerId) cancelPress(); }, true);
  // Some browsers name a long press themselves (a context menu, or a callout): it opens the slip instead.
  document.addEventListener("contextmenu", (e) => {
    const el = tacticOf(e);
    if (!el || !(press || swallowClick)) return;
    e.preventDefault();
    if (press) longPress(el);
  }, true);
  document.addEventListener("click", (e) => {
    if (!swallowClick) return;
    swallowClick = false;
    if (tacticOf(e)) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  // A touch on the slip only closes it.
  pop.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); hide(); });

  addEventListener("resize", hide);
  document.addEventListener("scroll", hide, true);
}
