// German cards in hand (D19, task 5.11): the secret virtual German deck. A band at the bottom
// of the map holds the hand, only the card titles peeking up; the draw pile and the discards
// stay hidden (the log tells them). Presentation only (Q144): nothing checks what a card does.
//
// Mouse and touch: hover lifts a card; a click (tap) brings every card up or down; the white bar
// with its chevron does the same; hold a card, then swipe it left or right to play it; on a
// touch screen, a swipe up shows the cards and a swipe down hides them. A card played leaves an
// Undo slot in its place until the next action.
import type { GameEvent, GameState } from "../../engine/types";
import { t } from "../../i18n/i18n";
import type { MovePlayer } from "../playback/move-player";
import type { GameSession } from "../state/session";
import { cardImage } from "./card-zoom";

/** Press time (ms) before a card is held, ready to be swiped away. */
const HOLD_MS = 350;
/** Travel (px) that makes a press a swipe rather than a click. */
const MOVE_PX = 10;
/** Sideways travel (px) of a held card that plays it. */
const PLAY_PX = 90;
/** Vertical swipe (px) on a touch screen that shows or hides the cards. */
const SWIPE_PX = 40;
/** A held card tilts on its bottom edge: 1 degree per 6 px of travel, 15 degrees at most (at PLAY_PX). */
const TILT_PX_PER_DEG = 6;
const TILT_MAX_DEG = 15;
/** It barely slides: 40 px at most, whatever the travel. */
const SLIDE_MAX_PX = 40;

const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v));

