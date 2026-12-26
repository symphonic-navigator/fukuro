// How far a sound has to go. It takes the ways people take, not the walls between them.
import { type Ground, type Location, STEP, WAYS8 } from './grid.ts'
import { Heap } from './heap.ts'
import { CELLS } from './shapes.ts'
import type { Now } from './ways.ts'

/** What a closed door takes away. The rulebook counts it like 50 feet more. */
export const DOOR = 50
const CELL = 5 / CELLS
const EAR = 4

/** From one place, up to a limit: how far it is to anywhere else, in feet. Infinity: nothing is heard there. */
export function hearing(ground: Ground, from: Location, limit: number, now: Pick<Now, 'objects'>): (at: Location) => number {
  const best = new Map<number, number>()
  const start = ground.surfaceAt(from)
  if (start < 0) return () => Infinity
  /** 0: open. -1: a wall. Otherwise the closed door (index + 1). */
  const shut = (cell: number, height: number): number => {
    let door = 0
    for (const b of ground.blocksOf(cell)) {
      if (!b.sight || b.bottom > height + EAR || b.top < height + EAR) continue
      if (b.gate === 0) return -1
      if (ground.gateIs(b.gate, now.objects)) door = b.gate
    }
    return door
  }
  const heap = new Heap<{ id: number; door: number }>()
  best.set(start, 0)
  heap.push(0, { id: start, door: shut(ground.cellOf[start]!, ground.heights[start]!) })
  for (let next = heap.pop(); next; next = heap.pop()) {
    const { id, door } = next.value
    if (next.at > best.get(id)!) continue
    const [cell, height] = [ground.cellOf[id]!, ground.heights[id]!]
    const [x, y] = [cell % ground.width, Math.floor(cell / ground.width)]
    for (const [dx, dy] of WAYS8) {
      const [nx, ny] = [x + dx, y + dy]
      if (nx < 0 || ny < 0 || nx >= ground.width || ny >= ground.height) continue
      const to = ny * ground.width + nx
      let below = false
      // From above: the first floor below is open to this place, the ones under it are not.
      for (let s = ground.first[to + 1]! - 1; s >= ground.first[to]!; s--) {
        if (!ground.there(s, now.objects)) continue
        const rise = ground.heights[s]! - height
        if (rise > STEP ? ground.room[id]! < rise + EAR : below) continue
        if (rise <= STEP) below = true
        const other = shut(to, Math.max(height, ground.heights[s]!))
        if (other < 0) continue
        const cost = next.at + CELL * Math.hypot(dx, dy) + (Math.abs(rise) > STEP ? Math.abs(rise) : 0) + (other > 0 && other !== door ? DOOR : 0)
        if (cost > limit || cost >= (best.get(s) ?? Infinity)) continue
        best.set(s, cost)
        heap.push(cost, { id: s, door: other })
      }
    }
  }
  return (at) => best.get(ground.surfaceAt(at)) ?? Infinity
}
