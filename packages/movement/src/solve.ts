// From numbers to a body: we say where the hand is and where the elbow points, and the triangle gives both angles. That is why one movement fits every body with these bones.
import { around, back, between, cross, dot, placed, plus, STILL, times, turned, unit, type Bones, type Turn, type Turns, type Vec } from '@fukuro/body'
import type { Pose } from './movement.ts'

export type Joints = Readonly<Record<string, Vec>>
/** How a body stands: the turn of each bone against its parent, and where the hips are, as seen from the ground. */
export interface Stance { turns: Turns; hips: Vec }
/** The body the numbers are written for: the plain woman of 1.70 m. */
export const MEASURE = { arm: 0.478, leg: 0.763, chest: [0, 1.304, -0.01] as Vec }

const RAD = Math.PI / 180
const X: Vec = [1, 0, 0]
const Y: Vec = [0, 1, 0]
const Z: Vec = [0, 0, 1]
/** Degrees: first to the side, then forward, then the tilt. */
export const euler = (x: number, y: number, z: number): Turn => times(times(around(Y, y * RAD), around(X, x * RAD)), around(Z, z * RAD))
const far = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const clamp = (n: number, least: number, most: number) => Math.min(most, Math.max(least, n))
const scaled = ([x, y, z]: Vec, by: number): Vec => [x * by, y * by, z * by]
/** Without the share that goes along a direction of length 1. */
const beside = (a: Vec, along: Vec): Vec => plus(a, along, -dot(a, along))
/** The turn that takes a direction and a side of it to another direction and side. All have length 1, and the sides stand upright on them. */
function facing(from: Vec, side: Vec, to: Vec, wanted: Vec): Turn {
  const swing = between(from, to)
  const now = turned(swing, side)
  return times(around(to, Math.atan2(dot(cross(now, wanted), to), dot(now, wanted))), swing)
}

/** How large a body is, compared with the one the numbers are written for. */
export const reachOf = (joints: Joints) => ({
  arm: (far(joints['LeftArm']!, joints['LeftForeArm']!) + far(joints['LeftForeArm']!, joints['LeftHand']!)) / MEASURE.arm,
  leg: (far(joints['LeftUpLeg']!, joints['LeftLeg']!) + far(joints['LeftLeg']!, joints['LeftFoot']!)) / MEASURE.leg,
})
/** Builds up a pose bone by bone, parents first. */
class Mannequin {
  readonly turns: Turns = new Map()
  /** Turns and places as seen from the ground, without the way of the whole body. */
  readonly seen = new Map<string, Turn>()
  readonly at = new Map<string, Vec>()
  readonly joints: Joints
  readonly #above: ReadonlyMap<string, string | null>
  constructor({ names, parents }: Bones, joints: Joints) {
    this.joints = joints
    this.#above = new Map(names.map((name, i) => [name, parents[i]!]))
  }
  #parent = (name: string) => this.#above.get(name) ?? null
  place(name: string, turn: Turn, at?: Vec): void {
    const above = this.#parent(name)
    this.turns.set(name, turn)
    this.seen.set(name, above === null ? turn : times(this.seen.get(above)!, turn))
    this.at.set(name, at ?? this.where(name))
  }
  /** Where a bone begins, as its parent stands now. */
  where(name: string): Vec {
    const above = this.#parent(name)
    return above === null ? this.joints[name]! : plus(this.at.get(above)!, turned(this.seen.get(above)!, plus(this.joints[name]!, this.joints[above]!, -1)))
  }
  /** Turns a bone so that it stands like this, seen from the ground. */
  face(name: string, seen: Turn): void {
    const above = this.#parent(name)
    this.place(name, above === null ? seen : times(back(this.seen.get(above)!), seen))
  }
  /** Upper and lower half of an arm or a leg. `pole`: where the elbow or the knee points, `usual`: where it points while the body stands as in the file. */
  limb(upper: string, lower: string, end: string, target: Vec, pole: Vec, usual: Vec): void {
    const from = this.where(upper)
    const [first, second] = [plus(this.joints[lower]!, this.joints[upper]!, -1), plus(this.joints[end]!, this.joints[lower]!, -1)]
    const [a, b] = [Math.hypot(...first), Math.hypot(...second)]
    const way = plus(target, from, -1)
    // Never all the way straight: a stretched joint snaps.
    const long = clamp(Math.hypot(...way), Math.abs(a - b) + 0.03, a + b - 0.004)
    const to = unit(way)
    const bend = unit(beside(pole, to))
    const c = clamp((a * a + long * long - b * b) / (2 * a * long), -1, 1)
    const joint = plus(scaled(to, a * c), bend, a * Math.sqrt(1 - c * c))
    const side = unit(cross(to, bend))
    const [one, two] = [unit(joint), unit(plus(scaled(to, long), joint, -1))]
    const rest = cross(first, usual)
    const turn = (bone: Vec, wanted: Vec) => facing(unit(bone), unit(beside(rest, unit(bone))), wanted, unit(beside(side, wanted)))
    this.face(upper, turn(first, one))
    this.face(lower, turn(second, two))
  }
}
const SIDES = [['Left', 1, 'left'], ['Right', -1, 'right']] as const
const BACK = ['Spine02', 'Spine01', 'Spine'] as const
const NECK = ['neck', 'Head'] as const

