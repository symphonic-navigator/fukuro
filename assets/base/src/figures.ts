// Figures: jointed miniatures with a readable silhouette. Everything that makes one different is an option of its look.
import {
  BoxGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, SphereGeometry, TorusGeometry, type BufferGeometry, type Material, type Object3D,
} from 'three/webgpu'
import type { Figure, FigureAsset, Look, PoseName, Sitting, Tread } from '@fukuro/render'
import { shield, type ShieldShape, TWO_HANDED, weapon } from './gear.ts'
import { paint, wood } from './materials.ts'
import { assemble } from './merge.ts'

export interface HumanoidLook extends Look {
  asset: 'figure.humanoid'
  /** 1 is a grown human. */
  height?: number
  /** Width of the body, 1 is normal. */
  bulk?: number
  head?: number
  arms?: number
  /** 0 upright, 1 bent far forward. */
  hunch?: number
  skin?: string
  cloth?: string
  trim?: string
  metal?: string
  hair?: string | null
  beard?: string | null
  ears?: 'round' | 'pointed' | 'big'
  eyes?: string | null
  nose?: 'plain' | 'long'
  tusks?: boolean
  armor?: 'none' | 'light' | 'medium' | 'heavy'
  robe?: boolean
  cloak?: string | null
  hat?: 'none' | 'hood' | 'helmet' | 'wizard'
  /** Bones instead of flesh. */
  bones?: boolean
  /** A dark, see-through shape without legs. */
  ghost?: boolean
  weapon?: string | null
  /** Color of the glow of a magic weapon. */
  weaponGlow?: string | null
  offHand?: string | null
  shield?: ShieldShape | null
  /** Folded behind the back. */
  wings?: 'bat' | 'feather'
  wingColor?: string
  horns?: 'small' | 'big'
  tail?: boolean
  /** The head of an animal. */
  muzzle?: boolean
  halo?: string | null
}
export interface BeastLook extends Look {
  asset: 'figure.beast'
  kind: 'dog' | 'wolf' | 'rat' | 'beetle'
  /** Shoulder height in units. */
  size?: number
  fur?: string
  belly?: string
  /** They glow. */
  eyes?: string
  /** A burning mane and tail, in this color. */
  flames?: string
}
/** The chest `prop.chest`, with its lid up. `wood`, `lid`, `metal`: like the chest it was. */
export interface MimicLook extends Look { asset: 'figure.mimic'; size?: number; wood?: string; lid?: string; metal?: string; flesh?: string; eyes?: string }
export interface SpiderLook extends Look { asset: 'figure.spider'; size?: number; color?: string; mark?: string }

/** Feet that swing with sin(t * speed) come down where they turn around. */
export const beats = (speed: number): Tread => ({ at: [Math.PI / 2 / speed, (Math.PI * 1.5) / speed], every: (Math.PI * 2) / speed })
export const joint = (x: number, y: number, z: number, parent: Object3D) => {
  const group = new Group()
  group.userData['joint'] = true
  group.position.set(x, y, z)
  parent.add(group)
  return group
}
export const put = (geometry: BufferGeometry, material: Material, parent: Object3D, x = 0, y = 0, z = 0) => {
  const mesh = new Mesh(geometry, material)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}
const limb = (length: number, top: number, bottom: number) => new CylinderGeometry(top, bottom, length, 9).translate(0, -length / 2, 0)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (t: number) => t * t * (3 - 2 * t)
/** Goes through key values at even or given times. */
export const keys = (t: number, ...points: [number, number][]) => {
  for (let i = 1; i < points.length; i++) {
    const [[t0, a], [t1, b]] = [points[i - 1]!, points[i]!]
    if (t <= t1) return mix(a, b, smooth((t - t0) / (t1 - t0)))
  }
  return points.at(-1)![1]
}

/** A weapon or shield as one mesh of its own, for the hand of a figure from a model file. Grip at the origin, pointing up (+y). */
function held(object: Object3D): Object3D {
  const holder = new Group()
  holder.userData['joint'] = true
  holder.add(object)
  assemble(holder, false)
  return holder
}
export const heldWeapon = (kind: string, glow?: string): Object3D => held(weapon(kind, glow))
/** A shield as one mesh. Its middle at the origin, its front toward +z. */
export const heldShield = (kind: ShieldShape, color: string): Object3D => held(shield(kind, color))

