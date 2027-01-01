// What the screen knows about the controller.
import type { Button, Hint } from '@fukuro/ui'

export interface PadView {
  /** It was used last, not the mouse. In a window that goes for the keyboard too. */
  active: boolean
  type: 'xbox' | 'ps'
  /** The keyboard does what a controller would: it walks through a window. */
  keys: boolean
  /** It walks through the buttons on the screen; otherwise it points at the table. */
  hud: boolean
  /** On the road something asks for whom it is, and A means everybody: the light is on that button, not on a hero. */
  everybody: boolean
  /** About the marked button. */
  words: { text: string; bad: boolean } | null
  holding: Button | null
  /** What the buttons do right now. */
  hints: Hint[]
  /** Where it points, in pixels of the window. Changes without a notice. */
  at: { x: number; y: number } | null
}
export const IDLE_PAD: PadView = { active: false, type: 'xbox', keys: false, hud: false, everybody: false, words: null, holding: null, hints: [], at: null }

/** Whether the screen can stay as it is. Only the place it points at may change unseen: whoever follows it looks by themselves. */
export function looksSame(a: PadView, b: PadView): boolean {
  const seen = ({ at: _, ...rest }: PadView) => rest
  return (Object.keys(seen(b)) as (keyof PadView)[]).every((key) => JSON.stringify(a[key]) === JSON.stringify(b[key]))
}
/** On the card of a hint, and beside the button of the controller that puts it away. */
export const GOT_IT = 'Got it'
/** What B says while large words stand in the picture. */
/** At the fight that is over. */
export const LOOK_BACK = 'Look back at the fight'
export const AWAY = 'Put it away'
