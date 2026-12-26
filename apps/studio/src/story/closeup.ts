// The camera of a conversation: low, close, and from the side, so that both faces are in the picture. Afterwards it goes back.
import type { Limits, Stage } from '@fukuro/render'
import type { Tale } from './tale.ts'

const CLOSE: Limits = { near: 3.5, far: 14, pitch: [(10 * Math.PI) / 180, (70 * Math.PI) / 180] }
const PITCH = (24 * Math.PI) / 180

export class Closeup {
  #on: { key: string; back: { yaw: number; pitch: number; distance: number } } | null = null
  follow(tale: Tale | null, stage: Stage, limit: () => void): void {
    const { camera } = stage
    const talk = tale && !tale.fighting ? tale.talk : null
    if (!talk || !tale) {
      if (!this.#on) return
      const { back } = this.#on
      this.#on = null
      limit()
      Object.assign(camera, back)
      camera.zoom(1)
      camera.rotate(0, 0)
      return
    }
    const [mine, other] = [talk.speaker, talk.view.voice].map((c) => (c ? tale.creatureOf(c) : null))
    const a = mine ? tale.middleOf(mine) : null
    const b = other && other !== mine ? tale.middleOf(other) : tale.thing
    const key = `${mine} ${b ? other ?? 'thing' : ''}`
    if (!a || this.#on?.key === key) return
    const back = this.#on?.back ?? { yaw: camera.yaw, pitch: camera.pitch, distance: camera.distance }
    if (!this.#on || b) {
      camera.setLimits(CLOSE)
      const at = b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a
      camera.look(at.x, at.y)
      // On a phone held upright both fit in only from farther away.
      const distance = (b ? 6 + Math.hypot(a.x - b.x, a.y - b.y) : 7.5) * (camera.size.x < camera.size.y ? 1.7 : 1)
      camera.yaw = angleFor(b ? [Math.atan2(-(b.y - a.y), b.x - a.x), Math.atan2(b.y - a.y, a.x - b.x)] : [camera.yaw], camera.yaw, at, distance * Math.cos(PITCH), new Set(tale.map.walls))
      camera.pitch = PITCH
      camera.zoom(distance / camera.distance)
    }
    this.#on = { key, back }
  }
}
/**
 * Where to look from: as close as possible to one of the best angles, but never through a wall, and without turning more than needed.
 * `reach`: how far the camera is from what it looks at, along the ground.
 */
export function angleFor(best: number[], yaw: number, at: { x: number; y: number }, reach: number, walls: ReadonlySet<string>): number {
  const turn = (to: number) => { const d = (to - yaw) % (2 * Math.PI); return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d }
  const hidden = (angle: number) => {
    let count = 0
    for (let far = 0.5; far <= reach; far += 0.25) if (walls.has(`${Math.floor(at.x + Math.sin(angle) * far)},${Math.floor(at.y + Math.cos(angle) * far)}`)) count++
    return count
  }
  const tries = best.flatMap((angle) => [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6].map((n) => ({ angle: angle + (n * Math.PI) / 12, cost: Math.abs(n) + Math.abs(turn(angle)) * 0.3 })))
  const { angle } = tries.map((t) => ({ ...t, cost: t.cost + hidden(t.angle) * 20 })).reduce((a, b) => (b.cost < a.cost ? b : a))
  return yaw + turn(angle)
}
