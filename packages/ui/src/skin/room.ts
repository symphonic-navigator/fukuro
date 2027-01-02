// The measure of the interface of a game. One unit is the size of a letter in a text. It follows the window, so that everything on the screen
// keeps its share of it, on a phone as on a television. In the styles: calc(3 * var(--u)). The scale the player sets comes on top (scale.ts).
import { uiHeight, uiWidth } from '../scale.ts'

/** Letters never get smaller than this, nor larger, before the player has their say. */
const [LEAST, MOST] = [15, 30]
export const unitFor = (width: number, height: number): number => Math.max(LEAST, Math.min(MOST, width * 0.0118, height * 0.021))
/** What there is no room for: "snug" for party, skills and orders beside each other, "brief" for the names of all pages beside the three screens, "narrow" for three columns, "slim" for a table beside what it is about, "tight" for two columns, "low" for much height. What is wider than high keeps two columns longer: there is no height to put one below the other. */
export function roomFor({ width, height }: { width: number; height: number }): string {
  const tight = width <= (width > height * 1.3 ? 34 : 44)
  return [width <= 80 && 'snug', width <= 76 && 'brief', width <= 66 && 'narrow', (tight || width <= 50) && 'slim', tight && 'tight', height <= 30 && 'low'].filter(Boolean).join(' ')
}

let unit = 16
/** One unit in the pixels that styles are written in. */
export const unitSize = (): number => unit
export function measureRoom(): void {
  // The real window: at 150 percent the letters are to be half as large again, not the same.
  unit = unitFor(innerWidth, innerHeight)
  const { style, dataset } = document.documentElement
  style.setProperty('--unit', `${unit.toFixed(2)}px`)
  dataset['room'] = roomFor({ width: uiWidth() / unit, height: uiHeight() / unit })
}
/** Measures now and whenever the window or the scale changes. */
export function watchRoom(): () => void {
  measureRoom()
  addEventListener('resize', measureRoom)
  return () => removeEventListener('resize', measureRoom)
}
