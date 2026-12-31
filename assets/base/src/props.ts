// Furniture, lamps and trees.
import { BoxGeometry, ConeGeometry, CylinderGeometry, DodecahedronGeometry, Group, IcosahedronGeometry, Mesh, MeshStandardNodeMaterial, SphereGeometry, TorusGeometry, type BufferGeometry, type Material, type Object3D } from 'three/webgpu'
import { dissolving, swinging, type PropAsset } from '@fukuro/render'
import { mergeByMaterial } from './merge.ts'
import { paint, wood } from './materials.ts'

/** A version of a shared material that dissolves when it is in the way. */
const softened = new Map<Material, MeshStandardNodeMaterial>()
export const soft = (material: MeshStandardNodeMaterial): MeshStandardNodeMaterial => {
  const old = softened.get(material)
  if (old) return old
  const copy = material.clone()
  copy.userData = { ...material.userData }
  dissolving(copy)
  softened.set(material, copy)
  return copy
}
const mesh = (geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0) => {
  const result = new Mesh(geometry, material)
  result.position.set(x, y, z)
  return result
}
const box = (w: number, h: number, d: number, material: Material, x: number, y: number, z: number) => mesh(new BoxGeometry(w, h, d), material, x, y, z)
const rod = (r: number, h: number, material: Material, x: number, y: number, z: number, top = r) => mesh(new CylinderGeometry(top, r, h, 10), material, x, y, z)
const group = (...parts: Object3D[]) => { const g = new Group(); if (parts.length > 0) g.add(...parts); return g }
/** The same every time: a small random sequence. */
const sequence = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

const oak = () => wood('#6f4a2a')
const dark = () => wood('#4c311c')
const iron = () => paint('#30343a', { metal: 0.7, rough: 0.45 })
const flame = (size: number, y: number) => {
  const core = mesh(new ConeGeometry(0.05 * size, 0.2 * size, 8), paint('#ffd27a', { glow: 6, noise: 0 }), 0, y + 0.08 * size)
  const outer = mesh(new SphereGeometry(0.07 * size, 10, 8), paint('#ff9436', { glow: 4, noise: 0 }), 0, y + 0.02 * size)
  return [core, outer]
}
const free = { blocks: 'none', x: 0.3, y: 0.3 } as const

