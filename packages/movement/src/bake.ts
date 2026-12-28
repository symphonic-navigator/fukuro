// From a movement to turns of bones over time, for one body. The renderer plays them like any other clip.
import { placed, type Bones, type Turns, type Vec } from '@fukuro/body'
import { PARTS } from './channels.ts'
import { tailTurns, wingTurns } from './extras.ts'
import { basis, keysOf, markAt, momentOf, poseAt, valueAt, type Library } from './movement.ts'
import { correct, stand, type Joints, type Stance } from './solve.ts'

/** Something that moves: its bones, where they are, and the clips it brings along. */
export interface Mover { bones: Bones; joints: Joints; /** How it stands in a clip, `t` seconds after its beginning. */ recorded?: (clip: string, t: number) => Stance | null }
/** Pictures a second. Between them the bones take the shortest way. */
const RATE = 30

const tells = (all: Library, id: string, extra: 'wings' | 'tail') => PARTS.find((it) => it.extra === extra)!.channels.some(({ key }) => keysOf(all, id, key))
/** How many beats of the wings have gone by. In a loop they are whole, so that its end runs into its beginning. */
function beats(all: Library, id: string, t: number): number {
  const { seconds, loop } = basis(all, id)
  const until = (end: number) => { const n = Math.max(1, Math.ceil(end * RATE)); let sum = 0; for (let i = 0; i < n; i++) sum += valueAt(all, id, 'wings.beats', ((i + 0.5) / n) * end) * (end / n); return sum }
  const whole = until(seconds)
  return until(t) * (loop && whole > 0 ? Math.max(1, Math.round(whole)) / whole : 1)
}
/** Wings and tail, if the movement says something about them. */
export function extrasAt(all: Library, id: string, t: number): Turns {
  const at = (ago: number) => momentOf(basis(all, id), t - ago)
  return new Map([
    ...(tells(all, id, 'tail') ? tailTurns((ago) => ({ swing: valueAt(all, id, 'tail.swing', at(ago)), lift: valueAt(all, id, 'tail.lift', at(ago)), curl: valueAt(all, id, 'tail.curl', at(ago)) })) : []),
    ...(tells(all, id, 'wings') ? wingTurns(beats(all, id, t), valueAt(all, id, 'wings.reach', t)) : []),
  ])
}
/** How a body stands at a moment of a movement. Null if it does not have the recording. */
export function stanceAt(all: Library, id: string, t: number, { bones, joints, recorded }: Mover): Stance | null {
  const { recording } = basis(all, id)
  const pose = poseAt(all, id, t)
  const under = recording === undefined ? null : recorded?.(recording, t) ?? null
  if (recording !== undefined && !under) return null
  const stance = under ? correct(bones, joints, under, pose) : stand(bones, joints, pose)
  for (const [name, turn] of extrasAt(all, id, t)) stance.turns.set(name, turn)
  return stance
}
export interface Baked {
  seconds: number
  times: number[]
  /** Four numbers for each time. */
  turns: Record<string, number[]>
  /** Three for each time. */
  hips: number[]
  /** When its blow lands, if a mark says "hits". */
  hit?: number
  /** How far one gets with it in a second, in meters, if its feet go over the ground. */
  speed: number
}
export function bake(all: Library, id: string, mover: Mover): Baked | null {
  const { seconds } = basis(all, id)
  const n = Math.max(1, Math.ceil(seconds * RATE))
  const at = Array.from({ length: n + 1 }, (_, i) => (seconds * i) / n)
  const stances = at.map((t) => stanceAt(all, id, t, mover))
  if (stances.some((it) => it === null)) return null
  const taken = stances as Stance[]
  const names = [...new Set(taken.flatMap((it) => [...it.turns.keys()]))]
  const hit = markAt(all, id, 'hits')
  return {
    seconds, times: at, hips: taken.flatMap((it) => it.hips), ...(hit === undefined ? {} : { hit }), speed: speedOf(taken, seconds / n, mover),
    turns: Object.fromEntries(names.map((name) => {
      let last = [0, 0, 0, 1]
      // The same turn can be written with both signs. Neighbors shall have the same one.
      return [name, taken.flatMap((it) => { const turn = it.turns.get(name) ?? [0, 0, 0, 1]; last = turn.reduce((sum, value, i) => sum + value * last[i]!, 0) < 0 ? turn.map((value) => -value) : [...turn]; return last })]
    })),
  }
}
/** The lower foot carries the body. As fast as it goes back, the body has to go forward, or the feet slide. */
function speedOf(stances: readonly Stance[], step: number, { bones, joints }: Mover): number {
  const feet = stances.map(({ turns, hips }) => {
    const all = placed(bones, joints, turns, hips)
    return (['LeftToeBase', 'RightToeBase', 'LeftFoot', 'RightFoot'] as const).map((name) => all.get(name)?.at ?? [0, 9, 0] as Vec)
  })
  const speeds = feet.slice(1).flatMap((now, i) => {
    const lowest = [0, 1, 2, 3].map((k) => ({ k, over: now[k]![1] - joints[['LeftToeBase', 'RightToeBase', 'LeftFoot', 'RightFoot'][k]!]![1] })).sort((a, b) => a.over - b.over)[0]!
    return lowest.over < 0.03 ? [(feet[i]![lowest.k]![2] - now[lowest.k]![2]) / step] : []
  }).sort((a, b) => a - b)
  return speeds.length === 0 ? 0 : speeds[Math.floor(speeds.length / 2)]!
}
