// The Soviet VP gauge of the turn bar (task 5.17, Q192), in place of the VP chip and the
// outcome label: the VPs on a 0-30 scale with the zones of the turn's Victory Levels (18.35:
// blue German victory, red defeat; both faded when no check ends the turn, the victory zone
// faded while Kharkov is Soviet-owned), ticks at 19 (Soviet desperation, 9.22) and 21 (far
// operational limit 9.8, west support line 13.51), and the marker colored by the outcome if the
// VPs stay so. A click opens the VP sheet (info-pop). When the VPs change, the gauge grows and
// its marker slides to the new total once the unit that took the hex has walked there.
import { FAR_LIMIT_VP } from "../../engine/supply";
import { DESPERATION_VP } from "../../engine/tags";
import type { GameState } from "../../engine/types";
import { t } from "../../i18n/i18n";
import type { CalendarTurn } from "../data/game-data";
import type { BotMovePlayer } from "../playback/bot-moves";
import type { MovePlayer } from "../playback/move-player";
import type { GameSession } from "../state/session";
import { turnVpChanges, vpSheet, vpZones, type VpResultClass } from "../state/vp-summary";

/** Scale of the gauge, in VPs; a higher total sits at the end with its number. */
const MAX_VP = 30;
/** Gauge drawing (SVG user units = CSS px). */
const W = 270, H = 36, X0 = 12, X1 = W - 12, TRACK_Y = 12, TRACK_H = 8;
/** The gauge grows, the marker slides, then the gauge shrinks back (ms). */
const GROW_MS = 280, SLIDE_MS = 750, SHRINK_DELAY_MS = 1400;

