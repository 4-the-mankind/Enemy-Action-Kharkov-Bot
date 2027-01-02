# Release notes

## 0.5.5-SNAPSHOT

## 0.5.4

### Improvements

- **Combat sheet, halved strengths:** when a strength is halved (units attacking across the Dniepr, mechanized units attacking into or from a marsh, or mechanized units defending in a marsh), a line under the forces says so, for example "Strength 11 halved to 5: attacking across the Dniepr (12.41)". Nothing is added when no strength is halved.
- **Combat sheet, weak attack reminder:** in your attack's tactics step, the reminder that a weak attack draws no Soviet card (12.39) now appears only when your attack is weak, and it follows the tactics you tick: "No Soviet card: your attack is weak, 2 chits at most (12.39)" goes away as soon as a ticked tactic raises the maximum to 3 chits.
- **OKW Expedites:** when you play the event, the German units due on game-turn 6 move at once to the Turn 5 box of the reinforcements line in the Units panel, where they enter the Reserves box. Soviet units of turn 6 stay in the Turn 6 box.
- **Stacking check before the bot plays:** Run bot impulse and Next turn are refused while a hex holds more than three German units or six German steps (10.4). The message names the hexes, for example "Over-stacked: 2001": move units away or remove steps, then try again.
- **End of game:** the button of the end-of-game slip now reads "Undo", like the Undo button of the turn bar: it takes back the last action, the Next turn that ended the game, not the whole turn.

### Fixes

- **Eliminated units:** a German unit dragged from the Eliminated box straight onto the map, or back to Reinforcements, is now refused: it comes back only by a drag to the Reserves box, which is a replacement step checked against the replacement rules (16.1). A unit out of play no longer leaves the Eliminated box at all (16.2). Hold Alt to place a unit anyway.
- **Replacements of one-step units:** 429 168 Raus and 442 168 Raus, which have a single step, are refused with the right reason ("a one-step unit at full strength") instead of a message saying they have no step to regain.
- **Units panel, Eliminated box:** every eliminated or out-of-play unit now shows its one-step side, the side it comes back on, instead of the counter it had when it was eliminated.

## 0.5.3

### Improvements

- **Combat sheet, step 6:** the map instructions now say a step is removed, or the stack retreats, only if required, so a Pull Out or a loss without retreat no longer seems to ask for both.
- **Bot combats:** when the bot starts a combat, the map now zooms in smoothly on the hex attacked once its units have finished moving, close enough to read the counters around it. Zooming or panning the map yourself stops it.
- **German reserve deployment:** when you drag a German unit from the Reserves box, the map lights the hexes where it may deploy (7.1): solid for a tactical deployment, hatched where only a strategic deployment is open. A drop elsewhere is refused with the reason for each method; hold Alt to place the unit anyway. The log says which method deployed each unit.
- **Reserve Phase:** from game-turn 3, when delayed reserves may deploy without a card (7.3), Next turn stops in the Reserve Phase: a slip at the top of the map lists them, you drag them onto the lit hexes, then "Continue to supply phase" goes on with the turn.
- **Inspector during the bot's turn:** when the bot plays (Run bot impulse, or Continue after a Soviet combat), the pinned hex is released and the selection cleared, as with Esc, so the inspector no longer covers the map while the bot's units move.
- **Map painter:** a new "Army deployment areas" brush, and Shift + drag paints every hex inside the rectangle you draw (right button: erase), in one undo step. A matching "Army deployment areas" overlay shows the areas on the game map.
- **Soviet VP gauge:** the turn bar now shows the Soviet VPs on a gauge instead of the "VP" chip and the outcome label. The gauge shows this turn's German victory zone in blue and the defeat zone in red, with ticks at 19 VP (Soviet desperation) and 21 VP (far operational limit, west support line). When the VPs change, the gauge grows and its marker slides to the new total. Click it for a short sheet that names the result of the end-of-turn victory check if the VPs stay the same ("German tactical victory", "German strategic defeat", "Game goes on"…), the two VP levels of the turn, and the VPs gained or lost this turn.
- **Soviet VP hexes on the map:** a Soviet ownership marker sits on every Soviet town or city with no unit or garrison in it, so you can see which empty towns still count for the Soviets. Turn it off or on with "Soviet VP hexes" in the Overlays tab, or the V key.
- **Town names:** Valuyki, Kupiansk, Izyum, Slavyansk, Sumy, Akhtyrka and Dniprodzerzhynsk are now named with their hex number in the log, the VP sheet, the combat sheet and the bot's explanations, like the other towns and cities.

### Fixes

- **Right-click menu on the map:** the browser's own context menu no longer opens on top of the game's menu when you right-click a counter low on the map, for example to attack a Soviet unit.
- **Units panel, Reduced counters:** a 3-step unit down to its last step no longer shows its R counter in Reduced counters, since that counter is the one on the map.

## 0.5.2

### Improvements

