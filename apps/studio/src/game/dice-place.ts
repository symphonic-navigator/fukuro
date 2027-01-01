// Where dice lie in a wide window: at its right side, so that the middle stays free for whom the roll is about.
// Everything is in pixels of the interface, so the scale the player sets is in it already.

/** How wide a slip is, and about how high. */
export const SLIP = { width: 330, height: 74 }
/** From here on a window is wide: 21:9 and its kin, not 16:9. */
const WIDE = 2
/** The card about whom one aims at ends here at the lower edge, and with everything in it it is this high. In units. */
const CARD = { bottom: 13, height: 22 }

export interface Table {
  /** The window, and how much of its right side a panel takes. */
  width: number; height: number; taken: number
  /** Where the picture begins at the top. */
  top: number
  /** One unit of the interface, and how large a d20 is. */
  unit: number; size: number
  /** The small map in the corner, if it is there. */
  map: { left: number; bottom: number } | null
  /** In a fight the lower corner belongs to the card about whom one aims at. */
  fight: boolean
}
/** The middle of the d20. Its slips lie to the right of it. Null: there is no such room for all of them, so they lie beside whom they are about. */
export function asideFor(table: Table, lane: number, lanes = 1): { x: number; y: number } | null {
  const { width, height, taken, top, unit, size, map, fight } = table
  if (width < WIDE * height) return null
  const block = 1.25 * size + SLIP.width + 24
  // With dice for the damage below the d20, and their word.
  const row = 1.9 * size + 30
  const low = height - 220
  const under = map !== null && low - map.bottom >= row
  const right = (map && !under ? map.left : width - taken) - 12
  const middle = (width - taken) / 2
  const from = under ? map.bottom : top
  const rows = Math.max(1, Math.floor((low - from) / row))
  if (right - Math.ceil(lanes / rows) * (block + 12) + 12 < middle) return null
  const column = Math.floor(lane / rows)
  // What is free lies above the card in a fight. The dice lie in the middle of it, and all of them stay above the skills.
  const end = fight ? height - (CARD.bottom + CARD.height) * unit : low
  const spare = Math.max(0, Math.min((end - from - row) / 2, low - from - rows * row))
  const y = from + spare + 0.6 * size + (lane % rows) * row
  return { x: right - SLIP.width - 0.6 * size - column * (block + 12), y }
}