/** The held card tilted and shifted for a sideways travel `dx`, or reset (null). */
function tilt(li: HTMLElement, dx: number | null) {
  if (dx === null) { li.style.removeProperty("--dx"); li.style.removeProperty("--rot"); return; }
  li.style.setProperty("--dx", `${clamp(dx * 0.45, SLIDE_MAX_PX)}px`);
  li.style.setProperty("--rot", `${clamp(dx / TILT_PX_PER_DEG, TILT_MAX_DEG)}deg`);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function mountGermanHand(root: HTMLElement, session: GameSession, player: MovePlayer) {
  root.innerHTML = `
    <div class="gh-head">
      <button type="button" class="gh-toggle" aria-expanded="false">
        <svg viewBox="0 0 24 12" aria-hidden="true"><path d="M4 10l8-7 8 7" /></svg>
      </button>
      <button type="button" class="btn gh-fill" hidden>${esc(t("germanHand.fill"))}</button>
    </div>
    <ol class="gh-cards"></ol>`;
  root.setAttribute("aria-label", t("germanHand.region"));
  const toggle = root.querySelector<HTMLButtonElement>(".gh-toggle")!;
  const fill = root.querySelector<HTMLButtonElement>(".gh-fill")!;
  const list = root.querySelector<HTMLOListElement>(".gh-cards")!;
  const area = root.closest<HTMLElement>(".map-area");

  let raised = false;
  /** The card just played: its Undo slot, until the history moves on from that step. */
  let undoSlot: { card: string; slot: number; depth: number } | null = null;
  /** Cards on show, by id: kept from one render to the next so that only new ones come in. */
  let shown = new Map<string, HTMLLIElement>();
  /** The cards come up once the bot's moves have been played. */
  let raiseAfterPlay = false;
  let lastStage: string | undefined;

  const setRaised = (on: boolean) => {
    raised = on;
    root.classList.toggle("raised", on);
    toggle.setAttribute("aria-expanded", String(on));
    toggle.title = t(on ? "germanHand.toggleDown" : "germanHand.toggleUp");
    toggle.setAttribute("aria-label", toggle.title);
  };
  setRaised(false);
  toggle.addEventListener("click", () => setRaised(!raised));
  fill.addEventListener("click", () => session.dispatch({ type: "DrawGermanCards" }));
  // A long press on a touch screen must not open the browser's menu.
  root.addEventListener("contextmenu", (e) => e.preventDefault());

  const raiseSoon = () => {
    if (player.playing) raiseAfterPlay = true;
    else setRaised(true);
  };
  player.onPlaying((playing) => {
    if (!playing && raiseAfterPlay) { raiseAfterPlay = false; setRaised(true); }
  });

  /** Swiped away: the card flies off on its side, then leaves the hand. */
  function play(li: HTMLLIElement, card: string, dir: number) {
    li.classList.add("flying");
    li.style.setProperty("--dx", `${dir * 60}vw`);
    li.style.setProperty("--rot", `${dir * 30}deg`);
    const done = () => session.dispatch({ type: "PlayGermanCard", card });
    if (reduceMotion()) done();
    else setTimeout(done, 240);
  }

  function bindGestures(li: HTMLLIElement, card: string) {
    let press: { pointer: number; x: number; y: number; type: string; timer: number; held: boolean; moved: boolean } | null = null;
    li.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") li.classList.add("lifted"); });
    li.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !press?.held) li.classList.remove("lifted"); });
    li.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || press || li.classList.contains("flying")) return;
      // The card keeps the pointer while it is swiped, even off its edge.
      try { li.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      press = {
        pointer: e.pointerId, x: e.clientX, y: e.clientY, type: e.pointerType, held: false, moved: false,
        timer: window.setTimeout(() => { if (press && !press.moved) { press.held = true; li.classList.add("held"); } }, HOLD_MS),
      };
    });
    li.addEventListener("pointermove", (e) => {
      if (!press || e.pointerId !== press.pointer) return;
      const dx = e.clientX - press.x, dy = e.clientY - press.y;
      if (press.held) {
        tilt(li, dx);
        li.classList.toggle("will-play", Math.abs(dx) >= PLAY_PX);
      } else if (!press.moved && Math.hypot(dx, dy) > MOVE_PX) {
        press.moved = true;
        clearTimeout(press.timer);
      }
    });
    const end = (e: PointerEvent, cancelled: boolean) => {
      if (!press || e.pointerId !== press.pointer) return;
      const p = press;
      press = null;
      clearTimeout(p.timer);
      li.classList.remove("held", "will-play");
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (p.held && !cancelled && Math.abs(dx) >= PLAY_PX) return play(li, card, Math.sign(dx));
      tilt(li, null);
      if (cancelled || p.held) return;
      if (p.moved) {
        // Touch screens only: a swipe up shows the cards, a swipe down hides them.
        if (p.type !== "mouse" && Math.abs(dy) > Math.abs(dx) && Math.abs(dy) >= SWIPE_PX) setRaised(dy < 0);
        return;
      }
      // A click: every card comes up (or goes down again).
      setRaised(!raised);
    };
    li.addEventListener("pointerup", (e) => end(e, false));
    li.addEventListener("pointercancel", (e) => end(e, true));
  }

  function cardElement(card: string): HTMLLIElement {
    const li = document.createElement("li");
    li.className = "gh-card";
    li.dataset.germanCard = card;
    const title = session.engine.germanCard(card)?.title ?? "";
    li.innerHTML = `<img src="${cardImage(card)}" alt="${esc(t("germanHand.cardAlt", { card, title }))}" draggable="false">`;
    li.title = t("germanHand.hint");
    li.addEventListener("animationend", () => li.classList.remove("entering"));
    bindGestures(li, card);
    return li;
  }

  function slotElement(card: string): HTMLLIElement {
    const li = document.createElement("li");
    li.className = "gh-slot";
    // Cards down: only "Undo P26", inside the title band; cards up: the text and "Undo".
    li.innerHTML = `<span class="gh-slot-text">${esc(t("germanHand.played", { card }))}</span>` +
      `<button type="button" class="btn"><span class="when-raised">${esc(t("germanHand.undo"))}</span><span class="when-lowered">${esc(t("germanHand.undoCard", { card }))}</span></button>`;
    li.querySelector("button")!.addEventListener("click", () => session.undo());
    return li;
  }

  function render(state: GameState, events: GameEvent[], undone: boolean) {
    const piles = state.germanCards;
    root.hidden = !piles;
    area?.classList.toggle("has-german-hand", !!piles);
    if (!piles) {
      list.replaceChildren();
      shown = new Map();
      undoSlot = null;
      setRaised(false);
      return;
    }
    const played = undone ? undefined : events.find((e) => e.type === "GermanCardPlayed");
    if (played) undoSlot = { card: played.card, slot: played.slot, depth: session.depth };
    else if (undoSlot && session.depth !== undoSlot.depth) undoSlot = null;
    // A new hand dealt: every card comes in again, from the left.
    if (events.some((e) => e.type === "GermanCardsDealt")) shown = new Map();
    const next = new Map<string, HTMLLIElement>();
    let entering = 0;
    const items: HTMLLIElement[] = piles.hand.map((card) => {
      let li = shown.get(card);
      if (li) {
        li.classList.remove("flying", "held", "will-play");
        tilt(li, null);
      } else {
        li = cardElement(card);
        if (!reduceMotion()) {
          li.classList.add("entering");
          li.style.setProperty("--i", String(entering++));
        }
      }
      next.set(card, li);
      return li;
    });
    if (undoSlot) items.splice(Math.min(undoSlot.slot, items.length), 0, slotElement(undoSlot.card));
    shown = next;
    // Q148: overlapping when the hand is wider than the map; each card covers the left edge of the next.
    items.forEach((li, i) => li.style.setProperty("--z", String(items.length - i)));
    root.style.setProperty("--n", String(Math.max(1, items.length)));
    list.replaceChildren(...items);
    // Q147: the Soviet draw pile empty, the German impulses in a row: the hand is filled by hand.
    const sovietPileEmpty = !!state.sovietCards && state.sovietCards.drawPile.length === 0;
    fill.hidden = !(state.started && !state.result && sovietPileEmpty && !session.engine.whyNotFillHand(state));
    fill.title = t("germanHand.fillWhy", { size: session.engine.germanHandSize(state) });
  }

  session.subscribe((state, events, undone) => {
    const command = session.depth ? session.commandsSince(session.depth - 1)[0] : undefined;
    render(state, events, undone);
    const stage = state.combat?.stage;
    if (state.germanCards && !undone && events.length) {
      // The bot plays: the map is left clear.
      if (command?.type === "RunBotImpulse") setRaised(false);
      // The German impulse begins (Start, or the Soviet impulse over), or a combat asks for
      // the player's tactics: the cards come up by themselves.
      const impulseOver = (command?.type === "RunBotImpulse" || command?.type === "ContinueBotImpulse") && !state.botImpulse && !state.combat;
      if (events.some((e) => e.type === "GameStarted") || impulseOver || (stage === "tactics" && lastStage !== "tactics")) raiseSoon();
    }
    lastStage = stage;
  });
  render(session.state, [], false);
}

