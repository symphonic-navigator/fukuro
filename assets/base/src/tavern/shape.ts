// The tavern as numbers: where walls, furniture and lights are. No graphics in here. Everything counts in squares.

export const SIZE: [number, number] = [20, 15]
/** Height of the walls, and of what is left of them when they are in the way of the camera. */
export const WALL = 2.5
export const CUT = 0.34

export interface Box { x: [number, number]; y: [number, number]; z: [number, number] }
const box = (x0: number, x1: number, z0: number, z1: number, top: number, bottom = 0): Box => ({ x: [x0, x1], y: [bottom, top], z: [z0, z1] })

export const BAR = { x: [5, 11], z: [3.08, 3.92], top: 0.78 } as const
export const HEARTH = { x: [16, 18.8], z: [1, 2.05], bed: 0.24, fire: [17.4, 1.55] } as const
export const ROUND_TABLES: readonly (readonly [x: number, z: number])[] = [[14.5, 6.5], [5.5, 8.5], [9.5, 9.5]]
export const TABLE = { radius: 0.62, top: 0.55 } as const
export const LONG_TABLE = { x: [2.1, 5.9], z: [11.1, 11.9], top: 0.55 } as const
export const POSTS: readonly (readonly [x: number, z: number])[] = [[12, 5], [7, 11]]
export const STAIRS = { x: [17.5, 19], z: [12, 14], steps: 8, rise: 0.24 } as const
/** Standing barrels: middle, radius, height. */
export const BARRELS: readonly (readonly [x: number, z: number, radius: number, height: number])[] = [[11.5, 1.5, 0.42, 0.78], [18.45, 7.5, 0.42, 0.78], [18.5, 6.6, 0.36, 0.66], [1.5, 5.4, 0.42, 0.78], [1.55, 6.35, 0.38, 0.7]]
/** Barrels lying on a rack, behind the bar. */
export const KEGS = { x: [1.6, 4.4], z: [1.05, 1.95], radius: 0.44 } as const
export const WINDOWS: readonly { x: [number, number]; y: [number, number] }[] = [{ x: [2.3, 3.7], y: [1.18, 2.02] }, { x: [12.9, 14.5], y: [1, 2.02] }]
export const CELLAR_DOOR = { z: [9.25, 10.75], top: 1.72 } as const
export const FRONT_DOOR = { x: [9.2, 10.8], top: 1.78 } as const
export const RUG = { x: [11.1, 14.9], z: [8.9, 12.1] } as const
export const STRAW = [15, 2.1] as const

/** What gives light all the time. `glow` says which of the two warm colors it has. */
export interface Light { at: [x: number, y: number, z: number]; power: number; size: number; glow: 'fire' | 'candle' }
const candle = (x: number, y: number, z: number, power = 1): Light => ({ at: [x, y, z], power, size: 0.08, glow: 'candle' })
/** Lanterns hang free, candles stand on something. */
export const LIGHTS: readonly Light[] = [
  { at: [HEARTH.fire[0], 0.85, HEARTH.fire[1] + 0.35], power: 9, size: 0.4, glow: 'fire' },
  // Lanterns: at the posts, over the bar, beside the doors.
  ...([[12, 5.34, 4], [7, 11.34, 4], [18.72, 11.25, 2.6], [1.28, 9, 2.8], [13, 13.72, 3.4]] as const).map(([x, z, power]) => ({ ...candle(x, x === 12 || x === 7 ? 1.62 : 1.5, z, power), size: 0.12 })),
  candle(6.1, 1.06, 3.4, 1.2), candle(9.9, 1.06, 3.62, 1.3), candle(14.62, 0.8, 6.32, 1.4), candle(5.4, 0.8, 8.62, 1.4), candle(9.38, 0.8, 9.6, 1.4), candle(3, 0.8, 11.5, 1.2), candle(4.9, 0.8, 11.42, 1.2),
]
/** The moon looks in from the north and a little from the west: this way its light goes. */
export const MOON: [number, number, number] = [0.26, -0.62, 0.74]

/** Everything that is in the way of light. */
export const SHADE: readonly Box[] = [
  box(BAR.x[0], BAR.x[1], BAR.z[0], BAR.z[1], BAR.top),
  box(HEARTH.x[0], HEARTH.x[1], HEARTH.z[0], HEARTH.z[1], HEARTH.bed), box(HEARTH.x[0], HEARTH.x[0] + 0.32, 1, 1.85, 1.25), box(HEARTH.x[1] - 0.32, HEARTH.x[1], 1, 1.85, 1.25), box(16, 18.8, 1, 1.8, WALL, 1.25),
  ...ROUND_TABLES.map(([x, z]) => box(x - 0.52, x + 0.52, z - 0.52, z + 0.52, TABLE.top, TABLE.top - 0.06)),
  box(LONG_TABLE.x[0], LONG_TABLE.x[1], LONG_TABLE.z[0], LONG_TABLE.z[1], LONG_TABLE.top, LONG_TABLE.top - 0.07),
  box(2.2, 5.8, 10.45, 10.75, 0.32, 0.26), box(2.2, 5.8, 12.25, 12.55, 0.32, 0.26),
  ...POSTS.map(([x, z]) => box(x - 0.12, x + 0.12, z - 0.12, z + 0.12, WALL)),
  ...BARRELS.map(([x, z, r, h]) => box(x - r * 0.85, x + r * 0.85, z - r * 0.85, z + r * 0.85, h)),
  box(KEGS.x[0], KEGS.x[1], KEGS.z[0], KEGS.z[1], 1.1, 0.2),
  box(STAIRS.x[0], STAIRS.x[1], 12.4, 13, 0.6), box(STAIRS.x[0], STAIRS.x[1], 13, 13.5, 1.2), box(STAIRS.x[0], STAIRS.x[1], 13.5, 14, 1.8),
  box(5.2, 10.8, 1, 1.32, 1.1, 0), box(5.2, 10.8, 1, 1.3, 1.5, 1.44), box(5.2, 10.8, 1, 1.3, 1.9, 1.84),
]
const inside = (x: number, y: number, [x0, x1]: readonly [number, number], [y0, y1]: readonly [number, number]) => x > x0 && x < x1 && y > y0 && y < y1
/** What is in the way of feet. */
export function blocks(x: number, y: number): 'none' | 'movement' | 'sight' {
  if (x < 1 || y < 1 || x > SIZE[0] - 1 || y > SIZE[1] - 1) return 'sight'
  const solid = [BAR, HEARTH, LONG_TABLE, STAIRS, KEGS].some((it) => inside(x, y, it.x, it.z)) || [...ROUND_TABLES.map(([tx, tz]) => [tx, tz, TABLE.radius] as const), ...BARRELS].some(([bx, bz, r]) => (bx - x) ** 2 + (bz - y) ** 2 < r * r)
  return solid ? 'movement' : 'none'
}
