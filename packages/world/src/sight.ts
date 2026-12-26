// Who sees what: a line through the cells and the floors.
import type { Ground, Location } from './grid.ts'
import { CELLS } from './shapes.ts'
import type { Now } from './ways.ts'

export type View = 'clear' | 'cover' | 'blocked'
/** Eyes and waist of somebody of ordinary size, in feet above the ground. */
export const EYES = 5
const WAIST = 2

/** What a line meets, from one height to another. `low`: something one can look over. */
function trace(ground: Ground, a: Location & { z: number }, b: Location & { z: number }, now: Pick<Now, 'objects'>): 'nothing' | 'low' | 'wall' {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * CELLS * 3))
  let met: 'nothing' | 'low' = 'nothing'
  let before = a.z
  for (let i = 0; i <= steps; i++) {
    const share = i / steps
    const [cx, cy] = [Math.floor((a.x + (b.x - a.x) * share) * CELLS), Math.floor((a.y + (b.y - a.y) * share) * CELLS)]
    const z = a.z + (b.z - a.z) * share
    if (cx < 0 || cy < 0 || cx >= ground.width || cy >= ground.height) { before = z; continue }
    const cell = cy * ground.width + cx
    for (const block of ground.blocksOf(cell)) {
      if (z <= block.bottom || z >= block.top || (block.gate > 0 && !ground.gateIs(block.gate, now.objects))) continue
      if (block.sight) return 'wall'
      met = 'low'
    }
    for (let s = ground.first[cell]!; s < ground.first[cell + 1]!; s++) {
      const top = ground.heights[s]!
      if (((z < top && z > top - ground.thick[s]!) || (before - top) * (z - top) < 0) && ground.there(s, now.objects)) return 'wall'
    }
    before = z
  }
  return met
}
/** From somebody's eyes to somebody else. Cover: something low is in between, or only the head can be seen. */
export function sees(ground: Ground, from: Location, to: Location, now: Pick<Now, 'objects'>, eyes = EYES): View {
  const start = { ...from, z: ground.heightAt(from) + eyes }
  const base = ground.heightAt(to)
  const head = trace(ground, start, { ...to, z: base + EYES }, now)
  const body = trace(ground, start, { ...to, z: base + WAIST }, now)
  if (head === 'wall' && body === 'wall') return 'blocked'
  return head === 'nothing' && body === 'nothing' ? 'clear' : 'cover'
}