function chair(kind: 'simple' | 'carved' | 'stool'): Object3D {
  const material = kind === 'carved' ? dark() : oak()
  const result = group()
  if (kind === 'stool') {
    result.add(rod(0.2, 0.05, material, 0, 0.42, 0))
    for (let i = 0; i < 3; i++) result.add(rod(0.025, 0.42, material, Math.cos(i * 2.1) * 0.13, 0.21, Math.sin(i * 2.1) * 0.13))
    return result
  }
  const w = kind === 'carved' ? 0.5 : 0.4
  result.add(box(w, 0.05, w, material, 0, 0.44, 0))
  for (const x of [-1, 1]) for (const z of [-1, 1]) result.add(box(0.05, z < 0 ? (kind === 'carved' ? 1.35 : 0.95) : 0.44, 0.05, material, x * (w / 2 - 0.03), z < 0 ? (kind === 'carved' ? 0.675 : 0.475) : 0.22, z * (w / 2 - 0.03)))
  if (kind === 'carved') {
    result.add(box(w - 0.06, 0.7, 0.03, material, 0, 0.95, -w / 2 + 0.03), box(w - 0.12, 0.6, 0.02, paint('#7a1f2b', { rough: 0.95 }), 0, 0.94, -w / 2 + 0.055), box(w - 0.08, 0.05, w - 0.08, paint('#7a1f2b', { rough: 0.95 }), 0, 0.48, 0.01))
    for (const x of [-1, 1]) result.add(mesh(new SphereGeometry(0.045, 10, 8), paint('#c79a3a', { metal: 0.8, rough: 0.3 }), x * (w / 2 - 0.03), 1.38, -w / 2 + 0.03), box(0.05, 0.04, w, material, x * (w / 2 - 0.03), 0.68, 0))
  } else for (const y of [0.65, 0.85]) result.add(box(w - 0.06, 0.08, 0.025, material, 0, y, -w / 2 + 0.03))
  return result
}
/** The same shape seen from within: its faces look the other way. */
function inward(shape: BufferGeometry): BufferGeometry {
  const [index, normal] = [shape.index!, shape.getAttribute('normal')]
  for (let i = 0; i < index.count; i += 3) { const first = index.getX(i); index.setX(i, index.getX(i + 1)); index.setX(i + 1, first) }
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i))
  return shape
}
/** Four boards around an empty middle. `y`: the middle of their height. */
const frame = (w: number, h: number, d: number, thick: number, material: Material, y: number, z = 0): Object3D[] => [-1, 1].flatMap((side) => [
  box(w, h, thick, material, 0, y, z + side * (d - thick) / 2), box(thick, h, d - 2 * thick, material, side * (w - thick) / 2, y, z),
])
/** It is hollow, and lined with cloth, for it stands open once somebody has looked into it. */
function chest(): Object3D {
  const [planks, planksAbove, cloth, gold] = [wood('#6b4423', 'x'), wood('#5d3a1d', 'x'), paint('#6e2430', { rough: 0.95, noise: 0.3, scale: 30 }), paint('#c08f35', { metal: 0.8, rough: 0.35 })]
  const half = (r: number, w: number) => new CylinderGeometry(r, r, w, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2)
  // The lid turns around its rear edge, if the chest is one that can be opened.
  const lid = swinging(group(
    mesh(half(0.24, 0.78), planksAbove, 0, 0.012, 0.24), ...frame(0.778, 0.012, 0.478, 0.035, planksAbove, 0.008, 0.24), mesh(inward(half(0.207, 0.71)), cloth, 0, 0.012, 0.24),
  ), 'x', -105)
  lid.position.set(0, 0.32, -0.24)
  return group(
    ...frame(0.78, 0.32, 0.48, 0.04, planks, 0.16), box(0.7, 0.03, 0.4, planks, 0, 0.015, 0),
    // The cloth lies on the bottom and goes halfway up the walls.
    box(0.7, 0.02, 0.4, cloth, 0, 0.05, 0), ...frame(0.7, 0.13, 0.4, 0.012, cloth, 0.115), lid,
    // The bands go around the outside, not across the opening.
    ...[-0.28, 0.28].flatMap((x) => [-1, 1].map((side) => box(0.06, 0.34, 0.03, gold, x, 0.17, side * 0.235))), box(0.12, 0.14, 0.03, gold, 0, 0.3, 0.25),
  )
}
function barrel(): Object3D {
  const result = group(mesh(new SphereGeometry(0.36, 18, 10).scale(1, 1.3, 1), oak(), 0, 0.42, 0))
  // The belly is cut flat by two lids.
  result.children[0]!.scale.y = 0.9
  for (const y of [0.2, 0.42, 0.64]) result.add(mesh(new TorusGeometry(y === 0.42 ? 0.362 : 0.325, 0.014, 6, 28).rotateX(Math.PI / 2), iron(), 0, y, 0))
  result.add(rod(0.23, 0.04, dark(), 0, 0.82, 0))
  return result
}
function tree(kind: 'oak' | 'pine' | 'dead'): Object3D {
  const next = sequence(kind.length * 991)
  const bark = soft(wood(kind === 'dead' ? '#5b5148' : '#4d3a28'))
  const result = group(rod(0.2, 2.2, bark, 0, 1.1, 0, 0.11))
  for (let i = 0; i < 5; i++) {
    const root = rod(0.09, 0.45, bark, Math.cos(i * 1.26) * 0.17, 0.08, Math.sin(i * 1.26) * 0.17, 0.03)
    root.rotation.set(Math.sin(i * 1.26) * 1.1, 0, -Math.cos(i * 1.26) * 1.1)
    result.add(root)
  }
  if (kind === 'pine') {
    for (let i = 0; i < 5; i++) result.add(mesh(new ConeGeometry(1.05 - i * 0.19, 1, 9).rotateY(i), soft(paint(i % 2 ? '#2c4a30' : '#35573a', { rough: 1, noise: 0.35, scale: 7 })), 0, 1.35 + i * 0.52, 0))
    return result
  }
  for (let i = 0; i < 7; i++) {
    const angle = i * 0.9 + next()
    const branch = new Group()
    branch.position.y = 1.3 + next() * 0.8
    branch.rotation.set(0.9 + next() * 0.3, angle, 0, 'YXZ')
    branch.add(rod(0.05, 0.9, bark, 0, 0.45, 0, 0.02))
    result.add(branch)
  }
  if (kind === 'oak') {
    for (let i = 0; i < 9; i++) {
      const angle = i * 2.4
      const r = i === 0 ? 0 : 0.55 + next() * 0.25
      const leaf = mesh(new IcosahedronGeometry(0.62 + next() * 0.2, 1), soft(paint(['#4a6b2c', '#587a35', '#3f5f2a'][i % 3]!, { rough: 1, noise: 0.4, scale: 6 })), Math.cos(angle) * r, 2.35 + next() * 0.75 + (i === 0 ? 0.35 : 0), Math.sin(angle) * r)
      leaf.rotation.set(next() * 3, next() * 3, 0)
      result.add(leaf)
    }
  }
  return result
}
function rubble(): Object3D {
  const next = sequence(77)
  const material = paint('#6b665f', { rough: 1, noise: 0.3, scale: 8 })
  const result = group()
  for (let i = 0; i < 9; i++) {
    const size = 0.05 + next() * 0.09
    const stone = mesh(new DodecahedronGeometry(size, 0), material, (next() - 0.5) * 0.8, size * 0.6, (next() - 0.5) * 0.8)
    stone.rotation.set(next() * 3, next() * 3, 0)
    result.add(stone)
  }
  return result
}

