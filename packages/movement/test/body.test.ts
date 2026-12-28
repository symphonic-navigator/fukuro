import { placed, type Bones, type Turns, type Vec } from '@fukuro/body'
import { describe, expect, it } from 'vitest'
import { bake, correct, handOf, poseAt, put, readLibrary, stanceAt, stand, TAIL, tailTurns, wingTurns, type Library, type Stance } from '../src/index.ts'

const SIDES = [['Left', 1], ['Right', -1]] as const
/** Somebody of plain measures, or with longer arms and legs. */
function body(arm = 1, leg = 1): { bones: Bones; joints: Record<string, Vec> } {
  const up = 0.85 * (leg - 1)
  const list: [string, string | null, Vec][] = [
    ['Hips', null, [0, 0.95 + up, 0]], ['Spine02', 'Hips', [0, 1.05 + up, 0]], ['Spine01', 'Spine02', [0, 1.17 + up, 0]], ['Spine', 'Spine01', [0, 1.304 + up, -0.01]], ['neck', 'Spine', [0, 1.42 + up, 0]], ['Head', 'neck', [0, 1.49 + up, 0]],
    ...SIDES.flatMap(([side, s]): [string, string, Vec][] => [
      [`${side}Shoulder`, 'Spine', [0.05 * s, 1.36 + up, -0.03]], [`${side}Arm`, `${side}Shoulder`, [0.16 * s, 1.343 + up, -0.04]], [`${side}ForeArm`, `${side}Arm`, [(0.16 + 0.17 * arm) * s, 1.343 + up - 0.17 * arm, -0.04]], [`${side}Hand`, `${side}ForeArm`, [(0.16 + 0.338 * arm) * s, 1.343 + up - 0.338 * arm, -0.04]],
      [`${side}UpLeg`, 'Hips', [0.09 * s, 0.87 + up, 0]], [`${side}Leg`, `${side}UpLeg`, [0.09 * s, 0.107 + 0.4 * leg - 0.02, 0.01]], [`${side}Foot`, `${side}Leg`, [0.09 * s, 0.107, -0.03]], [`${side}ToeBase`, `${side}Foot`, [0.09 * s, 0.03, 0.1]],
    ]),
  ]
  return { bones: { names: list.map(([name]) => name), parents: list.map(([, parent]) => parent) }, joints: Object.fromEntries(list.map(([name, , at]) => [name, at])) }
}
const plain = body()
const where = ({ bones, joints }: typeof plain, { turns, hips }: Stance) => placed(bones, joints, turns, hips)
const text = (keys: string, more = 'loop: true') => ({ it: `name: It\nseconds: 1\n${more}\nkeys: ${keys}\n` })
const library = (keys: string, more?: string): Library => { const { all, problems } = readLibrary(text(keys, more)); expect(problems).toEqual([]); return all }
const near = (a: Vec, b: Vec, digits = 3) => a.forEach((n, i) => expect(n).toBeCloseTo(b[i]!, digits))

