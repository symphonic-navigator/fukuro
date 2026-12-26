// What the screen knows about the controller.
import type { Button, Hint } from '@fukuro/ui'

export interface PadView {
  /** It was used last, not the mouse. */
  active: boolean
  type: 'xbox' | 'ps'
  /** It walks through the buttons on the screen; otherwise it points at the table. */
  hud: boolean
  /** The slot of the skill bar that is marked. */
  slot: number | null
  /** About the marked button. */
  words: { text: string; bad: boolean } | null
  holding: Button | null
  /** What the buttons do right now. */
  hints: Hint[]
  /** Where it points, in pixels of the window. Changes without a notice. */
  at: { x: number; y: number } | null
}
export const IDLE_PAD: PadView = { active: false, type: 'xbox', hud: false, slot: null, words: null, holding: null, hints: [], at: null }

/** Whether the screen can stay as it is. Only the place it points at may change unseen: whoever follows it looks by themselves. */
export function looksSame(a: PadView, b: PadView): boolean {
  const seen = ({ at: _, ...rest }: PadView) => rest
  return (Object.keys(seen(b)) as (keyof PadView)[]).every((key) => JSON.stringify(a[key]) === JSON.stringify(b[key]))
}