const RAW: PropAsset[] = [
  { id: 'prop.table', name: 'Long Table', group: 'prop', tags: ['furniture', 'wood'], height: 0.8, footprint: { blocks: 'movement', x: 0.95, y: 0.45 }, build() {
    const m = oak()
    return group(box(1.9, 0.07, 0.9, wood('#7a532f', 'x'), 0, 0.74, 0), ...[-1, 1].flatMap((x) => [box(0.09, 0.7, 0.7, m, x * 0.75, 0.36, 0)]), box(1.5, 0.08, 0.06, m, 0, 0.3, 0))
  } },
  { id: 'prop.round-table', name: 'Round Table', group: 'prop', tags: ['furniture', 'wood'], height: 0.8, footprint: { blocks: 'movement', x: 0.6, y: 0.6, round: true }, build: () => group(mesh(new CylinderGeometry(0.62, 0.6, 0.07, 28), oak(), 0, 0.74, 0), rod(0.09, 0.7, dark(), 0, 0.36, 0), rod(0.32, 0.06, dark(), 0, 0.03, 0)) },
  { id: 'prop.chair', name: 'Chair', group: 'prop', tags: ['furniture', 'wood'], height: 0.95, footprint: free, seats: [{ at: [0, 0.02], height: 2.3, facing: 0 }], build: () => chair('simple') },
  { id: 'prop.throne', name: 'Carved Chair', group: 'prop', tags: ['furniture', 'wood', 'noble'], height: 1.4, footprint: free, seats: [{ at: [0, 0.03], height: 2.5, facing: 0 }], build: () => chair('carved') },
  { id: 'prop.stool', name: 'Stool', group: 'prop', tags: ['furniture', 'wood'], height: 0.45, footprint: free, seats: [{ at: [0, 0], height: 2.2, facing: 0 }], build: () => chair('stool') },
  { id: 'prop.bench', name: 'Bench', group: 'prop', tags: ['furniture', 'wood'], height: 0.45, footprint: { blocks: 'none', x: 0.95, y: 0.18 }, seats: [-0.6, 0, 0.6].map((x) => ({ at: [x, 0] as const, height: 2.2, facing: 0 })), build: () => group(box(1.9, 0.06, 0.34, oak(), 0, 0.41, 0), ...[-0.78, 0.78].map((x) => box(0.07, 0.39, 0.28, dark(), x, 0.195, 0))) },
  { id: 'prop.barrel', name: 'Barrel', group: 'prop', tags: ['storage', 'wood'], height: 0.85, footprint: { blocks: 'movement', x: 0.45, y: 0.45, round: true }, build: barrel },
  { id: 'prop.crate', name: 'Crate', group: 'prop', tags: ['storage', 'wood'], height: 0.75, footprint: { blocks: 'movement', x: 0.42, y: 0.42 }, build() {
    const [plank, frame] = [wood('#7d5a36', 'x'), dark()]
    const result = group(box(0.72, 0.68, 0.72, plank, 0, 0.36, 0))
    for (const a of [-1, 1]) for (const b of [-1, 1]) result.add(box(0.08, 0.74, 0.08, frame, a * 0.35, 0.37, b * 0.35), box(0.78, 0.08, 0.08, frame, 0, 0.37 + a * 0.33, b * 0.35), box(0.08, 0.08, 0.78, frame, a * 0.35, 0.37 + b * 0.33, 0))
    return result
  } },
  { id: 'prop.chest', name: 'Chest', group: 'prop', tags: ['storage', 'wood'], height: 0.55, footprint: { blocks: 'movement', x: 0.42, y: 0.3 }, build: chest },
  { id: 'prop.pillar', name: 'Pillar', group: 'prop', tags: ['stone', 'ruin'], height: 2.4, footprint: { blocks: 'sight', x: 0.55, y: 0.55, round: true }, build() {
    const stone = () => soft(paint('#8a8378', { rough: 0.9, noise: 0.25, scale: 6 }))
    return group(mesh(new CylinderGeometry(0.34, 0.37, 2.1, 16), stone(), 0, 1.15, 0), box(0.95, 0.16, 0.95, stone(), 0, 0.08, 0), box(0.9, 0.18, 0.9, stone(), 0, 2.29, 0))
  } },
  { id: 'prop.rock', name: 'Rock', group: 'prop', tags: ['stone', 'nature'], height: 0.8, footprint: { blocks: 'movement', x: 0.55, y: 0.55, round: true }, build: () => group(mesh(new DodecahedronGeometry(0.58, 1).scale(1, 0.75, 0.9), paint('#77726a', { rough: 1, noise: 0.35, scale: 4 }), 0, 0.3, 0), mesh(new DodecahedronGeometry(0.28, 0), paint('#6a665f', { rough: 1 }), 0.45, 0.14, 0.25)) },
  { id: 'prop.rubble', name: 'Rubble', group: 'prop', tags: ['stone', 'ruin'], height: 0.2, footprint: { blocks: 'none', x: 0.45, y: 0.45 }, build: rubble },
  // Its arm points along the direction it looks in.
  { id: 'prop.catapult', name: 'Catapult', group: 'prop', tags: ['war', 'wood'], height: 1.5, footprint: { blocks: 'movement', x: 0.45, y: 0.9 }, build() {
    const [beam, plank, metal] = [dark(), oak(), iron()]
    const arm = group(rod(0.045, 1.5, plank, 0, 0.55, 0), mesh(new CylinderGeometry(0.17, 0.1, 0.12, 12), beam, 0, 1.33, 0), mesh(new DodecahedronGeometry(0.13, 0), paint('#77726a', { rough: 1 }), 0, 1.42, 0))
    arm.position.set(0, 0.42, 0.1)
    arm.rotation.x = -0.95
    const result = group(arm, box(0.86, 0.09, 0.09, beam, 0, 1.08, 0.35), rod(0.05, 0.8, metal, 0, 0.42, 0.1).rotateZ(Math.PI / 2))
    for (const x of [-1, 1]) {
      result.add(box(0.1, 0.12, 1.7, beam, x * 0.36, 0.26, 0), box(0.09, 0.9, 0.09, beam, x * 0.36, 0.68, 0.35))
      const strut = box(0.07, 0.95, 0.07, plank, x * 0.36, 0.66, 0.62)
      strut.rotation.x = -0.6
      result.add(strut)
      for (const z of [-0.6, 0.6]) result.add(mesh(new CylinderGeometry(0.2, 0.2, 0.07, 16).rotateZ(Math.PI / 2), plank, x * 0.45, 0.2, z), mesh(new CylinderGeometry(0.05, 0.05, 0.1, 8).rotateZ(Math.PI / 2), metal, x * 0.45, 0.2, z))
    }
    return result
  } },
  { id: 'prop.altar', name: 'Altar', group: 'prop', tags: ['stone', 'ritual'], height: 1, footprint: { blocks: 'movement', x: 0.75, y: 0.42 }, build() {
    const [stone, cloth] = [paint('#5b5660', { rough: 0.95, noise: 0.3, scale: 6 }), paint('#5c1522', { rough: 0.95 })]
    const candle = (x: number) => { const it = group(rod(0.035, 0.2, paint('#e9dcc0', { rough: 0.5 }), 0, 0.1, 0), flame(0.5, 0.22)[0]!); it.position.set(x, 0.96, -0.2); return it }
    return group(box(1.5, 0.14, 0.84, stone, 0, 0.07, 0), box(1.2, 0.66, 0.56, stone, 0, 0.47, 0), box(1.46, 0.13, 0.8, stone, 0, 0.87, 0), box(0.5, 0.015, 0.82, cloth, 0, 0.943, 0), box(0.5, 0.42, 0.015, cloth, 0, 0.73, 0.41),
      mesh(new CylinderGeometry(0.13, 0.07, 0.1, 14), paint('#c79a3a', { metal: 0.8, rough: 0.3 }), 0, 1, 0), candle(-0.55), candle(0.55))
  } },
  { id: 'light.standing', name: 'Standing Lamp', group: 'light', tags: ['furniture', 'fire'], height: 1.7, footprint: { blocks: 'none', x: 0.2, y: 0.2 }, lamp: { color: '#ffb163', intensity: 26, distance: 11, height: 1.85, flicker: 0.07 }, build() {
    const m = iron()
    const result = group(rod(0.03, 1.5, m, 0, 0.75, 0), rod(0.2, 0.05, m, 0, 0.03, 0), mesh(new CylinderGeometry(0.16, 0.07, 0.12, 12), m, 0, 1.52, 0))
    return result.add(...flame(1.4, 1.62))
  } },
  { id: 'light.brazier', name: 'Brazier', group: 'light', tags: ['fire', 'ritual'], height: 0.9, footprint: { blocks: 'movement', x: 0.42, y: 0.42, round: true }, lamp: { color: '#ff9a4a', intensity: 34, distance: 13, height: 1.25, flicker: 0.12 }, build() {
    const m = iron()
    const result = group(mesh(new CylinderGeometry(0.36, 0.2, 0.26, 14), m, 0, 0.62, 0), mesh(new CylinderGeometry(0.32, 0.32, 0.04, 14), paint('#ff7a2a', { glow: 3, noise: 0.6, scale: 20 }), 0, 0.74, 0))
    for (let i = 0; i < 3; i++) result.add(rod(0.03, 0.55, m, Math.cos(i * 2.1) * 0.2, 0.27, Math.sin(i * 2.1) * 0.2))
    return result.add(...flame(2.4, 0.86))
  } },
  { id: 'light.candles', name: 'Candles', group: 'light', tags: ['fire', 'ritual'], height: 0.35, footprint: { blocks: 'none', x: 0.2, y: 0.2 }, lamp: { color: '#ffc47d', intensity: 9, distance: 6, height: 0.7, flicker: 0.05 }, build() {
    const wax = paint('#e9dcc0', { rough: 0.5 })
    const result = group(rod(0.17, 0.02, iron(), 0, 0.01, 0))
    for (const [x, z, h] of [[0, 0, 0.26], [0.09, 0.05, 0.17], [-0.07, 0.08, 0.12]] as const) {
      const fire = group(...flame(0.45, h + 0.03))
      fire.position.set(x, 0, z)
      result.add(rod(0.033, h, wax, x, h / 2, z), fire)
    }
    return result
  } },
  { id: 'light.moonstone', name: 'Glowing Crystal', group: 'light', tags: ['stone', 'magic', 'nature'], height: 0.9, footprint: { blocks: 'movement', x: 0.4, y: 0.4, round: true }, lamp: { color: '#6fd0ff', intensity: 18, distance: 9, height: 0.95, flicker: 0.02 }, build() {
    const crystal = paint('#7fd8ff', { glow: 1.3, rough: 0.15, noise: 0.3, scale: 5 })
    const result = group(mesh(new DodecahedronGeometry(0.34, 0).scale(1, 0.4, 1), paint('#4a4d55', { rough: 1 }), 0, 0.08, 0))
    for (const [x, z, h, tilt] of [[0, 0, 0.8, 0.05], [0.16, 0.06, 0.5, 0.35], [-0.13, 0.1, 0.42, -0.4], [0.02, -0.16, 0.36, 0.1]] as const) {
      const spike = mesh(new ConeGeometry(0.09, h, 6), crystal, x, h / 2 + 0.05, z)
      spike.rotation.z = -tilt
      result.add(spike)
    }
    return result
  } },
  { id: 'tree.oak', name: 'Oak', group: 'tree', tags: ['nature'], height: 3.4, footprint: { blocks: 'movement', x: 0.45, y: 0.45, round: true }, build: () => tree('oak') },
  { id: 'tree.pine', name: 'Pine', group: 'tree', tags: ['nature'], height: 4, footprint: { blocks: 'movement', x: 0.45, y: 0.45, round: true }, build: () => tree('pine') },
  { id: 'tree.dead', name: 'Dead Tree', group: 'tree', tags: ['nature', 'ruin'], height: 2.6, footprint: { blocks: 'movement', x: 0.45, y: 0.45, round: true }, build: () => tree('dead') },
]
/** Each prop becomes one mesh per material. */
export const PROPS: PropAsset[] = RAW.map((asset) => ({ ...asset, build: () => mergeByMaterial(asset.build()) }))