/** The way of the whole body: over the ground, up, and around itself. */
function onItsWay(it: Mannequin, p: Pose, leg: number): Stance {
  const turn = euler(0, p['way.turn']!, 0)
  it.turns.set('Hips', times(turn, it.turns.get('Hips')!))
  return { turns: it.turns, hips: plus(turned(turn, it.at.get('Hips')!), scaled([p['way.sideways']!, p['way.height']!, p['way.forward']!], leg / 100)) }
}
/** Where a hand belongs that the chest carries along. */
function handAt(it: Mannequin, [x, y, z]: Vec, arm: number): Vec {
  return plus(it.at.get('Spine')!, turned(it.seen.get('Spine')!, scaled(plus([x / 100, y / 100, z / 100], MEASURE.chest, -1), arm)))
}
/** A written movement: every number says where something is. */
export function stand(bones: Bones, joints: Joints, p: Pose): Stance {
  const it = new Mannequin(bones, joints)
  const { arm, leg } = reachOf(joints)
  it.place('Hips', euler(p['hips.lean']!, p['hips.turn']!, p['hips.tilt']!), plus(joints['Hips']!, [p['hips.sideways']!, p['hips.height']!, p['hips.forward']!], leg / 100))
  for (const name of BACK) it.place(name, euler(p['chest.lean']! / 3, p['chest.turn']! / 3, p['chest.tilt']! / 3))
  for (const name of NECK) it.place(name, euler(p['head.nod']! / 2, p['head.turn']! / 2, p['head.tilt']! / 2))
  for (const [side, sign, word] of SIDES) {
    const [hand, foot] = [(name: string) => p[`${word}-hand.${name}`]!, (name: string) => p[`${word}-foot.${name}`]!]
    // The shoulder goes a little of the way, forward and up.
    it.place(`${side}Shoulder`, euler(0, (-sign * clamp(hand('forward') / 200, -0.15, 0.2)) / RAD, (sign * clamp((hand('height') / 100 - 1.28) * 0.75, -0.05, 0.38)) / RAD))
    const elbow = turned(it.seen.get('Spine')!, [hand('elbow-outward') * sign, hand('elbow-up'), hand('elbow-forward')])
    it.limb(`${side}Arm`, `${side}ForeArm`, `${side}Hand`, handAt(it, [hand('outward') * sign, hand('height'), hand('forward')], arm), elbow, [0, 0, -1])
    it.place(`${side}Hand`, euler(hand('bend'), hand('turn') * sign, hand('tilt') * sign))
    it.limb(`${side}UpLeg`, `${side}Leg`, `${side}Foot`, plus(joints[`${side}Foot`]!, [foot('outward') * sign, foot('height'), foot('forward')], leg / 100), [foot('knee-outward') * sign, 0, 1], Z)
    it.face(`${side}Foot`, euler(foot('heel-lift'), foot('toes-outward') * sign, 0))
    it.place(`${side}ToeBase`, euler(foot('toe-bend'), 0, 0))
  }
  return onItsWay(it, p, leg)
}
/** A recorded movement with corrections on top. Numbers of 0 leave it as it is. Feet stay where they were when the hips move. */
export function correct(bones: Bones, joints: Joints, recorded: Stance, p: Pose): Stance {
  const it = new Mannequin(bones, joints)
  const { arm, leg } = reachOf(joints)
  const before = placed(bones, joints, recorded.turns, recorded.hips)
  const more = (name: string): Turn | null => name === 'Hips' ? euler(p['hips.lean']!, p['hips.turn']!, p['hips.tilt']!) : (BACK as readonly string[]).includes(name) ? euler(p['chest.lean']! / 3, p['chest.turn']! / 3, p['chest.tilt']! / 3)
    : (NECK as readonly string[]).includes(name) ? euler(p['head.nod']! / 2, p['head.turn']! / 2, p['head.tilt']! / 2) : null
  for (const name of bones.names) {
    const [own, add] = [recorded.turns.get(name) ?? STILL, more(name)]
    it.place(name, add ? times(add, own) : own, name === 'Hips' ? plus(recorded.hips, [p['hips.sideways']!, p['hips.height']!, p['hips.forward']!], leg / 100) : undefined)
  }
  /** Brings the end of a limb somewhere else. The joint in the middle goes on pointing where it did, and `also`. */
  const reach = (upper: string, lower: string, end: string, target: Vec, also: Vec, usual: Vec) => {
    const middle = scaled(plus(it.at.get(upper)!, it.at.get(end)!), 0.5)
    const out = plus(it.at.get(lower)!, middle, -1)
    it.limb(upper, lower, end, target, plus(Math.hypot(...out) < 0.01 ? usual : unit(out), also), usual)
  }
  for (const [side, sign, word] of SIDES) {
    const [hand, foot] = [(name: string) => p[`${word}-hand.${name}`]!, (name: string) => p[`${word}-foot.${name}`]!]
    const chest = it.seen.get('Spine')!
    const off = turned(chest, scaled([hand('outward') * sign, hand('height'), hand('forward')], arm / 100))
    const elbow = turned(chest, [hand('elbow-outward') * sign, hand('elbow-up'), hand('elbow-forward')])
    const [wrist, sole] = [`${side}Hand`, `${side}Foot`]
    if (Math.hypot(...off) + Math.hypot(...elbow) > 1e-4) {
      const was = it.seen.get(wrist)!
      reach(`${side}Arm`, `${side}ForeArm`, wrist, plus(it.at.get(wrist)!, off), elbow, [0, 0, -1])
      it.face(wrist, was)
    }
    it.place(wrist, times(it.turns.get(wrist)!, euler(hand('bend'), hand('turn') * sign, hand('tilt') * sign)))
    const target = plus(before.get(sole)!.at, [foot('outward') * sign, foot('height'), foot('forward')], leg / 100)
    if (far(target, it.at.get(sole)!) > 1e-4 || foot('knee-outward') !== 0) reach(`${side}UpLeg`, `${side}Leg`, sole, target, [foot('knee-outward') * sign, 0, 0], Z)
    it.face(sole, times(before.get(sole)!.turn, euler(foot('heel-lift'), foot('toes-outward') * sign, 0)))
    const toes = `${side}ToeBase`
    it.place(toes, times(recorded.turns.get(toes) ?? STILL, euler(foot('toe-bend'), 0, 0)))
  }
  return onItsWay(it, p, leg)
}
/** Where a hand really is, in the numbers of a movement. It can be told to be further away than the arm is long. */
export function handOf(bones: Bones, joints: Joints, { turns, hips }: Stance, side: 'left' | 'right'): Vec {
  const all = placed(bones, joints, turns, hips)
  const [chest, hand] = [all.get('Spine')!, all.get(side === 'left' ? 'LeftHand' : 'RightHand')!]
  const [x, y, z] = scaled(plus(scaled(turned(back(chest.turn), plus(hand.at, chest.at, -1)), 1 / reachOf(joints).arm), MEASURE.chest), 100)
  return [side === 'left' ? x : -x, y, z]
}
