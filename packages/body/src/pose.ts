// How a body stands: turns of its bones, and what follows from them, such as a coat that rides on the thighs. Every bone is unturned in the file, so one turn means the same on every body.
import type { Vec } from './file.ts'
import { LOOSE, type Body } from './shape.ts'

/** x, y, z, w */
export type Turn = [number, number, number, number]
/** The turn of each bone against its parent. What is not in it is unturned. */
export type Turns = Map<string, Turn>
export interface Bones { names: readonly string[]; parents: readonly (string | null)[] }
/** Where a bone has gone, and how it is turned, as seen from the ground. */
export interface Placed { turn: Turn; at: Vec }

export const STILL: Turn = [0, 0, 0, 1]
export const times = (a: Turn, b: Turn): Turn => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
export const back = ([x, y, z, w]: Turn): Turn => [-x, -y, -z, w]
export function turned([x, y, z, w]: Turn, [a, b, c]: Vec): Vec {
  const [i, j, k] = [2 * (y * c - z * b), 2 * (z * a - x * c), 2 * (x * b - y * a)]
  return [a + w * i + y * k - z * j, b + w * j + z * i - x * k, c + w * k + x * j - y * i]
}
/** Around an axis of length 1. */
export const around = ([x, y, z]: Vec, angle: number): Turn => { const s = Math.sin(angle / 2); return [x * s, y * s, z * s, Math.cos(angle / 2)] }
/** From one direction to another. Both have length 1. */
export function between(a: Vec, b: Vec): Turn {
  const w = 1 + dot(a, b)
  if (w < 1e-6) return Math.abs(a[0]) > 0.6 ? around(unit([-a[1], a[0], 0]), Math.PI) : around(unit([0, -a[2], a[1]]), Math.PI)
  const c = cross(a, b)
  const length = Math.hypot(...c, w)
  return [c[0] / length, c[1] / length, c[2] / length, w / length]
}
/** The way from no turn at all to this one, or a part of it. */
export function part([x, y, z, w]: Turn, share: number): Turn {
  const sign = w < 0 ? -1 : 1
  const half = Math.acos(Math.min(1, w * sign))
  if (half < 1e-5) return STILL
  const s = (Math.sin(half * share) / Math.sin(half)) * sign
  return [x * s, y * s, z * s, Math.cos(half * share)]
}
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const plus = (a: Vec, b: Vec, share = 1): Vec => [a[0] + b[0] * share, a[1] + b[1] * share, a[2] + b[2] * share]
export const unit = (a: Vec): Vec => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const smooth = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t) }

/** The bones of a file and the loose ones that no file has. */
export function bonesOf({ names, parents }: { names: readonly string[]; parents: readonly number[] }): Bones {
  return { names: [...names, ...LOOSE.map((it) => it.name)], parents: [...parents.map((p) => (p < 0 ? null : names[p]!)), ...LOOSE.map((it) => it.parent)] }
}
/** Where all bones are. Parents come before their children. `hips`: where the first one is, if not at its place. */
export function placed({ names, parents }: Bones, joints: Readonly<Record<string, Vec>>, turns: Turns, hips?: Vec): Map<string, Placed> {
  const result = new Map<string, Placed>()
  names.forEach((name, i) => {
    const [own, joint] = [turns.get(name) ?? STILL, joints[name]!]
    const above = parents[i] === null ? undefined : result.get(parents[i]!)
    if (!above) return void result.set(name, { turn: own, at: hips ?? joint })
    result.set(name, { turn: times(above.turn, own), at: plus(above.at, turned(above.turn, plus(joint, joints[parents[i]!]!, -1))) })
  })
  return result
}
/** The points of a surface in this pose. `bones` and `weights` are four for each point. */
export function posed(place: Float32Array, bones: ArrayLike<number>, weights: ArrayLike<number>, { names }: Bones, joints: Readonly<Record<string, Vec>>, stand: ReadonlyMap<string, Placed>): Float32Array {
  const out = new Float32Array(place.length)
  const all = names.map((name) => ({ joint: joints[name]!, ...stand.get(name)! }))
  for (let i = 0; i < place.length / 3; i++) for (let k = 0; k < 4; k++) {
    const weight = weights[i * 4 + k]! / 255
    if (weight === 0) continue
    const { joint, turn, at } = all[bones[i * 4 + k]!]!
    const [x, y, z] = turned(turn, [place[i * 3]! - joint[0], place[i * 3 + 1]! - joint[1], place[i * 3 + 2]! - joint[2]])
    out[i * 3]! += (x + at[0]) * weight
    out[i * 3 + 1]! += (y + at[1]) * weight
    out[i * 3 + 2]! += (z + at[2]) * weight
  }
  return out
}