describe('a written movement', () => {
  const all = library('{ right-hand: { outward: 25, height: 130, forward: 25, elbow-outward: 1, elbow-up: 0, elbow-forward: 0 }, left-foot: { height: 20, forward: 15 } }')
  it('puts the hand where it says, and the elbow points where it says', () => {
    const at = where(plain, stanceAt(all, 'it', 0, plain)!)
    near(at.get('RightHand')!.at, [-0.25, 1.30 - 0.015, 0.25], 2)
    expect(at.get('RightForeArm')!.at[0]).toBeLessThan(-0.25)
  })
  it('lifts the foot and leaves the other one on the ground', () => {
    const at = where(plain, stanceAt(all, 'it', 0, plain)!)
    near(at.get('LeftFoot')!.at, [0.09, 0.307, 0.12], 2)
    near(at.get('RightFoot')!.at, plain.joints['RightFoot']!)
  })
  it('means the same on a body with longer arms and legs', () => {
    const long = body(1.2, 1.2)
    const at = where(long, stanceAt(all, 'it', 0, long)!)
    const [hand, chest] = [at.get('RightHand')!.at, at.get('Spine')!.at]
    near(at.get('RightFoot')!.at, long.joints['RightFoot']!)
    expect(hand[0]).toBeCloseTo(-0.25 * 1.2, 1)
    expect(hand[2] - chest[2]).toBeCloseTo(0.26 * 1.2, 1)
  })
  it('no bone gets longer, also when the hand is told to go too far', () => {
    const far = library('{ right-hand: { outward: 65, height: 190, forward: 60 }, right-foot: { height: 60, forward: 60 } }')
    const at = where(plain, stanceAt(far, 'it', 0, plain)!)
    for (const [i, name] of plain.bones.names.entries()) {
      const parent = plain.bones.parents[i]
      if (parent) expect(Math.hypot(...at.get(name)!.at.map((n, k) => n - at.get(parent)!.at[k]!))).toBeCloseTo(Math.hypot(...plain.joints[name]!.map((n, k) => n - plain.joints[parent]![k]!)), 5)
    }
    // Where it really is: that is where dragging begins.
    const [out, high] = handOf(plain.bones, plain.joints, stanceAt(far, 'it', 0, plain)!, 'right')
    expect(out).toBeLessThan(60)
    expect(high).toBeLessThan(185)
  })
  it('says of a hand within reach what it was told', () => {
    near(handOf(plain.bones, plain.joints, stanceAt(all, 'it', 0, plain)!, 'right'), [25, 130, 25], 1)
  })
  it('goes its way and turns around', () => {
    const away = library('{ way: { height: 50, forward: 100, turn: 90 } }')
    const stance = stanceAt(away, 'it', 0, plain)!
    expect(stance.hips[1]).toBeGreaterThan(1.4)
    expect(stance.hips[2]).toBeGreaterThan(0.95)
    // To the left of whoever looked forward.
    expect(where(plain, stance).get('LeftToeBase')!.at[0]).toBeGreaterThan(0.05)
  })
})
describe('a recorded movement', () => {
  const turns: Turns = new Map([['Spine', [0.1, 0, 0, Math.sqrt(0.99)]], ['LeftForeArm', [0, -0.3, 0, Math.sqrt(0.91)]], ['LeftUpLeg', [-0.2, 0, 0, Math.sqrt(0.96)]], ['LeftLeg', [0.3, 0, 0, Math.sqrt(0.91)]]])
  const taken: Stance = { turns, hips: [0.02, 0.93, 0] }
  const mover = { ...plain, recorded: (clip: string) => (clip === 'talk' ? taken : null) }
  const all = library('{}', 'recording: talk')
  it('stays as it is without corrections', () => {
    const was = where(plain, taken)
    const now = where(plain, stanceAt(all, 'it', 0, mover)!)
    for (const name of plain.bones.names) near(now.get(name)!.at, was.get(name)!.at, 5)
    expect(stanceAt(library('{}', 'recording: sing'), 'it', 0, mover)).toBeNull()
  })
  it('a correction moves the hand, and nothing else', () => {
    const higher = put(all, 'it', 'left-hand.height', 0, 8)
    const [was, now] = [where(plain, taken), where(plain, stanceAt(higher, 'it', 0.5, mover)!)]
    // Up as the chest sees it, which leans forward.
    const [a, b] = [was.get('LeftHand')!.at, now.get('LeftHand')!.at]
    expect(Math.hypot(...a.map((n, i) => n - b[i]!))).toBeCloseTo(0.08, 2)
    expect(b[1] - a[1]).toBeGreaterThan(0.07)
    near(now.get('RightHand')!.at, was.get('RightHand')!.at, 5)
    near(now.get('Head')!.at, was.get('Head')!.at, 5)
  })
  it('feet stay where they were when the hips go down', () => {
    const lower = put(all, 'it', 'hips.height', 0, -10)
    const [was, now] = [where(plain, taken), where(plain, correct(plain.bones, plain.joints, taken, poseAt(lower, 'it', 0)))]
    expect(was.get('Hips')!.at[1] - now.get('Hips')!.at[1]).toBeCloseTo(0.1, 2)
    for (const side of ['Left', 'Right']) near(now.get(`${side}Foot`)!.at, was.get(`${side}Foot`)!.at)
  })
})
describe('baking', () => {
  it('a loop ends as it began, wings and tail too', () => {
    const all = library('{ hips: { sideways: "0s 0, 0.5s 8, 1s 0" }, wings: { beats: 2.3, reach: 0.4 }, tail: { swing: "0s 20, 0.5s -20, 1s 20" } }')
    const baked = bake(all, 'it', plain)!
    expect(baked.times.at(-1)).toBe(1)
    expect(Object.keys(baked.turns)).toEqual(expect.arrayContaining(['Hips', 'WingLeft', 'WingRight', ...TAIL]))
    for (const [name, all] of Object.entries(baked.turns)) all.slice(-4).forEach((n, i) => expect(n, name).toBeCloseTo(all[i]!, 4))
  })
  it('knows when the blow lands and how fast the feet go', () => {
    const all = library('{ left-foot: { forward: "0s 30, 0.5s -30, 1s 30", height: "0s 0, 0.5s 0, 0.75s 15, 1s 0" }, right-foot: { forward: "0s -30, 0.5s 30, 1s -30", height: "0s 0, 0.25s 15, 0.5s 0, 1s 0" }, hips: { height: -8 } }', 'loop: true\nmarks: [{ at: 0.4, name: hits }]')
    const baked = bake(all, 'it', plain)!
    expect(baked.hit).toBe(0.4)
    // 60 cm in half a second. The curve is slower at both ends and faster in the middle.
    expect(baked.speed).toBeGreaterThan(1.1)
    expect(baked.speed).toBeLessThan(1.9)
  })
  it('of nothing about wings and tail says nothing about them', () => {
    expect(Object.keys(bake(library('{ head: { nod: 5 } }'), 'it', plain)!.turns)).not.toContain('Tail0')
  })
  it('wings are mirrors of each other, and a tail lifts its tip', () => {
    const wings = wingTurns(0.25, 0.5)
    const [left, right] = [wings.get('WingLeft')!, wings.get('WingRight')!]
    expect(left[1]).toBeCloseTo(-right[1])
    const tip = (lift: number) => { const names = ['Hips', ...TAIL]; return placed({ names, parents: [null, ...names.slice(0, -1)] }, Object.fromEntries(names.map((name, i) => [name, [0, 1, -0.1 * i] as Vec])), tailTurns(() => ({ swing: 0, lift, curl: 0 }))).get('Tail7')!.at[1] }
    expect(tip(1)).toBeGreaterThan(tip(0))
    expect(tip(0)).toBeLessThan(1)
  })
})
it('the plain stance lets the arms hang and stands on both feet', () => {
  const at = where(plain, stand(plain.bones, plain.joints, poseAt(library('{ head: { nod: 0 } }'), 'it', 0)))
  for (const [side] of SIDES) { near(at.get(`${side}Foot`)!.at, plain.joints[`${side}Foot`]!); expect(at.get(`${side}Hand`)!.at[1]).toBeLessThan(1.02) }
})
