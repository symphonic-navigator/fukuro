// Figures without flesh: elementals, and creatures that are only light.
import { ConeGeometry, DodecahedronGeometry, Group, IcosahedronGeometry, SphereGeometry, TorusGeometry, type Object3D } from 'three/webgpu'
import { LASTING, type Figure, type FigureAsset, type Look } from '@fukuro/render'
import { beats, joint, keys, put } from './figures.ts'
import { paint } from './materials.ts'
import { assemble } from './merge.ts'

export interface ElementalLook extends Look {
  asset: 'figure.elemental'
  kind: 'air' | 'earth' | 'fire' | 'water'
  /** 1 is as tall as a grown human. */
  height?: number
  color?: string
}
export interface LightLook extends Look { asset: 'figure.light'; size?: number; color?: string }

export const ELEMENT_COLORS: Record<ElementalLook['kind'], string> = { air: '#cfe3ee', earth: '#7a6a58', fire: '#ff7a1f', water: '#3f8fc4' }
const EYES = { air: '#ffffff', earth: '#ffc24a', fire: '#fff6c8', water: '#c8fbff' }
function elemental(raw: Look): Figure {
  const { kind, height = 1, color = ELEMENT_COLORS[kind] } = raw as ElementalLook
  const object = new Group()
  const root = joint(0, 0, 0, object)
  root.scale.setScalar(height)
  const waist = joint(0, 0.1, 0, root)
  const chest = joint(0, 0.5, 0, waist)
  const head = joint(0, 0.36, 0, chest)
  const arms = [-1, 1].map((side) => ({ side, arm: joint(side * 0.24, 0.16, 0, chest) }))
  // Parts that turn, sway or flicker by themselves, each at its own pace.
  const loose: { part: Object3D; phase: number }[] = []
  const free = (x: number, y: number, z: number, parent: Object3D) => {
    const part = joint(x, y, z, parent)
    loose.push({ part, phase: loose.length * 1.7 })
    return part
  }

  if (kind === 'earth') {
    const stone = paint(color, { rough: 0.95, noise: 0.4, scale: 9 })
    const dark = paint('#4f463c', { rough: 1, noise: 0.4, scale: 9 })
    const moss = paint('#5d6b3a', { rough: 1, noise: 0.4, scale: 20 })
    const rock = (r: number, parent: Object3D, x: number, y: number, z: number, material = stone) => { put(new DodecahedronGeometry(r).scale(1.1, 0.95, 1), material, parent, x, y, z).rotation.set(x * 9, y * 7, z * 5 + x) }
    for (const side of [-1, 1]) { rock(0.14, waist, side * 0.14, 0.03, 0); rock(0.12, waist, side * 0.12, 0.2, 0.01, dark) }
    rock(0.2, chest, 0, -0.1, 0, dark)
    rock(0.27, chest, 0, 0.1, 0)
    rock(0.12, chest, 0.13, 0.3, -0.08, moss)
    rock(0.14, head, 0, 0.02, 0.05)
    for (const { side, arm } of arms) { rock(0.13, arm, side * 0.05, 0.02, 0); rock(0.09, arm, side * 0.09, -0.17, 0.02, dark); rock(0.15, arm, side * 0.1, -0.36, 0.05) }
  } else if (kind === 'fire') {
    const outer = paint('#ff4d12', { glow: 2.2, noise: 0.35, scale: 9 })
    const middle = paint(color, { glow: 3.2, noise: 0.3, scale: 9 })
    const core = paint('#ffd76a', { glow: 5, noise: 0.15, scale: 9 })
    const flame = (r: number, long: number, material: typeof core, parent: Object3D, x: number, y: number, z: number) => put(new ConeGeometry(r, long, 7).translate(0, long * 0.4, 0), material, free(x, y, z, parent))
    for (let i = 0; i < 7; i++) flame(0.1, 0.42, i % 2 ? outer : middle, waist, Math.sin(i * 0.9) * 0.17, 0, Math.cos(i * 0.9) * 0.17)
    flame(0.21, 0.75, middle, waist, 0, 0.08, 0)
    flame(0.17, 0.5, core, chest, 0, -0.08, 0)
    for (let i = 0; i < 5; i++) flame(0.09, 0.4, i % 2 ? middle : outer, chest, Math.sin(i * 1.26) * 0.14, 0, Math.cos(i * 1.26) * 0.12)
    put(new SphereGeometry(0.095, 10, 8), core, head)
    for (const x of [-0.05, 0, 0.05]) flame(0.05, 0.26 - Math.abs(x) * 1.6, x ? outer : middle, head, x, 0.04, -0.02)
    for (const { side, arm } of arms) for (let i = 0; i < 4; i++) flame(0.075 - i * 0.008, 0.2, i % 2 ? outer : middle, arm, side * 0.05 * i, -0.09 * i, 0.03 * i)
  } else {
    // Air and water are see-through: rings of wind, or one wave with a crest.
    const body = paint(color, kind === 'water' ? { rough: 0.12, noise: 0.25, scale: 6 } : { rough: 0.9, noise: 0.4, scale: 7 })
    const bright = paint(kind === 'water' ? '#d8f4ff' : '#ffffff', { glow: kind === 'water' ? 0.5 : 0.35, noise: 0.2 })
    if (kind === 'air') {
      for (let i = 0; i < 9; i++) put(new TorusGeometry(0.06 + i * 0.026, 0.026 + i * 0.002, 6, 22, 5.2).rotateX(Math.PI / 2), i % 3 ? body : bright, free(Math.sin(i) * 0.02, i * 0.09 - 0.06, Math.cos(i) * 0.02, waist))
      put(new SphereGeometry(0.2, 14, 10).scale(1.1, 0.85, 0.8), body, chest, 0, 0.14)
      for (const { side, arm } of arms) for (let i = 0; i < 4; i++) put(new TorusGeometry(0.075 - i * 0.012, 0.022, 6, 14, 5).rotateX(Math.PI / 2), i % 2 ? bright : body, free(side * 0.04 * i, -0.1 * i, 0.02 * i, arm))
    } else {
      put(new SphereGeometry(0.3, 18, 10).scale(1.1, 0.4, 1.1), body, waist, 0, -0.02)
      for (let i = 0; i < 5; i++) put(new SphereGeometry(0.25 - i * 0.012, 16, 10).scale(1, 0.6, 0.85), body, free(0, 0.08 + i * 0.12, 0, waist))
      put(new SphereGeometry(0.24, 16, 12).scale(1, 0.85, 0.8), body, chest, 0, 0.12)
      for (let i = 0; i < 5; i++) put(new SphereGeometry(0.05, 8, 6), bright, free(Math.sin(i * 1.26) * 0.29, -0.02, Math.cos(i * 1.26) * 0.29, waist))
      for (const { side, arm } of arms) for (let i = 0; i < 4; i++) put(new SphereGeometry(0.09 + (i === 3 ? 0.02 : 0), 12, 8), body, arm, side * 0.045 * i, -0.11 * i, 0.03 * i)
    }
    put(new SphereGeometry(0.115, 14, 10).scale(0.95, 1.1, 1), body, head)
    for (let i = 0; i < 3; i++) put(new ConeGeometry(0.05, 0.2 - i * 0.03, 7), i ? body : bright, free(0, 0.1 - i * 0.03, -0.03 - i * 0.05, head)).rotation.x = -0.5 - i * 0.35
  }
  for (const side of [-1, 1]) put(new SphereGeometry(0.022, 8, 6), paint(EYES[kind], { glow: 6, noise: 0 }), head, side * 0.05, 0.03, kind === 'earth' ? 0.18 : 0.1)
  const clear = kind === 'air' || kind === 'water'
  assemble(object, clear)

  return {
    object,
    tread: () => beats(kind === 'earth' ? 7 : 10),
    height: 1.2 * height,
    pose(name, t) {
      root.position.set(0, kind === 'air' ? 0.06 : 0, 0)
      root.rotation.set(0, 0, 0)
      for (const j of [waist, chest, head]) j.rotation.set(0, 0, 0)
      for (const { side, arm } of arms) arm.rotation.set(-0.15, 0, side * 0.18)
      const time = LASTING.has(name) ? t : 0
      for (const { part, phase } of loose) {
        if (kind === 'air') part.rotation.y = time * 6 + phase
        else if (kind === 'fire') {
          part.scale.set(1, 1 + Math.sin(time * 11 + phase * 3) * 0.16, 1)
          part.rotation.set(Math.sin(time * 5 + phase) * 0.1, 0, Math.cos(time * 6 + phase) * 0.1)
        } else {
          const swell = 1 + Math.sin(time * 2.4 + phase) * 0.05
          part.scale.set(swell, 2 - swell, swell)
        }
      }
      const breath = Math.sin(t * 1.6)
      if (name === 'idle' || name === 'talk') {
        chest.rotation.x = breath * 0.03
        chest.rotation.y = Math.sin(t * 0.7) * 0.08
        for (const { arm, side } of arms) arm.rotation.x += side * breath * 0.05
        if (clear) root.position.y += 0.03 + breath * 0.025
      } else if (name === 'walk') {
        const stride = Math.sin(t * (kind === 'earth' ? 7 : 10))
        waist.rotation.x = 0.16
        root.rotation.z = stride * (kind === 'earth' ? 0.09 : 0.03)
        root.position.y += kind === 'earth' ? Math.abs(stride) * 0.04 : 0
        for (const { arm, side } of arms) arm.rotation.x += side * stride * 0.4
      } else if (name === 'hurt' || name === 'dodge') {
        const hit = keys(t, [0, 0], [0.35, 1], [1, 0])
        if (name === 'hurt') waist.rotation.x = -hit * 0.4
        else root.rotation.z = hit * 0.35
      } else {
        const swing = keys(t, [0, 0], [0.34, -1], [0.54, 1], [0.72, 0.8], [1, 0])
        chest.rotation.x = swing * 0.35
        chest.rotation.y = swing * 0.3
        for (const { arm, side } of arms) arm.rotation.x = -1 - Math.abs(swing) * 0.5 + swing * (side < 0 ? 1.1 : 0.7)
        root.position.z = Math.max(0, swing) * 0.1
      }
    },
  }
}

