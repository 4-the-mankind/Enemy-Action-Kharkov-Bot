// The secret options (D19, D20): ten clicks on hex 0101, at most two seconds apart, before
// Start, open a window with two switches, off by default: the German cards (D19) and the combat
// chits drawn by the app (D20), each with its help page. A switch acts on the game at once
// (Q157) and turns on and off freely while the window is open (Q159); once it is closed, an
// option turned on stays on, greyed, for the whole game. None after Start.
import { t } from "../../i18n/i18n";
import type { MessageKey } from "../../i18n/message";
import type { GameSession } from "../state/session";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

type OptionId = "germanCards" | "combatChits";

const OPTIONS: { id: OptionId; label: MessageKey; text: MessageKey; help: MessageKey; page: string }[] = [
  { id: "germanCards", label: "secretOptions.germanCards.label", text: "secretOptions.germanCards.text", help: "secretOptions.germanCards.help", page: "src/help/german-cards/" },
  { id: "combatChits", label: "secretOptions.combatChits.label", text: "secretOptions.combatChits.text", help: "secretOptions.combatChits.help", page: "src/help/combat-chits/" },
];

export function mountSecretOptions(root: HTMLElement, session: GameSession) {
  const chosen = (id: OptionId) => (id === "germanCards" ? session.germanCards : session.combatChits);
  /** Q159: the options on when the window opened, locked; the others switch freely until it closes. */
  let locked = new Set<OptionId>();

  function render() {
    root.innerHTML = `
      <h2>${esc(t("secretOptions.title"))}</h2>
      <p>${esc(t("secretOptions.text"))}</p>
      <ul class="secret-list">${OPTIONS.map((o) => `<li>
        <label class="secret-switch"><input type="checkbox" role="switch" data-option="${o.id}"${chosen(o.id) ? " checked" : ""}${locked.has(o.id) ? " disabled" : ""}>` +
          `<span class="track" aria-hidden="true"></span><span class="s-label"><b>${esc(t(o.label))}</b><small>${esc(t(o.text))}</small></span></label>
        <a href="${o.page}" target="_blank" rel="noopener">${esc(t(o.help))}</a>
      </li>`).join("")}</ul>
      <div class="german-ask-actions"><button type="button" class="btn" data-close>${esc(t("secretOptions.close"))}</button></div>`;
  }

  const close = () => { root.hidden = true; };
  root.addEventListener("change", (e) => {
    const input = e.target as HTMLInputElement;
    const id = input.dataset.option as OptionId | undefined;
    if (!id || locked.has(id)) return;
    if (id === "germanCards") { if (input.checked) session.chooseGermanCards(); else session.withdrawGermanCards(); }
    else if (input.checked) session.chooseCombatChits(); else session.withdrawCombatChits();
    render();
    root.querySelector<HTMLInputElement>(`[data-option="${id}"]`)?.focus();
  });
  root.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest("[data-close]")) close();
  });
  // Escape closes the window first (Q101): the key is taken before the page's handler.
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !root.hidden) { e.preventDefault(); close(); }
  }, true);
  session.onRestore(close);
  // Start while the window is open: the options shown are in the game, the window closes.
  session.subscribe((state) => { if (state.started && !root.hidden) close(); });
  render();

  let taps = 0, last = 0;
  return {
    /** A click on a hex of the map: the tenth on 0101 in a row opens the window, before Start. */
    tap(hex: string) {
      if (hex !== "0101") { taps = 0; return; }
      if (session.state.started) return;
      const now = performance.now();
      taps = now - last <= 2000 ? taps + 1 : 1;
      last = now;
      if (taps < 10) return;
      taps = 0;
      locked = new Set(OPTIONS.map((o) => o.id).filter(chosen));
      render();
      root.hidden = false;
      (root.querySelector<HTMLInputElement>("[data-option]:not(:disabled)") ?? root.querySelector<HTMLButtonElement>("[data-close]"))?.focus();
    },
  };
}