function humanoid(raw: Look): Figure {
  const look = raw as HumanoidLook
  const { height = 1, bulk = 1, head: headSize = 1, arms: armLength = 1, hunch = 0, armor = 'none', robe = false, hat = 'none', bones = false, ghost = false } = look
  const skin = paint(look.skin ?? '#c98f6b', { rough: 0.65, noise: 0.08 })
  const cloth = paint(look.cloth ?? '#4b5d78', { rough: 0.95 })
  const trim = paint(look.trim ?? '#2c2420', { rough: 0.9 })
  const metal = paint(look.metal ?? '#9aa5b1', { metal: 0.8, rough: 0.35, noise: 0.08 })
  const chest = ghost ? cloth : bones ? skin : armor === 'heavy' || armor === 'medium' ? metal : armor === 'light' ? paint('#6a4a30', { rough: 0.8 }) : cloth
  const sleeve = ghost ? cloth : bones ? skin : armor === 'heavy' ? metal : cloth
  const thin = bones ? 0.42 : 1

  const object = new Group()
  const root = joint(0, 0, 0, object)
  root.scale.setScalar(height)
  const hips = joint(0, 0.52, 0, root)
  const spine = joint(0, 0.02, 0, hips)
  const wide = 0.155 * bulk

  // Body
  if (bones) {
    put(new CylinderGeometry(0.022, 0.022, 0.42, 8), skin, spine, 0, 0.2)
    for (let i = 0; i < 4; i++) put(new TorusGeometry(0.115 - i * 0.012, 0.013, 6, 18).rotateX(Math.PI / 2).scale(1, 1, 0.7), skin, spine, 0, 0.36 - i * 0.055)
    put(new CylinderGeometry(0.09, 0.055, 0.07, 8).scale(1, 1, 0.6), skin, spine, 0, 0.02)
  } else {
    put(new CylinderGeometry(wide * 1.12, wide * 0.82, 0.38, 12).scale(1, 1, 0.68), chest, spine, 0, 0.22)
    put(new SphereGeometry(wide * 1.12, 12, 8).scale(1, 0.45, 0.68), chest, spine, 0, 0.41)
    put(new CylinderGeometry(wide * 0.86, wide * 0.9, 0.055, 12).scale(1, 1, 0.72), trim, spine, 0, 0.035)
    if (bulk > 1.25) put(new SphereGeometry(wide * 0.95, 14, 10).scale(1, 0.95, 0.8), armor === 'none' ? skin : chest, spine, 0, 0.13, wide * 0.25)
    if (robe || ghost) put(new CylinderGeometry(wide * 0.88, wide * (ghost ? 0.9 : 1.55), 0.52, 14, 1, true).scale(1, 1, 0.85), cloth, hips, 0, -0.25)
    else if (armor !== 'none') put(new CylinderGeometry(wide * 0.9, wide * 1.2, 0.2, 12, 1, true).scale(1, 1, 0.78), armor === 'light' ? trim : cloth, hips, 0, -0.08)
    if (armor === 'medium' || armor === 'heavy') put(new BoxGeometry(wide * 0.5, 0.26, 0.012), cloth, hips, 0, -0.13, wide * 0.92)
  }
  if (look.cloak) {
    put(new CylinderGeometry(wide * 1.05, wide * 1.75, 0.78, 16, 5, true, Math.PI * 0.62, Math.PI * 0.76), paint(look.cloak, { rough: 0.95 }), spine, 0, 0.05, 0.01)
    }

  // Legs
  const legs = [-1, 1].map((side) => {
    const hip = joint(side * wide * 0.52, 0, 0, hips)
    if (ghost) return { hip, knee: joint(0, -0.25, 0, hip) }
    const leg = armor === 'heavy' ? metal : bones ? skin : trim
    put(limb(0.26, 0.062 * bulk * thin, 0.05 * bulk * thin), leg, hip)
    const knee = joint(0, -0.25, 0, hip)
    put(limb(0.24, 0.05 * bulk * thin, 0.042 * bulk * thin), leg, knee)
    put(new BoxGeometry(0.085 * bulk * (bones ? 0.7 : 1), 0.05, 0.16), bones ? skin : armor === 'heavy' ? metal : paint('#2a1c12', { rough: 0.9 }), knee, 0, -0.245, 0.032)
    return { hip, knee }
  })

  // Head
  const neck = joint(0, 0.44, 0, spine)
  const skull = joint(0, 0.045 + 0.09 * headSize, 0.012, neck)
  skull.scale.setScalar(headSize)
  put(new CylinderGeometry(0.042 * thin, 0.05 * thin, 0.09, 8), skin, neck, 0, 0.02)
  put(new IcosahedronGeometry(0.108, 2).scale(0.9, 1.08, 0.98), skin, skull)
  if (bones || look.eyes) {
    const eye = look.eyes ? paint(look.eyes, { glow: 3, noise: 0 }) : paint('#120e0c')
    for (const side of [-1, 1]) put(new SphereGeometry(look.eyes ? 0.016 : 0.026, 8, 6), eye, skull, side * 0.04, 0.012, 0.092)
  } else for (const side of [-1, 1]) put(new SphereGeometry(0.013, 8, 6), paint('#1d1512', { noise: 0 }), skull, side * 0.038, 0.015, 0.097)
  if (!bones && !ghost) put(new ConeGeometry(0.02, look.nose === 'long' ? 0.13 : 0.05, 7).rotateX(Math.PI / 2 + 0.2), skin, skull, 0, -0.012, look.nose === 'long' ? 0.145 : 0.112)
  if (look.ears === 'pointed' || look.ears === 'big') {
    for (const side of [-1, 1]) {
      const ear = put(new ConeGeometry(look.ears === 'big' ? 0.042 : 0.024, look.ears === 'big' ? 0.2 : 0.11, 6).scale(1, 1, 0.4), skin, skull, side * (look.ears === 'big' ? 0.16 : 0.115), 0.035, -0.01)
      ear.rotation.z = -side * (look.ears === 'big' ? 1.25 : 0.75)
    }
  }
  if (look.muzzle) {
    put(new CylinderGeometry(0.036, 0.062, 0.13, 9).rotateX(Math.PI / 2), skin, skull, 0, -0.03, 0.13)
    put(new SphereGeometry(0.021, 8, 6), paint('#14100e', { rough: 0.4 }), skull, 0, -0.018, 0.2)
    for (const side of [-1, 1]) put(new ConeGeometry(0.036, 0.13, 5), skin, skull, side * 0.06, 0.13, -0.01).rotation.z = -side * 0.2
  }
  if (look.horns) {
    const [long, thick] = look.horns === 'big' ? [0.2, 0.03] : [0.09, 0.018]
    const horn = paint('#2b211c', { rough: 0.5 })
    for (const side of [-1, 1]) {
      const root = put(new ConeGeometry(thick * 1.1, long, 7), horn, skull, side * (0.07 + long * 0.22), 0.07 + long * 0.25, 0.02)
      root.rotation.z = -side * 0.95
      const tip = put(new ConeGeometry(thick * 0.62, long * 0.8, 7), horn, skull, side * (0.07 + long * 0.55), 0.07 + long * 0.7, 0.02)
      tip.rotation.z = -side * 0.05
    }
  }
  if (look.halo) put(new TorusGeometry(0.105, 0.009, 6, 26).rotateX(Math.PI / 2 - 0.25), paint(look.halo, { glow: 5, noise: 0 }), skull, 0, 0.19, -0.03)
  if (look.tusks) for (const side of [-1, 1]) put(new ConeGeometry(0.012, 0.05, 6), paint('#e9e1c8'), skull, side * 0.035, -0.045, 0.092)
  if (look.hair && hat !== 'helmet' && hat !== 'hood') {
    const hair = paint(look.hair, { rough: 1, noise: 0.35, scale: 40 })
    put(new SphereGeometry(0.116, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, skull, 0, 0.02, -0.014)
    put(new SphereGeometry(0.1, 12, 8).scale(1, 1.25, 0.6), hair, skull, 0, -0.035, -0.062)
  }
  if (look.beard) put(new ConeGeometry(0.085, 0.23, 9).rotateX(Math.PI).scale(1, 1, 0.55), paint(look.beard, { rough: 1, noise: 0.35, scale: 40 }), skull, 0, -0.13, 0.072)
  if (hat === 'helmet') {
    put(new SphereGeometry(0.125, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), metal, skull, 0, 0.012)
    put(new CylinderGeometry(0.128, 0.128, 0.022, 16), trim, skull, 0, 0.012)
    put(new BoxGeometry(0.022, 0.085, 0.015), metal, skull, 0, -0.018, 0.12)
  } else if (hat === 'hood') {
    put(new SphereGeometry(0.138, 16, 12, Math.PI * 0.72, Math.PI * 1.56), cloth, skull, 0, 0.005, -0.012)
    put(new ConeGeometry(0.075, 0.14, 9).rotateX(-1.9), cloth, skull, 0, 0.055, -0.13)
  } else if (hat === 'wizard') {
    put(new CylinderGeometry(0.2, 0.21, 0.014, 20), cloth, skull, 0, 0.055)
    const cone = put(new ConeGeometry(0.118, 0.32, 14), cloth, skull, 0, 0.21, -0.015)
    cone.rotation.x = -0.14
    put(new CylinderGeometry(0.119, 0.121, 0.03, 16), trim, skull, 0, 0.075)
  }

  // Wings and tail
  const wings = look.wings ? [-1, 1].map((side) => {
    const wing = joint(side * 0.05, 0.38, -wide * 0.75, spine)
    const skinned = look.wings === 'bat'
    const color = paint(look.wingColor ?? (skinned ? '#5a2320' : '#f2ecdc'), { rough: 0.85, noise: 0.3 })
    // Bones and membrane, or three rows of feathers: long blades that hang from the arm of the wing.
    const count = skinned ? 5 : 9
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1)
      const long = skinned ? mix(0.62, 0.34, t) : mix(0.66, 0.24, t)
      const blade = put(new ConeGeometry(skinned ? 0.085 : 0.045, long, 4).rotateX(Math.PI).translate(0, -long / 2, 0).scale(1, 1, 0.16), color, wing, side * mix(0.4, 0.04, t), mix(0.2, 0.02, t), -0.03 - 0.05 * t)
      blade.rotation.z = side * mix(0.5, 0.08, t)
    }
    const arm = put(new CylinderGeometry(0.014, 0.022, 0.46, 6), skinned ? paint('#2b1512') : color, wing, side * 0.2, 0.1, -0.03)
    arm.rotation.z = -side * 1.12
    return { wing, side }
  }) : []
  if (look.tail) {
    put(new ConeGeometry(0.026, 0.46, 7).rotateX(-Math.PI / 2 - 0.55), skin, hips, 0, -0.16, -0.27)
    put(new ConeGeometry(0.04, 0.09, 4).rotateX(-Math.PI / 2).scale(1, 0.4, 1), skin, hips, 0, -0.28, -0.5)
  }

  // Arms
  const arms = [-1, 1].map((side) => {
    const shoulder = joint(side * wide * (bones ? 0.85 : 1.18), 0.39, 0, spine)
    if (!bones && !ghost && armor !== 'none') put(new SphereGeometry((armor === 'heavy' ? 0.092 : 0.07) * bulk, 12, 8).scale(1.1, 0.8, 1.05), armor === 'light' ? trim : metal, shoulder, side * 0.012, 0.012)
    put(limb(0.21 * armLength, 0.048 * bulk * thin, 0.04 * bulk * thin), sleeve, shoulder)
    const elbow = joint(0, -0.2 * armLength, 0, shoulder)
    put(limb(0.19 * armLength, robe ? 0.045 : 0.04 * bulk * thin, robe ? 0.07 : 0.032 * bulk * thin), armor === 'medium' || armor === 'heavy' ? metal : robe ? cloth : armor === 'none' ? skin : trim, elbow)
    const hand = joint(0, -0.21 * armLength, 0, elbow)
    put(new SphereGeometry(0.038 * bulk * (bones ? 0.8 : 1), 9, 7), skin, hand)
    if (look.claws) for (const x of [-0.025, 0, 0.025]) put(new ConeGeometry(0.009, 0.075, 5).rotateX(Math.PI), paint('#d8cfb4'), hand, x * bulk, -0.055 * bulk)
    return { shoulder, elbow, hand }
  })
  const [left, right] = arms as [(typeof arms)[0], (typeof arms)[0]]
  // The figure looks toward +z, so its right hand is on the side of -x.
  const main = left
  const other = right
  const kind = look.weapon ?? null
  const holder = joint(0, 0, 0, kind === 'bow' ? other.hand : main.hand)
  const carried: Object3D[] = [holder]
  if (kind) holder.add(weapon(kind, look.weaponGlow ?? undefined))
  if (kind === 'bow') holder.rotation.set(Math.PI / 2, 0, 0)
  else if (kind === 'crossbow') holder.rotation.set(Math.PI - 0.5, 0, 0)
  else holder.rotation.x = Math.PI / 2 - 0.25
  if (look.offHand) {
    const second = joint(0, 0, 0, other.hand)
    second.add(weapon(look.offHand))
    carried.push(second)
    second.rotation.x = Math.PI / 2 - 0.25
  }
  if (look.shield) {
    const guard = joint(0.05, 0.05, 0.02, other.hand)
    carried.push(guard)
    guard.add(shield(look.shield, look.cloth ?? '#7a2f2f'))
    guard.rotation.set(Math.PI / 2, 0.35, 0, 'YXZ')
    guard.rotation.set(1.25, 0.4, 0)
  }
  const both = kind !== null && TWO_HANDED.has(kind) && kind !== 'staff'

  const rest = () => {
    root.position.set(0, 0, 0)
    root.rotation.set(0, 0, 0)
    hips.rotation.set(0, 0, 0)
    spine.rotation.set(hunch * 0.55, 0, 0)
    for (const { wing, side } of wings) wing.rotation.set(0, side * 0.35, 0)
    skull.rotation.set(-hunch * 0.45, 0, 0)
    for (const { hip, knee } of legs) { hip.rotation.set(0, 0, 0); knee.rotation.set(0, 0, 0) }
    main.shoulder.rotation.set(both ? -0.55 : -0.2, both ? 0.35 : 0, -0.14)
    main.elbow.rotation.set(both ? -0.95 : -0.75, 0, 0)
    other.shoulder.rotation.set(both ? -0.75 : look.shield ? -0.35 : -0.05, both ? -0.75 : 0, both ? 0 : 0.14)
    other.elbow.rotation.set(both ? -0.9 : look.shield ? -1.1 : -0.35, 0, 0)
    if (kind === 'bow') other.elbow.rotation.x = -0.9
  }
  assemble(object, ghost)
  return {
    object,
    tread: () => (ghost ? null : beats(11)),
    height: (1.19 + 0.18 * (headSize - 1)) * height - hunch * 0.12 * height,
    pose(name: PoseName, t: number, sitting?: Sitting) {
      rest()
      if (name === 'idle' || name === 'walk' || name === 'talk') {
        const breath = Math.sin(t * 1.9)
        spine.rotation.x += breath * 0.018
        main.shoulder.rotation.x += breath * 0.03
        other.shoulder.rotation.x -= breath * 0.03
        if (ghost) root.position.y = 0.05 + Math.sin(t * 1.3) * 0.035
      }
      const beat = name === 'walk' ? Math.sin(t * 13) * 0.5 : name === 'idle' ? Math.sin(t * 1.9) * 0.07 : 0.35
      for (const { wing, side } of wings) wing.rotation.y = side * (0.35 + beat)
      if (name === 'talk') {
        // One hand talks along, the head nods.
        const word = Math.sin(t * 3.1) * Math.sin(t * 1.3 + 0.6)
        skull.rotation.set(Math.sin(t * 4.2) * 0.07, Math.sin(t * 1.1) * 0.12, 0)
        other.shoulder.rotation.x = -0.55 - word * 0.3
        other.elbow.rotation.x = -1.05 - Math.sin(t * 2.3) * 0.35
      } else if (name === 'walk') {
        const stride = Math.sin(t * 11)
        legs.forEach(({ hip, knee }, i) => {
          const swing = i === 0 ? stride : -stride
          hip.rotation.x = swing * 0.62
          knee.rotation.x = Math.max(0, -Math.cos(t * 11) * (i === 0 ? 1 : -1)) * 0.8
        })
        main.shoulder.rotation.x -= stride * 0.25
        if (!both) other.shoulder.rotation.x += stride * 0.3
        root.position.y += Math.abs(Math.cos(t * 11)) * 0.035
        spine.rotation.x += 0.1
      } else if (name === 'swing') {
        const raise = keys(t, [0, 0], [0.32, 1], [0.52, -0.75], [0.7, -0.6], [1, 0])
        spine.rotation.y = -raise * 0.55
        spine.rotation.x += raise < 0 ? -raise * 0.28 : -raise * 0.12
        main.shoulder.rotation.x = -0.5 - raise * 1.9
        main.elbow.rotation.x = -0.45 - Math.max(0, raise) * 0.7
        if (both) { other.shoulder.rotation.x = -0.6 - raise * 1.8; other.elbow.rotation.x = -0.5 - Math.max(0, raise) * 0.7 }
        legs[0]!.hip.rotation.x = -raise * 0.25
        legs[1]!.hip.rotation.x = raise * 0.25
      } else if (name === 'bite') {
        const reach = keys(t, [0, 0], [0.3, -0.35], [0.5, 1], [0.7, 0.8], [1, 0])
        spine.rotation.x += reach * 0.5
        main.shoulder.rotation.x = other.shoulder.rotation.x = -0.4 - reach * 1.2
        main.elbow.rotation.x = other.elbow.rotation.x = -0.6
      } else if (name === 'shoot') {
        const draw = keys(t, [0, 0], [0.42, 1], [0.5, 1], [0.58, 0.15], [1, 0])
        const aim = keys(t, [0, 0], [0.25, 1], [0.75, 1], [1, 0])
        spine.rotation.y = -aim * 0.75
        other.shoulder.rotation.set(-1.5 * aim, 0.75 * aim, 0)
        other.elbow.rotation.x = -0.9 * (1 - aim)
        main.shoulder.rotation.set(-1.45 * aim, 0.55 * aim, 0)
        main.elbow.rotation.x = -0.5 - draw * 1.55
      } else if (name === 'cast') {
        const up = keys(t, [0, 0], [0.4, 1], [0.62, 0.55], [0.8, 0.55], [1, 0])
        const push = keys(t, [0, 0], [0.45, 0], [0.62, 1], [0.8, 1], [1, 0])
        for (const [arm, side] of [[main, -1], [other, 1]] as const) {
          arm.shoulder.rotation.set(-0.3 - up * 2.1 - push * 0.2, 0, side * up * 0.4)
          arm.elbow.rotation.x = -0.7 + push * 0.55
        }
        spine.rotation.x += -up * 0.18 + push * 0.3
      } else if (name === 'hurt') {
        const hit = keys(t, [0, 0], [0.3, 1], [1, 0])
        spine.rotation.x -= hit * 0.42
        root.position.z = -hit * 0.07
        skull.rotation.x -= hit * 0.3
      } else if (name === 'dodge') {
        const lean = keys(t, [0, 0], [0.4, 1], [1, 0])
        root.rotation.z = lean * 0.32
        root.position.x = -lean * 0.12
        legs[0]!.knee.rotation.x = lean * 0.6
        legs[0]!.hip.rotation.x = -lean * 0.4
      }
      const sits = !ghost && (name === 'idle' || name === 'talk') ? sitting?.share ?? 0 : 0
      // The figure is one mesh, so what it holds can not be switched off, only be too small to see.
      for (const thing of carried) thing.scale.setScalar(sits < 0.4 ? 1 : 0.001)
      if (sits === 0) return
      // Thighs forward, shins down, and as much lower as the seat is.
      const seat = sitting!.height / height + 0.07
      const drop = Math.asin(Math.max(-0.25, Math.min(0.6, (seat - 0.3) / 0.25)))
      root.position.y += (seat - 0.52) * height * sits
      legs.forEach(({ hip, knee }, i) => {
        hip.rotation.set((drop - Math.PI / 2) * sits, 0, (i === 0 ? -1 : 1) * 0.16 * sits, 'ZXY')
        knee.rotation.x = (Math.PI / 2 - drop) * sits
      })
      for (const [arm, side] of [[main, -1], [other, 1]] as const) {
        if (name === 'talk' && arm === other) continue
        arm.shoulder.rotation.set(mix(arm.shoulder.rotation.x, -0.5, sits), 0, side * 0.12)
        arm.elbow.rotation.set(mix(arm.elbow.rotation.x, -1.0, sits), 0, 0)
      }
    },
  }
}