/** Air between a hanging arm and the hip. */
const ROOM = 0.075
/** How thick a thigh is below a coat. */
const THIGH = 0.122
const HANG = 0.24
/** After a clip: hanging arms stay outside of wide hips, and the petals of a coat ride on the thighs, so that a deep crouch lifts it and no leg cuts through. */
export function settle(turns: Turns, { joints, hips }: Pick<Body, 'joints' | 'hips'>, bones: Bones, { coat = true } = {}): void {
  const stand = placed(bones, joints, turns)
  const pelvis = stand.get('Hips')!
  const seen = (it: Vec): Vec => turned(back(pelvis.turn), plus(it, pelvis.at, -1))
  for (const side of ['Left', 'Right'] as const) {
    const sign = side === 'Left' ? 1 : -1
    const [shoulder, elbow, wrist] = ['Arm', 'ForeArm', 'Hand'].map((it) => seen(stand.get(side + it)!.at)) as [Vec, Vec, Vec]
    // Hand and elbow count if they hang beside the hips and not in front of them.
    const fingers = plus(wrist, plus(wrist, elbow, -1), 0.3)
    let lift = 0
    for (const [at, room] of [[elbow, ROOM - 0.02], [wrist, ROOM], [fingers, ROOM]] as const) {
      const near = (1 - smooth(0.12, 0.26, at[1])) * (1 - smooth(0.12, 0.26, Math.abs(at[2])))
      const missing = Math.max(0, hips + room - at[0] * sign) * near
      const far = Math.hypot(at[0] - shoulder[0], at[1] - shoulder[1])
      if (missing > 0 && far > 0.05) lift = Math.max(lift, Math.asin(Math.min(0.7, missing / far)))
    }
    if (lift === 0) continue
    const above = stand.get(`${side}Shoulder`)!
    // Around the axis that looks forward from the hips, as the shoulder sees it.
    const axis = turned(back(above.turn), turned(pelvis.turn, [0, 0, 1]))
    turns.set(`${side}Arm`, times(around(axis, sign * lift), turns.get(`${side}Arm`) ?? STILL))
  }
  if (!coat) return
  const legs = (['Left', 'Right'] as const).map((side) => {
    const hip = plus(joints[`${side}UpLeg`]!, joints['Hips']!, -1)
    const turn = turns.get(`${side}UpLeg`) ?? STILL
    return { turn, hip, knee: plus(hip, turned(turn, plus(joints[`${side}Leg`]!, joints[`${side}UpLeg`]!, -1))) }
  }) as [Leg, Leg]
  for (const { name, parent, angle } of LOOSE) if (parent === 'Hips') turns.set(name, petal(angle, plus(joints[name]!, joints['Hips']!, -1), legs))
}
/** Lets empty arms hang: `share` of the way from where the clip holds them. Before `settle`, which keeps them out of the hips. */
export function slacken(turns: Turns, joints: Record<string, Vec>, bones: Bones, share: number): void {
  for (const [side, sign] of [['Left', 1], ['Right', -1]] as const) for (const [bone, next, to, much] of [['Arm', 'ForeArm', [0.2 * sign, -1, -0.04], share], ['ForeArm', 'Hand', [0.1 * sign, -1, 0.3], share * 0.8]] as const) {
    const stand = placed(bones, joints, turns)
    const [from, end, above] = [stand.get(side + bone)!, stand.get(side + next)!, stand.get(bones.parents[bones.names.indexOf(side + bone)]!)!]
    const wanted = turned(stand.get('Hips')!.turn, unit([...to]))
    const swing = part(between(unit(plus(end.at, from.at, -1)), wanted), much)
    turns.set(side + bone, times(times(times(back(above.turn), swing), above.turn), turns.get(side + bone) ?? STILL))
  }
}
/** Old people stand a little bent: the back goes forward, the neck too, and the head looks up again. After the clip and before `settle`. `aged` from 0 to 1. */
export function stoop(turns: Turns, aged: number): void {
  const much = smooth(0.35, 1, aged)
  if (much === 0) return
  for (const [bone, degrees] of [['Spine01', 5], ['Spine', 7], ['neck', 9], ['Head', -15]] as const) turns.set(bone, times(turns.get(bone) ?? STILL, around([1, 0, 0], (degrees * much * Math.PI) / 180)))
}
interface Leg { turn: Turn; hip: Vec; knee: Vec }
function petal(angle: number, from: Vec, [left, right]: [Leg, Leg]): Turn {
  const [side, front] = [Math.sin(angle), Math.cos(angle)]
  const [ride, mine] = [Math.min(1, Math.max(0, front * 1.3 + 0.35)), 0.5 + 0.5 * Math.min(1, Math.max(-1, side * 2.2))]
  const turn = times(part(left.turn, ride * mine), part(right.turn, ride * (1 - mine)))
  const rest = unit([side * 0.12, -HANG, front * 0.11])
  const hang = turned(turn, rest)
  let tip = plus(from, hang, HANG)
  const out: Vec = [side, 0, front]
  // Out of the thighs, always toward the outside.
  for (let i = 0; i < 4; i++) for (const share of [1, 0.6]) for (const { hip, knee } of [left, right]) {
    const [at, along] = [plus(plus(from, [0, 0, 0]), plus(tip, from, -1), share), plus(knee, hip, -1)]
    const t = Math.min(1, Math.max(0, dot(plus(at, hip, -1), along) / dot(along, along)))
    const away = plus(plus(at, hip, -1), along, -t)
    const [far, thick] = [Math.hypot(...away), THIGH - 0.02 * t]
    if (far >= thick) continue
    tip = plus(tip, unit(plus(unit(away), out, 1.1)), ((thick - far) / share) * 0.8)
    tip = plus(from, unit(plus(tip, from, -1)), HANG)
  }
  return times(between(hang, unit(plus(tip, from, -1))), turn)
}