/**
 * Q152: Soviet Intelligence in defense cancels the German combat tactics, and the cards played
 * as tactics go back to the hand (EVENTS & TACTICS player aid). The cards are not tied to the
 * engine: the window lists the cards played since the attack was declared, the player ticks
 * those played as tactics and gives them back.
 */
export function mountGermanIntelligence(root: HTMLElement, session: GameSession) {
  const close = () => { root.hidden = true; };
  /** The cancelled tactics already shown, so that the window opens once per combat. */
  let shownFor: string | null = null;

  /** Cards played since the combat began, still in the discards. */
  function playedInCombat(state: GameState): string[] {
    const target = state.combat?.target;
    const entries = session.entries();
    const cards: string[] = [];
    for (let i = entries.length - 1; i >= 0 && entries[i].before.combat?.target === target; i--)
      for (const e of entries[i].events) if (e.type === "GermanCardPlayed") cards.unshift(e.card);
    const p = state.germanCards;
    return cards.filter((c) => p?.primaryDiscard.includes(c) || p?.supplementalDiscard.includes(c));
  }

  function open(cards: string[]) {
    const item = (card: string) => {
      const title = session.engine.germanCard(card)?.title ?? "";
      return `<li><label><input type="checkbox" value="${esc(card)}" checked> <b>${esc(card)}</b> ${esc(title)}</label></li>`;
    };
    root.innerHTML = `
      <h2>${esc(t("germanHand.intel.title"))}</h2>
      <p>${esc(t("germanHand.intel.text"))}</p>
      <p>${esc(t("germanHand.intel.todo"))}</p>
      <ul class="german-intel-cards">${cards.map(item).join("")}</ul>
      <div class="german-ask-actions">
        <button type="button" class="btn" data-answer="return">${esc(t("germanHand.intel.return"))}</button>
        <button type="button" class="btn quiet" data-answer="close">${esc(t("germanHand.intel.close"))}</button>
      </div>`;
    root.hidden = false;
    root.querySelector<HTMLButtonElement>("[data-answer=return]")?.focus();
  }

  root.addEventListener("change", () => {
    const any = !!root.querySelector("input:checked");
    root.querySelector<HTMLButtonElement>("[data-answer=return]")!.disabled = !any;
  });
  root.addEventListener("click", (e) => {
    const answer = (e.target as HTMLElement).closest<HTMLElement>("[data-answer]")?.dataset.answer;
    if (answer === "return") {
      const cards = [...root.querySelectorAll<HTMLInputElement>("input:checked")].map((i) => i.value);
      if (cards.length) session.dispatch({ type: "ReturnGermanCards", cards });
    }
    if (answer) close();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !root.hidden) { e.preventDefault(); close(); }
  }, true);
  session.onRestore(() => { close(); shownFor = null; });

  session.subscribe((state, events, undone) => {
    const cancelled = state.combat?.tactics.find((x) => x.cancelled?.length)?.cancelled;
    const key = cancelled && state.germanCards ? `${state.combat!.target}:${session.depth}` : null;
    // Undone, or the combat over: the window has nothing left to give back.
    if (!cancelled) { close(); if (!state.combat) shownFor = null; return; }
    if (undone || !events.length || !key || shownFor?.startsWith(`${state.combat!.target}:`)) return;
    const cards = playedInCombat(state);
    if (!cards.length) return;
    shownFor = key;
    open(cards);
  });
}