- **Combat sheet, your tactics:** hover a German combat tactic (or hold your finger on it on a touch screen) to read its text from the Combat Tactics player aid, when you defend as when you attack.
- **Status markers on counters:** Out of Supply, Isolated, Dispersed and Improved Position markers are now small round badges with a white edge, in a row along the top of the counter, so a unit shows all its markers at once. An Improved Position no longer hides an Out of Supply or Isolated marker. On a stack, the top counter adds a numbered badge: how many units under it carry markers. The stack list shows the same badges on each counter's picture, Improved Position included, so a unit's name no longer gets squeezed out by its markers; hover a badge to read its name.

## 0.5.1

### Improvements

- **Touch screens:** double tap a counter, a hex or a row of the stack list to open its menu, as with a right-click (attack, remove a step, garrisons…). The first tap's selection is kept, so you can select your attackers, then double tap the Soviet hex to attack.

### Fixes

- **Combat chit 41, IP crossfire:** the front of chit 41 no longer applies when you attack Soviet units in an Improved Position. As the official corrections of 21 August 2022 say, IP crossfire only helps German units defending in an Improved Position against a Soviet attack.

## 0.5.0

### Fixes

- **Garrisons:** a Soviet garrison now goes by itself when one of your units next to it attacks without moving, when you name your card's activation for a Soviet Reinforce Battle, or when the app can tell that a whole corps is active (two of its units that moved or attacked started more than 6 hexes apart). A unit that moves next to a garrison and then attacks does not remove it. Remove a garrison by hand only for a unit activated next to it that neither moves nor attacks.
- **Supply along a map edge:** a road that runs along a friendly map edge before turning inland now carries supply all the way, as from the exit at 1301 through 1201 and 1202, or from 1923 through 2022 and 2122. Before, supply stopped at the first map-edge hex: units along such a road could be marked Out of Supply, and Soviet garrisons that needed that supply were not placed.
- **Soviet Forward Support:** the second Forward Support marker is now placed next to the Soviet support line, like the first one, and no longer up to six hexes beyond it.
- **Combat sheet, Attacker Command chits:** when Soviet Intelligence applies, the line now says that Intelligence sets the command value (5 for a Soviet attack, 1 for yours) and shows the Soviet card's own value beside it, instead of presenting the 5 as the card's value.

## 0.4.0

### Fixes

- **Soviet attack, your combat tactics:** when no German unit in the combat is supplied and undispersed, or when Soviet Intelligence cancels your tactics, the combat sheet no longer stops to ask for your tactics: it goes straight to the chits and says why.
- **Soviet moves next to your units:** a Soviet unit ending its move next to a German unit now shifts to the hex its tactical preferences favour around that unit (to surround it, for instance), among all the hexes its movement method allows, even off the movement arrows. The log shows the shift.
- **Soviet moves to a German unit in a logistics hex:** the Soviet unit now picks the easternmost hex it can reach next to the weakest German stack.
- **Combat strength:** a mechanized unit attacking across the Dniepr from or into a marsh hex is halved once, not divided by four.
- **Soviet retreats:** Soviet units now also avoid the hexes next to a secondary forward arrow.
- **Soviet defence on turns 1-2:** a Soviet Artillery or Fixed Artillery card now applies when you attack in the artillery barrage zone.
- **Garrisons:** declaring an attack next to a Soviet garrison no longer removes it. Remove it by hand (right-click) for a unit that attacks without moving.
- **Isolated armor:** an isolated armor unit no longer counts as armor in the Soviet attack checks and for the "Only Attacker/Defender Armor" chits.
- **Map:** hex 0509 is woods, as printed on the map (it was clear).
- **Mechanized infantry and armored cavalry:** a unit whose one-step side shows a half-track no longer counts as armor on that side (Soviet attack checks, armor chits, your first step loss, Soviet armored spearheads on turns 3-5); it still moves, retreats and advances as a mechanized unit. The Soviet Guards Cavalry Corps (1GC, 2GC, 6GC) count as armor in combat only.

### Improvements

- **Main menu:** a new stencilled title. On wide screens, a German half-track and a Soviet T-34 frame the menu on either side, at the same size, growing with the screen and centred in the window.
- **Main menu, version:** the app version and its commit show at the bottom of the menu, as written in save files.
- **Game screen, Menu button:** the Menu button at the top right is now a solid button with an exit icon, easy to spot. When the right-hand panel is folded, it moves to the bottom right of the screen instead of disappearing.
- **Map, zoom:** pinch with two fingers on a touch screen to zoom around them and move the map at the same time. A trackpad pinch zooms faster than before.

## 0.3.0

### Fixes

- **German combat tactics, Airpower and Artillery:** they are now two tactics, each with its own checkbox on the combat sheet. Before, a single "Airpower and Artillery" tactic counted as both, so a combat chit naming Artillery applied when only Airpower was played, and the reverse.
- **Attacks, Improved Positions:** an Improved Position marker is now removed when all the German units of its hex attack, at the declaration or when Assault Coordination or Reinforce Battle brings the last of them in. It comes back if the attack is cancelled, or if Soviet Intelligence cancels the tactic that brought them. Before, it stayed on the map. In a Soviet attack, the units brought by Assault Coordination or Reinforce Battle now remove the marker of their hex too.
- **Counter menu, Place Improved Position:** the option is now greyed where no Improved Position may go: a town or city hex, or a hex whose units are all dispersed, out of supply or isolated (or, from Game-turn 5, Soviet units outside Soviet support). A unit stacked with an eligible unit may still receive one. Before, clicking it in a town or city did nothing, and it placed one on ineligible units.

