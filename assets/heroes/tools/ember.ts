const rise = (from: number, to: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t) }
/** How much a point of a picture glows, from 0 to 1, by its color from 0 to 255. Embers are bright, and orange far beyond what rust, leather and skin are. */
export function emberAt(red: number, green: number, blue: number): number {
  if (red <= green || green < blue) return 0
  const strong = (red - blue) / Math.max(1, red)
  return rise(150, 215, red) * rise(0.6, 0.8, strong)
}
