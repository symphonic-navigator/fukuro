// The picture of a wheel is drawn with eight places. With any other number it is put together from pieces of itself, so that its lines and knots lie between the places.

/** Where the first line of the picture lies, in degrees clockwise from the top. The others follow every 45 degrees. */
export const LINE = 22.5
/** So much of the picture around a line goes with it, and so much without any fits between two of them. */
const [WITH_LINE, WITHOUT] = [36, 30]
/** A piece of the picture, cut out around its `middle`, and turned. All in degrees. */
export interface WheelPiece { middle: number; width: number; turn: number }
/** Null for the picture as it is. */
export function wheelPieces(count: number): WheelPiece[] | null {
  if (count === 8) return null
  // A single place has no neighbour and no line.
  const share = 360 / count
  const width = count === 1 ? 0 : Math.min(share, WITH_LINE)
  const fill = share - width
  const parts = Math.ceil(fill / WITHOUT - 1e-9)
  return Array.from({ length: count }, (_, i) => [
    ...(width > 0 ? [{ middle: LINE, width, turn: (i + 0.5) * share - LINE }] : []),
    ...Array.from({ length: parts }, (_, n) => ({ middle: 0, width: fill / parts, turn: i * share - fill / 2 + ((n + 0.5) * fill) / parts })),
  ]).flat()
}
