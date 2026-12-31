// How to play the German cards (D19, Q151): the rules of the German command cards in short,
// with their rule numbers, and the cards and hand size of each game-turn read from the data.
// Wiring only: the texts are in src/i18n/en.json.
import { parseGermanCards, type GermanCard } from "../../core/german-cards";
import { applyI18n, t } from "../../i18n/i18n";
import type { MessageKey } from "../../i18n/message";
import { staticUrl } from "../../ui/static-url";

/** The sections, in order: a title and its paragraphs (HTML from en.json). */
const SECTIONS: { title: MessageKey; items: MessageKey[]; table?: true }[] = [
  { title: "germanHelp.deck.title", items: ["germanHelp.deck.primary", "germanHelp.deck.entry", "germanHelp.deck.turn1", "germanHelp.deck.mud"], table: true },
  { title: "germanHelp.impulse.title", items: ["germanHelp.impulse.play", "germanHelp.impulse.commands", "germanHelp.impulse.higher", "germanHelp.impulse.pass"] },
  { title: "germanHelp.draw.title", items: ["germanHelp.draw.refill", "germanHelp.draw.app", "germanHelp.draw.end"] },
  { title: "germanHelp.consecutive.title", items: ["germanHelp.consecutive.rule", "germanHelp.consecutive.not"] },
  { title: "germanHelp.tactics.title", items: ["germanHelp.tactics.when", "germanHelp.tactics.howMany", "germanHelp.tactics.benefit", "germanHelp.tactics.chits", "germanHelp.tactics.cards", "germanHelp.tactics.intelligence"] },
  { title: "germanHelp.commandValue.title", items: ["germanHelp.commandValue.what", "germanHelp.commandValue.intelligence"] },
  { title: "germanHelp.events.title", items: ["germanHelp.events.badges", "germanHelp.events.any"] },
  { title: "germanHelp.discards.title", items: ["germanHelp.discards.rule"] },
  { title: "germanHelp.app.title", items: ["germanHelp.app.read", "germanHelp.app.play", "germanHelp.app.rise", "germanHelp.app.pile"] },
];

interface Turn { turn: number; germanHand?: number; germanSupplemental?: number }

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** Hand size, supplemental cards dealt and cards entering play, turn by turn (calendar, card display). */
function turnTable(turns: Turn[], cards: GermanCard[]): string {
  const entering = (turn: number) => cards.filter((c) => c.entryTurn === turn)
    .map((c) => `${c.id}${c.primary ? ` <span class="primary">${esc(t("germanHelp.table.primary"))}</span>` : ""}${c.startInHand ? ` <span class="primary">${esc(t("germanHelp.table.inHand"))}</span>` : ""}`).join(", ");
  const rows = turns.map((r) => `<tr><th scope="row">${r.turn}</th><td>${r.germanHand ?? "—"}</td><td>${r.germanSupplemental ?? "—"}</td><td>${entering(r.turn) || "—"}</td></tr>`).join("");
  return `<table class="turns"><thead><tr>
      <th scope="col">${esc(t("germanHelp.table.turn"))}</th><th scope="col">${esc(t("germanHelp.table.hand"))}</th>
      <th scope="col">${esc(t("germanHelp.table.supplemental"))}</th><th scope="col">${esc(t("germanHelp.table.entering"))}</th>
    </tr></thead><tbody>${rows}</tbody></table>`;
}

async function init() {
  applyI18n();
  document.title = t("germanHelp.title");
  const root = document.getElementById("help") as HTMLElement;
  let table = "";
  try {
    const get = async (path: string) => {
      const res = await fetch(staticUrl(path), { cache: "no-store" });
      if (!res.ok) throw new Error(`${path} could not be loaded.`);
      return res.json();
    };
    const [calendar, cards] = await Promise.all([get("data/calendar.json"), get("data/german-cards.json")]);
    table = turnTable((calendar as { turns: Turn[] }).turns, parseGermanCards(cards));
  } catch (err) {
    const el = document.getElementById("error") as HTMLElement;
    el.hidden = false;
    el.textContent = (err as Error).message;
  }
  root.innerHTML = SECTIONS.map((s) => `<section>
      <h2>${t(s.title)}</h2>
      ${s.items.map((k) => `<p>${t(k)}</p>`).join("")}
      ${s.table ? table : ""}
    </section>`).join("");
}

init();
