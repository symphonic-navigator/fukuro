// What the frames, the lamp and the hints have to know: which look, where the seam is, and what the player holds in their hands.
import { useSyncExternalStore } from 'react'
import type { PadType } from '../Keycap.tsx'
import { DEFAULT_SKIN, skinCalled, skinOf, type Skin } from './skins.ts'

/** What the player used last. */
export type Hand = 'mouse' | 'pad' | 'keys'
export interface Scenery {
  skin: string
  /** From -1 to 1: what the one leans to whom the screen is about. Moves the seam. */
  lean: number
  hand: Hand
  /** Whose signs stand on the buttons. */
  pad: PadType
}
let now: Scenery = { skin: DEFAULT_SKIN, lean: 0, hand: 'mouse', pad: 'xbox' }
const heard = new Set<() => void>()
export const scenery = (): Scenery => now
export function onScenery(run: () => void): () => void {
  heard.add(run)
  return () => heard.delete(run)
}
export function setScenery(part: Partial<Scenery>): void {
  const next = { ...now, ...part }
  if (next.skin === now.skin && next.lean === now.lean && next.hand === now.hand && next.pad === now.pad) return
  now = next
  if (typeof document !== 'undefined') {
    document.documentElement.dataset['hand'] = now.hand
    document.documentElement.dataset['skin'] = now.skin
  }
  for (const run of heard) run()
}
/** The look that is on right now. */
export const useSkin = (): Skin => skinCalled(useSyncExternalStore(onScenery, () => now.skin, () => now.skin))
export const useHand = (): Hand => useSyncExternalStore(onScenery, () => now.hand, () => now.hand)
export const usePadType = (): PadType => useSyncExternalStore(onScenery, () => now.pad, () => now.pad)
export { skinOf }
