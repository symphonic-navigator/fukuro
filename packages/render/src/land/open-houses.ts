// Houses that open for whoever is in them: no roof, no floors above, and no walls toward the camera.

/** A wall by where it is when `turn` is 0: front looks toward the greater y, right toward the greater x. */
export type HouseSide = 'front' | 'back' | 'left' | 'right'
export interface OpenableHouse {
  /** Its middle, and how wide and deep it is inside its walls. In squares. */
  at: readonly [number, number]
  size: readonly [number, number]
  /** Radians. */
  turn: number
  /** How high its floors lie, the lowest first, counted like `up` of the people. A house with one floor needs none. */
  floors?: readonly number[]
}
export interface OpenedHouse {
  /** The floor that is looked at, from 0. Whatever is above it is not to be seen, and that is the roof at least. */
  storey: number
  /** Walls that are down. The others stand, up to their top. */
  low: ReadonlySet<HouseSide>
}
/** One of the `people` that a landscape hears about. */
export interface HousePerson { x: number; y: number; up?: number; leads?: boolean; ours?: boolean }

/** This far from the walls whoever came out is no longer at the house. In squares. */
const LEFT = 1.6
/** So far the camera has to turn before a wall that is down comes up again. */
const TURNED = 0.3
/** From when on a wall looks toward the camera: the sine of the angle. */
const FACES = 0.25
/** Feet this far below a floor already belong to it, such as on the last step of a stair. */
const STEP = 0.4

const into = ({ at, turn }: OpenableHouse, x: number, y: number): [number, number] => {
  const [dx, dy, c, s] = [x - at[0], y - at[1], Math.cos(turn), Math.sin(turn)]
  return [dx * c + dy * s, dy * c - dx * s]
}
/** How far a place is outside the walls. Negative inside. */
export function outsideHouse(house: OpenableHouse, x: number, y: number): number {
  const [lx, ly] = into(house, x, y)
  const [dx, dy] = [Math.abs(lx) - house.size[0] / 2, Math.abs(ly) - house.size[1] / 2]
  return dx > 0 && dy > 0 ? Math.hypot(dx, dy) : Math.max(dx, dy)
}
const sidesOf = (x: number, y: number, [wide, deep]: readonly [number, number]): HouseSide[] =>
  ([['front', y > deep], ['back', y < -deep], ['left', x < -wide], ['right', x > wide]] as const).filter(([, is]) => is).map(([side]) => side)

/**
 * Which houses are open, asked anew for each picture. A house is open as long as one of the party is in it, or whoever `leads`, and a
 * little longer, so that it does not close on the doorstep. How near the camera is, how flat it looks and where its middle is change nothing:
 * only turning it chooses other walls. `yaw`: where the camera stands around them, 0 toward the greater y. `hides`: the house stands
 * between somebody outside and the camera, and makes way for that one too.
 */
export function openHouses<H extends OpenableHouse>(houses: readonly H[]): (people: readonly HousePerson[], yaw: number, hides?: (house: H, leader: HousePerson) => boolean) => ReadonlyMap<H, OpenedHouse> {
  const kept = new Map<H, { low: Set<HouseSide>; storey: number; from: number; visited: boolean }>()
  return (people, yaw, hides) => {
    const leader = people.find((it) => it.leads)
    const counting = people.filter((it) => it.leads || it.ours)
    for (const house of houses) {
      const before = kept.get(house)
      const inside = counting.filter((it) => outsideHouse(house, it.x, it.y) < 0)
      const lingers = before?.visited === true && counting.some((it) => outsideHouse(house, it.x, it.y) < LEFT)
      const behind = inside.length === 0 && leader !== undefined && hides?.(house, leader) === true
      if (inside.length === 0 && !lingers && !behind) { kept.delete(house); continue }
      const [s, c] = [Math.sin(yaw), Math.cos(yaw)]
      const facing = sidesOf(...into({ ...house, at: [0, 0] }, s, c), [FACES, FACES])
      // Whoever is behind the house is seen through two walls.
      if (behind) facing.push(...sidesOf(...into(house, leader.x, leader.y), [house.size[0] / 2, house.size[1] / 2]))
      const turned = before && Math.abs(Math.atan2(Math.sin(yaw - before.from), Math.cos(yaw - before.from))) > TURNED
      const one = inside.find((it) => it.leads) ?? inside[0]
      const storey = one ? Math.max(0, (house.floors ?? []).findLastIndex((height) => (one.up ?? 0) >= height - STEP)) : before?.storey ?? 0
      kept.set(house, { storey, visited: inside.length > 0 || lingers, ...(before && !turned ? { low: new Set([...before.low, ...facing]), from: before.from } : { low: new Set(facing), from: yaw }) })
    }
    return kept
  }
}
