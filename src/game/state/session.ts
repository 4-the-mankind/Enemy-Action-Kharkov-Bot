// The game session on the UI side (D12): current state, past states for undo, the steps undone
// for redo, and the events of each step for the views to play. No rule here: everything goes
// through step. Undo stops at the start of the German impulse under way (Q115): it never takes
// back Start, a new turn, nor a Soviet impulse once run.
import type { Engine } from "../../engine/engine";
import { emptyState, type Command, type GameEvent, type GameState } from "../../engine/types";
import type { ReplayStep } from "./save-file";

/** `undo` is true when the state went back one step (no events then). */
export type SessionListener = (state: GameState, events: GameEvent[], undo: boolean) => void;

/** Q115: commands that open a German impulse (or play the bot's), never undone. */
const UNDO_FLOOR = new Set<Command["type"]>(["StartGame", "NextTurn", "ContinueTurn", "RunBotImpulse", "ContinueBotImpulse"]);

export class GameSession {
  private current: GameState = emptyState();
  /** The position the history starts from (D16: a save keeps it with the commands). */
  private first: GameState = this.current;
  /** Each state change: the state before it, the command that made it and its events (D16 keeps the commands). */
  private readonly history: ReplayStep[] = [];
  /** The steps undone, the last one undone at the end, with the state they reached (Q118: not saved). */
  private readonly undone: { step: ReplayStep; state: GameState }[] = [];
  /** The state written to the last save file, or loaded: the game has changed since when it is no longer current. */
  private saved: GameState = this.current;
  private readonly listeners: SessionListener[] = [];
  /**
   * D19: the German cards chosen during the set-up (the secret option), until Start carries
   * them into the game. Never taken back: no Undo of the set-up removes them.
   */
  private germanPending = false;
  private germanSaved = false;
  /** D20: the combat chit cup chosen during the set-up, like the German cards. */
  private chitsPending = false;
  private chitsSaved = false;
  private readonly restored: (() => void)[] = [];

  constructor(readonly engine: Engine) {}

  get state(): GameState { return this.current; }

  /** The position the commands start from. */
  get start(): GameState { return this.first; }

  /** Number of state changes so far. */
  get depth(): number { return this.history.length; }

  /** Commands that changed the state since a given depth, in order. */
  commandsSince(depth: number): Command[] { return this.history.slice(depth).map((h) => h.command); }

  /** The events of each state change, in order (the log rebuilt after a load). */
  steps(): readonly GameEvent[][] { return this.history.map((h) => h.events); }

  /** Each state change with the states around it (the log places its lines by turn and impulse). */
  entries(): { before: GameState; events: GameEvent[]; after: GameState }[] {
    return this.history.map((h, i) => ({ before: h.state, events: h.events, after: this.history[i + 1]?.state ?? this.current }));
  }

  /** The game changed since it was last saved or loaded (Q94: warnings before it is lost). */
  get dirty(): boolean { return this.current !== this.saved || this.germanPending !== this.germanSaved || this.chitsPending !== this.chitsSaved; }

  markSaved() { this.saved = this.current; this.germanSaved = this.germanPending; this.chitsSaved = this.chitsPending; }

  /** D19: the virtual German deck is (or will be, at Start) in this game. */
  get germanCards(): boolean { return !!this.current.germanCards || this.germanPending; }

  /** D19: chosen during the set-up, before Start (kept in a save of the set-up). */
  get germanCardsChosen(): boolean { return this.germanPending && !this.current.started; }

  /** D19: the secret option, only before Start; it stays for the whole game. */
  chooseGermanCards() {
    if (this.current.started || this.germanPending) return;
    this.germanPending = true;
    this.emit([], false);
  }

  /** Q159: the choice taken back, before Start only (the secret window locks it once closed). */
  withdrawGermanCards() {
    if (this.current.started || !this.germanPending) return;
    this.germanPending = false;
    this.emit([], false);
  }

  /** D20: the app draws the combat chits (or will, from Start on). */
  get combatChits(): boolean { return !!this.current.chitCup || this.chitsPending; }

  /** D20: chosen during the set-up, before Start (kept in a save of the set-up). */
  get combatChitsChosen(): boolean { return this.chitsPending && !this.current.started; }

  /** D20: the secret option, only before Start; it stays for the whole game. */
  chooseCombatChits() {
    if (this.current.started || this.chitsPending) return;
    this.chitsPending = true;
    this.emit([], false);
  }

  /** Q159: the choice taken back, before Start only (the secret window locks it once closed). */
  withdrawCombatChits() {
    if (this.current.started || !this.chitsPending) return;
    this.chitsPending = false;
    this.emit([], false);
  }

  /** Runs one command; a refused command leaves the state (and the undo history) unchanged. */
  dispatch(command: Command): GameEvent[] {
    // D19: Start deals the German cards chosen during the set-up.
    if (command.type === "StartGame" && this.germanPending && !command.germanCards) command = { ...command, germanCards: true };
    // D20: and the combat chit cup.
    if (command.type === "StartGame" && this.chitsPending && !command.combatChits) command = { ...command, combatChits: true };
    const { state, events } = this.engine.step(this.current, command);
    if (state !== this.current) {
      this.history.push({ state: this.current, command, events });
      this.current = state;
      this.undone.length = 0;
    }
    this.emit(events, false);
    return events;
  }

  /**
   * Replaces the game with a loaded one (task 5.2): its start position, the steps replayed and
   * the state reached. The views redraw from the state; `onRestore` listeners rebuild from the steps.
   */
  restore(start: GameState, steps: ReplayStep[], state: GameState, germanCards = false, combatChits = false) {
    this.germanPending = this.germanSaved = germanCards && !state.started;
    this.chitsPending = this.chitsSaved = combatChits && !state.started;
    this.first = start;
    this.history.splice(0, this.history.length, ...steps);
    this.undone.length = 0;
    this.current = state;
    this.saved = state;
    for (const f of this.restored) f();
    this.emit([], false);
  }

  /**
   * Number of steps Undo never takes back (Q115-Q116): up to the last Start, Next turn, Run bot
   * impulse or Continue, or (D20, Q156) the last step that drew chits from the cup. The Next turn
   * that ended the game is not one: the end slip's "Undo" takes it back.
   */
  get undoFloor(): number {
    for (let i = this.history.length - 1; i >= 0; i--) {
      const after = this.history[i + 1]?.state ?? this.current;
      const floor = UNDO_FLOOR.has(this.history[i].command.type) || this.history[i].events.some((e) => e.type === "ChitsDrawnFromCup");
      if (floor && !after.result) return i + 1;
    }
    return 0;
  }

  canUndo(): boolean { return this.history.length > this.undoFloor; }

  undo() {
    if (!this.canUndo()) return;
    const step = this.history.pop()!;
    this.undone.push({ step, state: this.current });
    this.current = step.state;
    this.emit([], true);
  }

  /** Redo is possible until a command changes the state (Q117). */
  canRedo(): boolean { return this.undone.length > 0; }

  /** Takes the last step undone again, with its events (the log and the views play them again). */
  redo() {
    const last = this.undone.pop();
    if (!last) return;
    this.history.push(last.step);
    this.current = last.state;
    this.emit(last.step.events, false);
  }

  subscribe(f: SessionListener) { this.listeners.push(f); }

  /** Called when a loaded game replaces the current one, before the views redraw. */
  onRestore(f: () => void) { this.restored.push(f); }

  private emit(events: GameEvent[], undo: boolean) { for (const f of this.listeners) f(this.current, events, undo); }
}
