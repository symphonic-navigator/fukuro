// Steps that bring the saves of old versions up to date. A game exports them from its saves.ts: docs/cookbook/bring-old-saves-up-to-date.md
/** What a step of a game gets beside the save. */
export interface StepTools {
  /** A scene as this version of the game has it, by the name of its file. A save carries the scene it was made in. */
  scene(file: string): Record<string, any>
  /** Gives a thing another ID, wherever it stands in the save: as a value, as a name of a field, in the rules and in the story. */
  rename(old: string, now: string): void
}
/** Turns what one version has saved into what the next one would have. It gets a copy and may change it. */
export type SaveStep = (save: Record<string, any>, tools: StepTools) => Record<string, any>