/**
 * The secret question (D19): ten clicks on hex 0101, at most two seconds apart, before Start.
 * Chosen once, the German cards stay for the whole game.
 */
export function mountGermanAsk(root: HTMLElement, session: GameSession) {
  root.innerHTML = `
    <h2>${esc(t("germanHand.ask.title"))}</h2>
    <p>${esc(t("germanHand.ask.text"))}</p>
    <p class="german-ask-help"><a href="src/help/german-cards/" target="_blank" rel="noopener">${esc(t("germanHand.ask.help"))}</a></p>
    <div class="german-ask-actions">
      <button type="button" class="btn" data-answer="yes">${esc(t("germanHand.ask.yes"))}</button>
      <button type="button" class="btn quiet" data-answer="no">${esc(t("germanHand.ask.no"))}</button>
    </div>`;
  const close = () => { root.hidden = true; };
  root.addEventListener("click", (e) => {
    const answer = (e.target as HTMLElement).closest<HTMLElement>("[data-answer]")?.dataset.answer;
    if (answer === "yes") session.chooseGermanCards();
    if (answer) close();
  });
  // Escape closes the question first (Q101): the key is taken before the page's handler.
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !root.hidden) { e.preventDefault(); close(); }
  }, true);
  session.onRestore(close);

  let taps = 0, last = 0;
  return {
    /** A click on a hex of the map: the tenth on 0101 in a row asks the question. */
    tap(hex: string) {
      if (hex !== "0101") { taps = 0; return; }
      if (session.state.started || session.germanCards) return;
      const now = performance.now();
      taps = now - last <= 2000 ? taps + 1 : 1;
      last = now;
      if (taps < 10) return;
      taps = 0;
      root.hidden = false;
      root.querySelector<HTMLButtonElement>("[data-answer=yes]")?.focus();
    },
  };
}
