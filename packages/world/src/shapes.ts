// What a place is made of, as plain data. Places count squares of 5 feet, with fractions. Heights are feet.

/** A rectangle by its middle and its full size, or with `round` a disc whose diameter is the first size. */
export interface Area { at: [number, number]; size: [number, number]; /** Degrees, clockwise on the map. */ turn?: number; round?: boolean }
export type Shape =
  /** Something to stand on: a floor, a bridge. */
  | { kind: 'floor'; area: Area; height: number; thickness?: number }
  /** Stairs and ramps. The height rises along the first direction of the area. */
  | { kind: 'slope'; area: Area; from: number; to: number; thickness?: number }
  /** In the way. One looks over what only blocks movement, and it gives cover. */
  | { kind: 'solid'; area: Area; bottom: number; top: number; blocks: 'movement' | 'sight' }
  /** Takes the floor away that lies at this height. */
  | { kind: 'hole'; area: Area; height: number }
  | { kind: 'rough'; area: Area; height?: number }

/** A floor or a solid that is only there while an object is in one of these states: a door, a hatch, a drawbridge. */
export interface Gate { object: string; shape: Extract<Shape, { kind: 'floor' | 'solid' }>; when: string[]; /** States somebody with hands can end by walking on. */ opens?: string[] }
/** A spot with the height it lies at. */
export type Spot = [x: number, y: number, height: number]
export const LINKS = ['ladder', 'rope', 'climb', 'jump', 'teleport'] as const
/** What no shape gives away. */
export interface Link { kind: (typeof LINKS)[number]; from: Spot; to: Spot; oneWay?: boolean; /** Only while this object is in one of these states: a ladder under a hatch. */ needs?: { object: string; states: string[] } }
/** A landscape, sampled: one value for each cell, row by row. `blocks`: 0 nothing, 1 movement, 2 sight. */
export interface Terrain { height: ArrayLike<number>; blocks: ArrayLike<number>; rough: ArrayLike<number> }
export interface GroundPlan { size: [number, number]; shapes: Shape[]; terrain?: Terrain; gates?: Gate[]; links?: Link[] }

/** Cells along one side of a square. */
export const CELLS = 4

export interface Cover { x0: number; x1: number; y0: number; y1: number; /** How far along the first direction, 0 to 1, or null when outside. */ at(x: number, y: number): number | null }
export function coverOf({ at: [cx, cy], size: [w, h], turn = 0, round = false }: Area): Cover {
  const angle = (turn * Math.PI) / 180
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const [fx, fy] = round ? [w / 2, w / 2] : [(Math.abs(cos) * w + Math.abs(sin) * h) / 2, (Math.abs(sin) * w + Math.abs(cos) * h) / 2]
  return {
    x0: cx - fx, x1: cx + fx, y0: cy - fy, y1: cy + fy,
    at(x, y) {
      const [dx, dy] = [x - cx, y - cy]
      if (round) return dx * dx + dy * dy < (w * w) / 4 ? 0.5 : null
      const [along, across] = [dx * cos + dy * sin, -dx * sin + dy * cos]
      return Math.abs(along) < w / 2 && Math.abs(across) < h / 2 ? along / w + 0.5 : null
    },
  }
}
