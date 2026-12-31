// Reserve notice (Q181, task 5.15): when Next turn stops in the Reserve Phase (4.0 I, 7.3), a slip
// at the top of the map says that the delayed reserves may deploy without a card, lists those
// still in their box, and ends the phase with "Continue to supply phase" (ContinueTurn). It
// stays at the top so the hexes lit for a deployment remain in view; clicks pass through it
// but for its button. It follows the state: an Undo or a loaded game brings it back or hides it.
import type { GameState } from "../../engine/types";
import type { GameSession } from "../state/session";
import { t } from "../../i18n/i18n";

export function mountReserveNotice(root: HTMLElement, session: GameSession) {
  const engine = session.engine;
  const name = (id: string) => engine.unit(id)?.designation ?? id;
  let shown = false;

  function render(state: GameState) {
    const phase = state.reservePhase;
    if (!phase) {
      if (shown) { root.hidden = true; root.innerHTML = ""; shown = false; }
      return;
    }
    const waiting = engine.reserveDeployment.delayed(state);
    if (!shown) {
      root.innerHTML = `<h2></h2><p class="text"></p><p class="units"></p>` +
        `<button type="button" class="btn ink" data-action="continue"></button><p class="wait-note" role="status"></p>`;
      shown = true;
      root.hidden = false;
    }
    root.querySelector("h2")!.textContent = t("reserveNotice.title", { turn: state.turn });
    root.querySelector(".text")!.textContent = t("reserveNotice.text");
    root.querySelector(".units")!.textContent = waiting.length ? t("reserveNotice.waitingUnits", { units: waiting.map(name) }) : t("reserveNotice.allDeployed");
    root.querySelector("[data-action=continue]")!.textContent = t("reserveNotice.continue");
  }

  root.addEventListener("click", (e) => {
    if (!(e.target as Element).closest("[data-action=continue]")) return;
    const refused = session.dispatch({ type: "ContinueTurn" }).find((ev) => ev.type === "CommandRejected");
    const note = root.querySelector(".wait-note");
    if (note) note.textContent = refused ? t(refused.reason) : "";
  });
  session.subscribe((state) => render(state));
  render(session.state);
}