function beast(raw: Look): Figure {
  const { kind, size = 0.5, fur = '#6f6a63', belly = '#8b857b', eyes, flames } = raw as BeastLook
  const object = new Group()
  const root = joint(0, 0, 0, object)
  root.scale.setScalar(size / 0.5)
  const coat = paint(fur, { rough: 1, noise: 0.35, scale: 26 })
  const under = paint(belly, { rough: 1, noise: 0.25, scale: 26 })
  const beetle = kind === 'beetle'
  const rat = kind === 'rat'
  const high = beetle ? 0.2 : rat ? 0.24 : 0.4
  const body = joint(0, high, 0, root)
  const long = rat ? 0.34 : 0.36
  if (beetle) {
    put(new SphereGeometry(0.24, 18, 12).scale(1, 0.72, 1.35), paint(fur, { rough: 0.25, metal: 0.35, noise: 0.15 }), body, 0, 0.03, -0.06)
    put(new BoxGeometry(0.008, 0.02, 0.5), paint('#1a0f0a'), body, 0, 0.2, -0.08)
    for (const side of [-1, 1]) put(new SphereGeometry(0.05, 12, 8), paint('#ff8a2e', { glow: 4, noise: 0 }), body, side * 0.12, 0.06, 0.22)
  } else {
    put(new CapsuleGeometry(rat ? 0.125 : 0.125, long, 5, 14).rotateX(Math.PI / 2), coat, body)
    put(new SphereGeometry(rat ? 0.12 : 0.155, 14, 10).scale(0.95, 1.05, 1.1), coat, body, 0, rat ? 0 : 0.025, rat ? -0.13 : 0.15)
    put(new CapsuleGeometry(0.095, long * 0.7, 4, 10).rotateX(Math.PI / 2), under, body, 0, -0.05, 0.02)
  }
  const neck = joint(0, beetle ? 0 : rat ? 0.03 : 0.1, beetle ? 0.26 : 0.27, body)
  const dark = paint('#14100e', { rough: 0.4 })
  if (beetle) {
    put(new SphereGeometry(0.1, 12, 8).scale(1.1, 0.8, 1), dark, neck, 0, 0, 0.03)
    for (const side of [-1, 1]) {
      const jaw = put(new ConeGeometry(0.02, 0.16, 6).rotateX(Math.PI / 2), dark, neck, side * 0.05, -0.02, 0.16)
      jaw.rotation.y = -side * 0.35
    }
  } else {
    put(new SphereGeometry(0.1, 14, 10).scale(0.95, 0.95, 1.1), coat, neck, 0, 0.07, 0.05)
    put(new CylinderGeometry(0.075, 0.1, 0.17, 10).rotateX(0.9), coat, neck, 0, 0.02, -0.03)
    put(new CylinderGeometry(0.034, 0.062, 0.15, 9).rotateX(Math.PI / 2), under, neck, 0, 0.045, 0.17)
    put(new SphereGeometry(0.023, 8, 6), rat ? paint('#c98b86') : dark, neck, 0, 0.055, 0.25)
    for (const side of [-1, 1]) {
      put(new SphereGeometry(0.014, 8, 6), eyes ? paint(eyes, { glow: 4, noise: 0 }) : kind === 'wolf' ? paint('#ffcf4a', { glow: 1.5, noise: 0 }) : dark, neck, side * 0.045, 0.1, 0.125)
      if (rat) put(new SphereGeometry(0.05, 10, 8).scale(1, 1, 0.3), paint('#b98d84'), neck, side * 0.075, 0.15, 0.02)
      else put(new ConeGeometry(0.036, 0.11, 5), coat, neck, side * 0.055, 0.185, 0.01).rotation.z = -side * (kind === 'dog' ? 0.7 : 0.15)
    }
  }
  const tail = joint(0, beetle ? 0 : 0.05, -0.3, body)
  if (rat) put(new ConeGeometry(0.02, 0.5, 6).rotateX(-Math.PI / 2 - 0.15), paint('#b98d84'), tail, 0, -0.04, -0.24)
  if (flames) {
    const fire = paint(flames, { glow: 3.5, noise: 0.3 })
    for (let i = 0; i < 7; i++) put(new ConeGeometry(0.035, 0.17 - Math.abs(i - 1) * 0.013, 5), fire, body, i % 2 ? 0.03 : -0.03, 0.2 - i * 0.008, 0.24 - i * 0.075).rotation.x = -0.6
    for (let i = 0; i < 3; i++) put(new ConeGeometry(0.03, 0.14, 5), fire, tail, i % 2 ? 0.02 : -0.02, -0.02 - i * 0.05, -0.1 - i * 0.07).rotation.x = -1
  }
  if (!rat && !beetle) put(new ConeGeometry(0.05, 0.34, 8).rotateX(-Math.PI / 2 - 0.7), coat, tail, 0, -0.1, -0.12)
  const spots: [number, number][] = beetle ? [[-0.17, 0.15], [0.17, 0.15], [-0.2, -0.04], [0.2, -0.04], [-0.17, -0.22], [0.17, -0.22]] : [[-0.085, 0.17], [0.085, 0.17], [-0.085, -0.19], [0.085, -0.19]]
  const legs = spots.map(([x, z], i) => {
    const hip = joint(x, beetle ? 0 : -0.02, z, body)
    const leg = joint(0, 0, 0, hip)
    if (beetle) leg.rotation.z = Math.sign(x) * 0.95
    put(limb(high * 0.98 * (beetle ? 1.35 : 1), beetle ? 0.02 : 0.045, beetle ? 0.012 : 0.026), beetle ? dark : coat, leg)
    if (!beetle) put(new SphereGeometry(0.036, 8, 6).scale(1, 0.6, 1.3), under, leg, 0, -high * 0.93, 0.015)
    return { hip, phase: [0, Math.PI, Math.PI, 0, 0, Math.PI][i]! }
  })
  assemble(object, false)
  return {
    object,
    tread: () => beats(15),
    height: size * (beetle ? 1 : rat ? 0.85 : 1.35),
    falls: 'side',
    pose(name, t) {
      root.position.set(0, 0, 0)
      root.rotation.set(0, 0, 0)
      body.position.y = high
      body.rotation.set(0, 0, 0)
      neck.rotation.set(0, 0, 0)
      for (const { hip } of legs) hip.rotation.set(0, 0, 0)
      if (name === 'idle' || name === 'talk') {
        body.position.y = high + Math.sin(t * 2.4) * 0.006
        neck.rotation.x = Math.sin(t * 0.9) * 0.08
        neck.rotation.y = Math.sin(t * 0.55) * 0.22
        tail.rotation.y = Math.sin(t * (kind === 'dog' ? 9 : 2)) * 0.35
      } else if (name === 'walk') {
        for (const { hip, phase } of legs) hip.rotation.x = Math.sin(t * 15 + phase) * 0.7
        body.position.y = high + Math.abs(Math.sin(t * 15)) * 0.03
      } else if (name === 'hurt') {
        root.position.z = -keys(t, [0, 0], [0.3, 0.12], [1, 0])
        neck.rotation.x = keys(t, [0, 0], [0.3, -0.5], [1, 0])
      } else if (name === 'dodge') {
        root.position.x = keys(t, [0, 0], [0.4, 0.18], [1, 0])
        root.position.y = keys(t, [0, 0], [0.4, 0.1], [1, 0])
      } else {
        const jump = keys(t, [0, 0], [0.28, -0.45], [0.5, 1], [0.7, 0.7], [1, 0])
        body.rotation.x = -jump * 0.35
        root.position.z = jump * 0.12
        neck.rotation.x = jump * 0.4
        for (const { hip } of legs.slice(0, 2)) hip.rotation.x = -jump * 0.8
      }
    },
  }
}