const x = (vp: number) => X0 + (Math.max(0, Math.min(MAX_VP, vp)) / MAX_VP) * (X1 - X0);
const f1 = (n: number) => n.toFixed(1);
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function mountVpGauge(root: HTMLElement, session: GameSession, player: MovePlayer, botMoves: BotMovePlayer, calendar: CalendarTurn[]) {
  const engine = session.engine;
  const tick = (cls: string, at: number, label: number, title: string) =>
    `<g class="tick ${cls}"><title>${title}</title><line x1="${f1(x(at))}" x2="${f1(x(at))}" y1="${TRACK_Y - 5}" y2="${TRACK_Y + TRACK_H + 5}"/>` +
    `<text x="${f1(x(at))}" y="${TRACK_Y - 6}">${label}</text></g>`;
  root.innerHTML = `<svg class="vp-gauge" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">` +
    `<rect class="track" x="${X0}" y="${TRACK_Y}" width="${X1 - X0}" height="${TRACK_H}"/>` +
    `<rect class="zone victory" y="${TRACK_Y}" height="${TRACK_H}"/><rect class="zone defeat" y="${TRACK_Y}" height="${TRACK_H}"/>` +
    // 9.22 below 19 VP; 9.8 and 13.51 from 21 VP: each tick between the two totals.
    tick("desperation", DESPERATION_VP - 0.5, DESPERATION_VP, t("vpGauge.desperation")) +
    tick("far", FAR_LIMIT_VP - 0.5, FAR_LIMIT_VP, t("vpGauge.farLimit")) +
    `<text class="zone-label victory" y="${H - 2}" text-anchor="end"></text><text class="zone-label defeat" y="${H - 2}"></text>` +
    `<g class="marker"><rect x="-12" y="${TRACK_Y + TRACK_H / 2 - 9}" width="24" height="18" rx="9"/><text y="${TRACK_Y + TRACK_H / 2 + 4}"></text></g></svg>`;
  root.tabIndex = 0;
  root.setAttribute("role", "button");
  root.setAttribute("aria-haspopup", "dialog");
  const svg = root.querySelector<SVGSVGElement>("svg")!;
  const zone = (cls: string) => svg.querySelector<SVGRectElement>(`.zone.${cls}`)!;
  const label = (cls: string) => svg.querySelector<SVGTextElement>(`.zone-label.${cls}`)!;
  const marker = svg.querySelector<SVGGElement>(".marker")!, markerText = marker.querySelector("text")!;

  /** The total the marker shows: behind the state while a change waits for its unit or slides. */
  let shown = session.state.vp;
  /** VP changes of the last steps, waiting for the unit that took their hex to get there. */
  let pending: { hex: string; to: number }[] = [];
  /** Totals the marker slides to, one after the other. */
  let queue: number[] = [];
  let animating = false;
  let timers: number[] = [];
  const later = (f: () => void, ms: number) => { timers.push(window.setTimeout(f, ms)); };

  const setMarker = (vp: number) => {
    marker.style.transform = `translate(${f1(x(vp))}px, 0px)`;
    markerText.textContent = String(vp);
  };

  function draw(state: GameState) {
    const space = calendar.find((c) => c.turn === (state.result?.turn ?? state.turn));
    const zones = vpZones(space), outlook = engine.outlook(state), kharkov = engine.kharkov(state);
    const noCheck = !state.result && !outlook.check;
    for (const [cls, on] of [["victory", zones], ["defeat", zones]] as const) {
      zone(cls).style.display = label(cls).style.display = on ? "" : "none";
    }
    if (zones) {
      const vEnd = x(zones.victoryMax + 0.5), dStart = x(zones.defeatMin - 0.5);
      zone("victory").setAttribute("x", f1(X0));
      zone("victory").setAttribute("width", f1(Math.max(0, vEnd - X0)));
      zone("defeat").setAttribute("x", f1(dStart));
      zone("defeat").setAttribute("width", f1(Math.max(0, X1 - dStart)));
      label("victory").setAttribute("x", f1(vEnd));
      label("victory").textContent = t("vpGauge.victoryZone", { vp: zones.victoryMax });
      label("defeat").setAttribute("x", f1(dStart));
      label("defeat").textContent = t("vpGauge.defeatZone", { vp: zones.defeatMin });
    }
    zone("victory").classList.toggle("faded", noCheck || kharkov === "soviet");
    zone("defeat").classList.toggle("faded", noCheck);
    svg.querySelector(".tick.desperation")!.classList.toggle("off", state.turn < 5);
    svg.querySelector(".tick.far")!.classList.toggle("off", state.turn < 6);

    const sheet = vpSheet(state, outlook, zones, kharkov, turnVpChanges(session.entries(), state.turn));
    const cls: VpResultClass = sheet.result.cls;
    marker.setAttribute("class", `marker ${cls}`);
    setMarker(shown);
    root.setAttribute("aria-label", t("vpGauge.label", { vp: state.vp }));
    root.dataset.info = `<div class="vp-sheet"><p class="vs-title">${t(sheet.title)}</p>` +
      `<p class="vs-result ${cls}${sheet.result.final ? " final" : ""}">${t(sheet.result.text)}</p>` +
      sheet.lines.map((l) => `<p class="vs-line">${t(l)}</p>`).join("") +
      `<p class="vs-change">${t(sheet.change)}</p>` +
      (outlook.check && !state.result ? `<p class="info-foot">${t("vpSheet.foot")}</p>` : "") + `</div>`;
  }

  /** Slides the marker to each total waiting, the gauge grown meanwhile. */
  function run() {
    if (animating) return;
    if (!queue.length) {
      // Nothing left to play: the marker tells the state's total.
      if (!pending.length && shown !== session.state.vp) { shown = session.state.vp; setMarker(shown); }
      return;
    }
    if (reducedMotion()) { shown = queue[queue.length - 1]; queue = []; setMarker(shown); return; }
    animating = true;
    timers.forEach(clearTimeout);
    timers = [];
    const grown = root.classList.contains("grow");
    root.classList.add("grow");
    later(() => {
      shown = queue.shift()!;
      setMarker(shown);
      later(() => {
        animating = false;
        if (queue.length) run();
        else later(() => { if (!animating) root.classList.remove("grow"); }, SHRINK_DELAY_MS);
      }, SLIDE_MS);
    }, grown ? 0 : GROW_MS);
  }

  const release = (items: { to: number }[]) => { queue.push(...items.map((i) => i.to)); run(); };
  /** The map is still: the changes waiting play now. */
  const pump = () => {
    if (player.playing || botMoves.busy || !pending.length) return;
    const items = pending;
    pending = [];
    release(items);
  };
  /** Back to the state at once: undo, a loaded game. */
  const reset = () => {
    timers.forEach(clearTimeout);
    timers = [];
    pending = [];
    queue = [];
    animating = false;
    root.classList.remove("grow");
    shown = session.state.vp;
  };

  // A counter of the activation reaches the hex it took: its change (and those before it) plays.
  player.onLanded((d) => {
    let last = -1;
    pending.forEach((p, i) => { if (p.hex === d.to) last = i; });
    if (last >= 0) release(pending.splice(0, last + 1));
  });
  player.onPlaying((playing) => { if (!playing) pump(); });
  botMoves.onIdle(pump);
  session.onRestore(reset);
  session.subscribe((state, events, undone) => {
    if (undone) reset();
    const changes = undone ? [] : events.flatMap((e) => (e.type === "VictoryPointsChanged" ? [{ hex: e.hex, to: e.to }] : []));
    if (changes.length) {
      pending.push(...changes);
      // The bot's moves start after this listener: the map is still only if none started.
      window.setTimeout(pump, 0);
    } else if (!pending.length && !queue.length && !animating) shown = state.vp;
    draw(state);
  });
  draw(session.state);
}