function light(raw: Look): Figure {
  const { size = 0.55, color = '#ffe9a0' } = raw as LightLook
  const object = new Group()
  const root = joint(0, 0, 0, object)
  root.scale.setScalar(size / 0.55)
  const middle = joint(0, 0.62, 0, root)
  put(new IcosahedronGeometry(0.12, 2), paint('#fffaf0', { glow: 6, noise: 0 }), middle)
  const veil = joint(0, 0, 0, middle)
  put(new IcosahedronGeometry(0.21, 2), paint(color, { rough: 0.4, noise: 0.1 }), veil)
  const gold = paint('#ffd36a', { metal: 0.6, rough: 0.3, glow: 1.6, noise: 0 })
  const rings = [0.28, 0.33].map((r, i) => {
    const ring = joint(0, 0, 0, middle)
    put(new TorusGeometry(r, 0.011, 6, 40), gold, ring)
    for (let k = 0; k < 4; k++) put(new ConeGeometry(0.02, 0.09, 4), gold, ring, Math.sin(k * 1.571 + i * 0.785) * r, Math.cos(k * 1.571 + i * 0.785) * r).rotation.z = -k * 1.571 - i * 0.785
    return ring
  })
  assemble(object, true)
  return {
    object,
    height: size * 1.9,
    pose(name, t) {
      const act = LASTING.has(name) ? 0 : keys(t, [0, 0], [0.45, 1], [1, 0])
      const time = LASTING.has(name) ? t : 0
      middle.position.set(name === 'dodge' ? act * 0.2 : 0, 0.62 + Math.sin(time * 1.8) * 0.045 - (name === 'hurt' ? act * 0.14 : 0), 0)
      middle.scale.setScalar(name === 'hurt' ? 1 - act * 0.3 : 1 + act * 0.35)
      veil.rotation.y = time * 0.6
      rings[0]!.rotation.set(time * 0.7 + act * 2, time * 0.4, 0)
      rings[1]!.rotation.set(1.2, time * -0.55, time * 0.5 + act * 2)
    },
  }
}

export const ELEMENTS: FigureAsset[] = [
  { id: 'figure.elemental', name: 'Elemental', group: 'figure', build: elemental },
  { id: 'figure.light', name: 'Light', group: 'figure', build: light },
]