function spider(raw: Look): Figure {
  const { size = 0.55, color = '#2f2a2c', mark = '#a8322a' } = raw as SpiderLook
  const object = new Group()
  const root = joint(0, 0, 0, object)
  root.scale.setScalar(size / 0.55)
  const hair = paint(color, { rough: 0.95, noise: 0.4, scale: 30 })
  const body = joint(0, 0.27, 0, root)
  put(new SphereGeometry(0.15, 14, 10).scale(1, 0.75, 1.15), hair, body, 0, 0, 0.09)
  put(new SphereGeometry(0.235, 18, 12).scale(1, 0.92, 1.15), hair, body, 0, 0.09, -0.27)
  put(new SphereGeometry(0.1, 12, 8).scale(0.75, 0.45, 1.25), paint(mark, { rough: 0.6 }), body, 0, 0.27, -0.27)
  for (const [x, y] of [[-0.05, 0.05], [0.05, 0.05], [-0.022, 0.085], [0.022, 0.085], [-0.085, 0.07], [0.085, 0.07]] as const) put(new SphereGeometry(0.016, 8, 6), paint('#ff4a3a', { glow: 2, noise: 0 }), body, x, y, 0.235)
  const jaws = [-1, 1].map((side) => put(new ConeGeometry(0.024, 0.13, 7).rotateX(Math.PI), paint('#120c0c', { rough: 0.25 }), body, side * 0.045, -0.08, 0.24))
  const legs = [-1, 1].flatMap((side) => [0.75, 0.25, -0.25, -0.75].map((turn, i) => {
    const hip = joint(side * 0.1, 0.02, 0.09 + turn * 0.12, body)
    const upper = joint(0, 0, 0, hip)
    upper.rotation.z = side * 2.15
    put(limb(0.33, 0.028, 0.02), hair, upper)
    const knee = joint(0, -0.32, 0, upper)
    knee.rotation.z = -side * 1.75
    put(limb(0.52, 0.02, 0.006), hair, knee)
    hip.rotation.y = -side * turn * 0.85
    return { hip, home: -side * turn * 0.85, phase: (i % 2 === (side > 0 ? 0 : 1) ? 0 : Math.PI), side, front: i === 0 }
  }))
  assemble(object, false)
  return {
    object,
    tread: () => beats(17),
    height: size * 1.25,
    pose(name, t) {
      root.position.set(0, 0, 0)
      body.rotation.set(0, 0, 0)
      body.position.y = 0.27
      jaws.forEach((jaw) => { jaw.rotation.x = 0 })
      for (const leg of legs) leg.hip.rotation.set(0, leg.home, 0)
      if (name === 'idle' || name === 'talk') {
        body.position.y = 0.27 + Math.sin(t * 1.7) * 0.012
        jaws.forEach((jaw, i) => { jaw.rotation.x = Math.sin(t * 3 + i) * 0.12 })
      } else if (name === 'walk') {
        for (const leg of legs) {
          leg.hip.rotation.y = leg.home + Math.sin(t * 17 + leg.phase) * 0.3
          leg.hip.rotation.z = leg.side * Math.max(0, Math.cos(t * 17 + leg.phase)) * 0.2
        }
      } else if (name === 'hurt' || name === 'dodge') {
        body.position.y = 0.27 - keys(t, [0, 0], [0.3, 0.12], [1, 0])
        root.position.z = -keys(t, [0, 0], [0.3, 0.1], [1, 0])
      } else {
        const rear = keys(t, [0, 0], [0.35, 1], [0.52, -0.5], [0.7, -0.4], [1, 0])
        body.rotation.x = -rear * 0.5
        root.position.z = -rear * 0.1
        for (const leg of legs) if (leg.front) leg.hip.rotation.z = leg.side * Math.max(0, rear) * 0.7
      }
    },
  }
}

