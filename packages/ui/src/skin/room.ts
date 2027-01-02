// The measure of the interface of a game. One unit is the size of a letter in a text. It follows the window, so that everything on the screen
// keeps its share of it, on a phone as on a television. In the styles: calc(3 * var(--u)). The scale the player sets comes on top (scale.ts).
import { useSyncExternalStore } from 'react'
import { uiHeight, uiWidth } from '../scale.ts'
import { onScenery, scenery } from './scenery.ts'

/** Letters never get smaller than this, nor larger, before the player has their say. */
const [LEAST, MOST] = [15, 30]
export const unitFor = (width: number, height: number): number => Math.max(LEAST, Math.min(MOST, width * 0.0118, height * 0.021))
/** What there is no room for: "snug" for party, skills and orders beside each other, "brief" for the names of all pages beside the three screens, "narrow" for three columns, "slim" for a table beside what it is about, "tight" for two columns, "low" for much height. What is wider than high keeps two columns longer: there is no height to put one below the other. `touch`: a finger does everything. Together with little height that is "palm", a phone held sideways: then the world has the middle, and all that is pressed is large and lies at the edges. */
export function roomFor({ width, height, touch = false }: { width: number; height: number; touch?: boolean }): string {
  const tight = width <= (width > height * 1.3 ? 34 : 44)
  return [width <= 80 && 'snug', width <= 76 && 'brief', width <= 66 && 'narrow', (tight || width <= 50) && 'slim', tight && 'tight', height <= 30 && 'low', touch && height <= 30 && width > height && 'palm'].filter(Boolean).join(' ')
}

let unit = 16
let room = ''
const heard = new Set<() => void>()
/** No mouse, and nobody holds a controller or types right now. */
export const byFinger = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && scenery().hand === 'mouse'
/** One unit in the pixels that styles are written in. */
export const unitSize = (): number => unit
export function measureRoom(): void {
  // The real window: at 150 percent the letters are to be half as large again, not the same.
  unit = unitFor(innerWidth, innerHeight)
  const { style, dataset } = document.documentElement
  style.setProperty('--unit', `${unit.toFixed(2)}px`)
  const now = roomFor({ width: uiWidth() / unit, height: uiHeight() / unit, touch: byFinger() })
  dataset['room'] = now
  if (now === room) return
  room = now
  for (const run of heard) run()
}
const hear = (run: () => void): (() => void) => { heard.add(run); return () => heard.delete(run) }
/** Whether there is a word for the room, and drawn anew when that changes: `useRoom('palm')`. */
export const useRoom = (word: string): boolean => useSyncExternalStore(hear, () => room.split(' ').includes(word), () => false)
/** Measures now and whenever the window, the scale or what the player holds changes. */
export function watchRoom(): () => void {
  measureRoom()
  addEventListener('resize', measureRoom)
  const off = onScenery(measureRoom)
  return () => { removeEventListener('resize', measureRoom); off() }
}
