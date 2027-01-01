// A sequence: the game takes the camera, shows something, and gives it back. What it shows and what it changes are two things.
import type { Effect, Json, Vocabulary } from '@fukuro/story'

/** Where the camera looks, in the numbers of the camera panel. What is left out stays as it is. */
export interface SequenceShot {
  /** Somebody of the story, "speaker" for whoever leads the party, a spot or an object of the scene by its key, or a place in squares. */
  on?: string | readonly [number, number]
  /** Degrees. */
  rotation?: number
  tilt?: number
  /** How far away, in squares. */
  zoom?: number
}
/** How a sound plays: `loud` 1 is as recorded, `pitch` 2 an octave higher, `muffle` lets nothing higher through, in Hz. */
export interface SequenceSound { loud?: number; pitch?: number; muffle?: number }
/** A way somebody goes for the eyes: `from` and `to` are the key of a spot, an object or a passage, somebody, "speaker", or a place in squares. Without them it is where they stand. */
export interface SequenceWalk { from?: string | readonly [number, number]; to?: string | readonly [number, number]; /** Not at a walk. */ run?: boolean }
/** Where the words of somebody stand: at the key of a spot, an object or a passage, somebody, or a place in squares, and `height` feet above it. Without `on` they stand over the head of whoever speaks. */
export interface SequenceVoice { on?: string | readonly [number, number]; height?: number }
/** What a sequence can do while it has the camera. Once it is over, also by a skip, nothing here answers any more. */
export interface SequenceStage {
  /** What the story said with "start". */
  readonly with: Readonly<Record<string, Json>>
  /** Without seconds it is a cut. */
  look(shot: SequenceShot, seconds?: number): Promise<void>
  wait(seconds: number): Promise<void>
  /** Somebody does a movement of the game once: a character of the story, or "speaker" for whoever leads the party. It goes on until the movement is over.
   *  Whoever cannot do it, because they are not there, sit, or are no figure that takes movements, leaves it out. */
  move(who: string, movement: string): Promise<void>
  /** Somebody walks or runs, around walls and through doors, until they are there. Where they stand afterwards is up to the effects, such as "go-to": call next() for it first and leave out `to`.
   *  Whoever is not there, or finds no way, leaves it out. */
  walk(who: string, how: SequenceWalk): Promise<void>
  /** Somebody says the lines of a bark that fit: one hears them, and reads them over their head. It goes on when the last one is said.
   *  The story hears nothing of it, for whoever skips the sequence has not heard it either. */
  say(bark: string, how?: SequenceVoice): Promise<void>
  /** Somebody is not seen until the sequence is over, or until they are shown again: they are in a cupboard, or something else stands in for them. They can still speak.
   *  "party" is everybody in the party, for a close-up without backs in the way. */
  hide(who: string, hidden?: boolean): void
  /** A sound of the game or of the engine, by its name. Nothing waits for it. One that nobody has recorded is silent. */
  sound(name: string, how?: SequenceSound): void
  /** Now the next one of the effects happens. */
  next(): void
  /** For sounds and other things of your own: it aborts when the sequence is over, however it ended. */
  readonly signal: AbortSignal
}
/**
 * `effects` is what changes, in this order. Whoever skips the sequence gets all of them, and so does everybody when the show breaks off.
 * `show` is only for the eyes. It says with next() when an effect happens; those it leaves out happen at its end.
 */
export interface Sequence {
  doc?: string
  params?: Vocabulary['actions'][string]['params']
  effects?: readonly Effect[]
  show(stage: SequenceStage): Promise<void> | void
}
export const SEQUENCE_OUTCOME = 'done'
/** Every sequence is an action a story can start. */
export const sequenceActions = (sequences: Readonly<Record<string, Sequence>>): Vocabulary['actions'] =>
  Object.fromEntries(Object.entries(sequences).map(([name, { doc, params = {} }]) => [name, { params, outcomes: [SEQUENCE_OUTCOME], doc: doc ?? 'A sequence.' }]))