/** A chest that is none. The box and the lid are those of `prop.chest`, so that nobody sees the change. */
function mimic(raw: Look): Figure {
  const { size = 1, wood: plank = '#6b4423', lid: top = '#5d3a1d', metal = '#c08f35', flesh = '#8e2f3c', eyes = '#ffcf3a' } = raw as MimicLook
  const object = new Group()
  const root = joint(0, 0, 0, object)
  root.scale.setScalar(size)
  const [box, gold, meat, maw, bone] = [wood(plank, 'x'), paint(metal, { metal: 0.8, rough: 0.35 }), paint(flesh, { rough: 0.35, noise: 0.35, scale: 20 }), paint('#2a0a10', { rough: 0.9 }), paint('#efe6cf', { rough: 0.4 })]
  const body = joint(0, 0, 0, root)
  put(new BoxGeometry(0.78, 0.32, 0.48), box, body, 0, 0.16, 0)
  put(new BoxGeometry(0.69, 0.012, 0.39), maw, body, 0, 0.322, 0)
  for (const x of [-0.28, 0.28]) put(new BoxGeometry(0.06, 0.318, 0.5), gold, body, x, 0.159, 0)
  put(new BoxGeometry(0.12, 0.14, 0.03), gold, body, 0, 0.26, 0.25)
  // The lid turns around its rear edge.
  const lid = joint(0, 0.32, -0.24, body)
  put(new CylinderGeometry(0.24, 0.24, 0.78, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), wood(top, 'x'), lid, 0, 0.012, 0.24)
  put(new BoxGeometry(0.77, 0.02, 0.47), maw, lid, 0, 0.012, 0.24)
  put(new SphereGeometry(0.2, 14, 8).scale(1.6, 0.28, 0.95), meat, lid, 0, -0.005, 0.22)
  const tooth = (parent: Object3D, x: number, y: number, z: number, long: number, down: boolean) => put(new ConeGeometry(0.026, long, 7).rotateX(down ? Math.PI : 0), bone, parent, x, y + (down ? -long / 2 : long / 2), z)
  for (let i = 0; i < 9; i++) {
    const [x, long] = [-0.34 + i * 0.085, 0.09 + ((i * 7) % 4) * 0.02]
    tooth(lid, x, 0.005, 0.45, long, true)
    if (i > 0) tooth(body, x - 0.042, 0.32, 0.215, long * 0.85, false)
  }
  for (const side of [-1, 1]) for (const z of [0.06, 0.16, 0.26, 0.36]) {
    tooth(lid, side * 0.355, 0.005, z, 0.08, true)
    tooth(body, side * 0.355, 0.32, z - 0.22, 0.07, false)
  }
  // It looks out from under the lid.
  const gaze = [[-0.15, 0.055], [0.17, 0.04], [0.03, 0.03]].map(([x, r]) => {
    const eye = joint(x!, 0.4, -0.08, body)
    put(new SphereGeometry(r!, 14, 10), paint(eyes, { glow: 1.1, noise: 0 }), eye)
    put(new SphereGeometry(r! * 0.45, 10, 8).scale(0.5, 1.5, 0.6), paint('#120808', { rough: 0.2, noise: 0 }), eye, 0, 0, r! * 0.78)
    return eye
  })
  const chain = (count: number, long: number, thick: number, flat: number, at: readonly [number, number, number]) => {
    const parts: Object3D[] = []
    for (let i = 0; i < count; i++) {
      const part = joint(...(i === 0 ? at : ([0, 0, long] as const)), i === 0 ? body : parts[i - 1]!)
      put(new SphereGeometry(thick * (1 - (i / count) * 0.35), 10, 8).scale(1, flat, long / thick), meat, part, 0, 0, long / 2)
      parts.push(part)
    }
    return parts
  }
  const tongue = chain(6, 0.085, 0.095, 0.32, [0.02, 0.34, 0.04])
  // What it strikes with. Folded up inside until then.
  const arm = chain(6, 0.15, 0.085, 0.9, [-0.12, 0.33, -0.05])
  const fist = put(new SphereGeometry(0.11, 12, 9).scale(1.1, 0.8, 1.1), meat, arm.at(-1)!, 0, 0, 0.16)
  fist.castShadow = true
  assemble(object, false)
  const reach = (out: number, high: number) => arm.forEach((part, i) => {
    part.scale.setScalar(i === 0 ? Math.max(0.001, out) : 1)
    part.rotation.x = i === 0 ? -1.1 * high - 0.15 : 0.32 * high - 0.06 * (1 - high)
  })
  return {
    object,
    falls: 'side',
    height: size * 0.95,
    tread: () => beats(7),
    pose(name, t) {
      root.position.set(0, 0, 0)
      body.rotation.set(0, 0, 0)
      body.scale.set(1, 1, 1)
      reach(0, 0)
      let gape = 0.55
      let loll = 0
      if (name === 'idle' || name === 'talk') {
        gape += Math.sin(t * 1.6) * 0.08 + Math.max(0, Math.sin(t * 0.7) - 0.9) * 1.5
        loll = Math.sin(t * 1.1) * 0.14
        body.scale.y = 1 + Math.sin(t * 1.6) * 0.012
        gaze.forEach((eye, i) => { eye.rotation.y = Math.sin(t * 0.8 + i * 2) * 0.5 })
      } else if (name === 'walk' || name === 'run') {
        // It hops, corner after corner.
        const step = Math.sin(t * 7)
        body.rotation.z = step * 0.1
        body.rotation.y = step * 0.16
        root.position.y = Math.abs(step) * 0.05
        gape = 0.45 + Math.abs(step) * 0.25
        loll = step * 0.3
      } else if (name === 'hurt' || name === 'dodge') {
        root.position.z = -keys(t, [0, 0], [0.3, 0.12], [1, 0])
        gape = keys(t, [0, 0.55], [0.25, 0.1], [1, 0.55])
      } else if (name === 'bite') {
        gape = keys(t, [0, 0.55], [0.35, 1.5], [0.52, 0.05], [0.75, 0.05], [1, 0.55])
        root.position.z = keys(t, [0, 0], [0.35, -0.1], [0.52, 0.35], [0.75, 0.3], [1, 0])
      } else {
        // The arm rises out of the chest and comes down.
        gape = keys(t, [0, 0.55], [0.3, 1.45], [0.75, 1.3], [1, 0.55])
        reach(keys(t, [0, 0], [0.3, 1], [0.8, 0.9], [1, 0]), keys(t, [0, 1], [0.36, 1.15], [0.52, -0.05], [0.8, 0], [1, 0.6]))
        body.rotation.x = keys(t, [0, 0], [0.33, -0.12], [0.52, 0.14], [1, 0])
      }
      lid.rotation.x = -gape
      // Over the edge and down.
      tongue.forEach((part, i) => { part.rotation.set([-0.2, -0.05, 0.4, 0.7, 0.45, 0.2][i]!, loll * (i > 1 ? 1 : 0.3), 0) })
    },
  }
}

export const FIGURES: FigureAsset[] = [
  { id: 'figure.humanoid', name: 'Humanoid', group: 'figure', build: humanoid },
  { id: 'figure.beast', name: 'Beast', group: 'figure', build: beast },
  { id: 'figure.spider', name: 'Spider', group: 'figure', build: spider },
  { id: 'figure.mimic', name: 'Mimic', group: 'figure', build: mimic },
]
