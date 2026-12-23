// How the combat chits work (D20): the rules of the chits in short (2.22, 12.4, 12.41, 12.42,
// 12.5), with a chit of the game as an example, and what the app does with them. Wiring only:
// the texts are in src/i18n/en.json.
import { COMBAT_CHITS } from "../../core/combat-chits";
import { applyI18n, t } from "../../i18n/i18n";
import type { MessageKey } from "../../i18n/message";
import { staticUrl } from "../../ui/static-url";

/** The chit shown as the example: a P on its front (2.22). */
const EXAMPLE = 11;

/** The sections, in order: a title and its paragraphs (HTML from en.json). */
const SECTIONS: { title: MessageKey; items: MessageKey[]; example?: true }[] = [
  { title: "combatHelp.chits.title", items: ["combatHelp.chits.sides", "combatHelp.chits.priority", "combatHelp.chits.dark"], example: true },
  { title: "combatHelp.count.title", items: ["combatHelp.count.min", "combatHelp.count.max", "combatHelp.count.mandatory"] },
  { title: "combatHelp.draw.title", items: ["combatHelp.draw.soviet", "combatHelp.draw.german"] },
  { title: "combatHelp.read.title", items: ["combatHelp.read.each", "combatHelp.read.situations"] },
  { title: "combatHelp.hits.title", items: ["combatHelp.hits.sum"] },
  { title: "combatHelp.cup.title", items: ["combatHelp.cup.out", "combatHelp.cup.dark", "combatHelp.cup.turn"] },
  { title: "combatHelp.app.title", items: ["combatHelp.app.on", "combatHelp.app.soviet", "combatHelp.app.german", "combatHelp.app.sheet", "combatHelp.app.commandValue", "combatHelp.app.final"] },
];

const scan = (id: number, side: "frt" | "bck") => staticUrl(`assets/chits/comchit_${id}${side}.png`);

/** The example chit, both sides, and how it reads at three ratios. */
function example(): string {
  return `<figure class="example">
      <div class="faces">
        <img src="${scan(EXAMPLE, "frt")}" alt="${t("combatHelp.example.front", { id: EXAMPLE })}">
        <img src="${scan(EXAMPLE, "bck")}" alt="${t("combatHelp.example.back", { id: EXAMPLE })}">
      </div>
      <figcaption>${t("combatHelp.example.caption", { id: EXAMPLE })}</figcaption>
    </figure>`;
}

function init() {
  applyI18n();
  document.title = t("combatHelp.title");
  const dark = COMBAT_CHITS.filter((c) => c.dark).map((c) => String(c.id));
  const root = document.getElementById("help") as HTMLElement;
  root.innerHTML = SECTIONS.map((s) => `<section>
      <h2>${t(s.title)}</h2>
      ${s.items.map((k) => `<p>${t(k, { chits: dark })}</p>`).join("")}
      ${s.example ? example() : ""}
    </section>`).join("");
}

init();