### Improvements

- **Turn bar, Soviet lines:** the Soviet support line and the operational limit in use are shown next to the VPs, greyed before they apply (game-turns 5 and 6). A click explains each line, which line applies at which VP level, and from when. They no longer show in the conditions bar under it.
- **Bot moves:** the map is fitted to the window (as with Fit map, key 0) when a new bot activation starts moving. Zooming or panning while the units move is kept until the end; Replay all moves keeps your view.

## 0.2.0

### Fixes

- **Combat sheet, Soviet losses:** only the unit that took the first hit had its counter; the other Soviet units hit were listed by name only.
- **Combat sheet, decision steps:** under a Soviet reserve placement (or a loss or a tactic), the rule text of each step was squeezed into a narrow column, one word per line, beside its hexes; it now reads on full lines with the hexes after it.
- **Bot decision details, pointing at a step:** the map outlined the hexes the step set aside, while the panel shows the hexes it kept in black; the map now outlines the hexes kept, the unit's hex with them (dark dashed edge over its red edge, dark inside).
- **Bot decision details during a combat:** back on the Bot or Log tab while a combat is on, the map outlines the unit's hex and the hexes of the step pointed at again; they step aside only while the Combat tab is open.
- **Bot tab, Next turn:** the card reading and the orders of the last Soviet impulse of the turn before stayed on show; the tab is now cleared when a new turn starts, as if the bot had not played yet.

### Improvements

- **Log tab, by turn and impulse:** a "Show" list above the log picks one turn (the current turn by default) or all turns. Each German and Soviet impulse has its own panel ("German impulse 2", "Soviet impulse 2"), newest first, its lines in play order. Panels are open in the current turn and with all turns shown, closed in a past turn; a panel you closed opens again when a new line arrives in it. Next turn brings the list to the new turn.
- **Overlays tab, map legend:** the legend now explains every mark drawn on the map, in five groups: bot moves, combat (Soviet and German attacks, retreat and advance hexes, Kampfgruppe range), supply lines, moving German units (reachable hexes, drop hex, drop refused), pointer and selection. The Printed map, Units and Fit map buttons now sit above it.
- **Right-hand panel tabs:** the tabs now read Bot, Combat, Log, Overlays.
- **Combat sheet, Soviet losses:** every Soviet unit hit is shown with its counter (steps lost, unit eliminated).
- **Combat sheet, 12.55 (Soviet Attacker Hit Reduction):** the note shows the calculation, e.g. "your units could absorb 4 of their 6 hits (retreat: 2 hexes, steps: 2): 4 − 2 = 2 Soviet hits".
- **"Your turn" banner:** once the Soviet impulse is over and the bot's counters have moved, a "YOUR TURN" banner fades in and out across the middle of the map (2 s). It says when the Soviet draw pile is empty, stays away while a Soviet attack waits for its combat, and never blocks the map.
- **Undo stops at the start of your German impulse:** Start, Next turn and the bot's Soviet impulse can no longer be undone (Undo on a combat sheet goes back to the sheet's first step at most). When Undo is greyed out, its tooltip says why. "Undo the last turn" at the end of the game still works.
- **Redo:** a "Redo" button next to Undo (turn bar and combat sheet), or Ctrl + Y / Ctrl + Shift + Z, plays again what you just undid, as long as you have not taken another action.
- **Supply Phase notice:** after Next turn, a slip in the middle of the map lists what the Supply Phase did, one step after the other: Soviet garrisons placed, then for each side the supply markers gained or removed and the surrenders this turn, and the Out of Supply and Isolated markers now on the map; the Soviet support line and the front objectives removed when they apply. In a heavy mud turn, it lists the markers removed. "Run bot impulse" and "Next turn" wait until you click "Continue to command phase".
- **Combat sheet, chit situations:** the list now comes from the real combat chits: every ratio printed on a chit (1.5:1 to 9:1 or more, below 1:1 to below 4:1), attacker and defender artillery, attacker command with its values, and attack, defender or Soviets not supported from game-turn 5. Large attack shows the chits it needs ("large attack: 7 needed" in a Soviet attack, 6 in a German attack).
- **Attack from the right-click menu:** on a Soviet hex, "Attack" now shows first even when no German counter is selected, greyed out, with how to select the attacking units (during your German impulse, outside a combat).
- **German attack arrows:** a German attack now shows the same arrows as a Soviet attack, in Prussian blue, from each attacking hex into the hex attacked; they fade when the combat ends.
- **German surrender (13.23):** an isolated German unit alone in its hex that still can't trace supply loses its step by itself (destroyed and out of play on its last step). For a stack, the Supply Phase notice lists its units: click the one that loses the step. "Continue to command phase", "Run bot impulse" and "Next turn" wait until every stack has lost its step. Undo takes back the choice.
