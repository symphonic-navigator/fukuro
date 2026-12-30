// What leads up and down: floors above the ground, bridges, stairs, ladders, hatches and levers.
import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, Mesh, SphereGeometry, type Material, type Object3D } from 'three/webgpu'
import { swinging, type DeckAsset, type PropAsset, type StairsAsset } from '@fukuro/render'
import { floorboards, flagstones, paint, stoneWall, wood } from './materials.ts'
import { mergeByMaterial } from './merge.ts'
import { soft } from './props.ts'

const group = (...parts: Object3D[]) => { const g = new Group(); if (parts.length > 0) g.add(...parts); return g }
const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: Material) => { const mesh = new Mesh(new BoxGeometry(w, h, d), material); mesh.position.set(x, y, z); return mesh }
const rod = (r: number, h: number, x: number, y: number, z: number, material: Material) => { const mesh = new Mesh(new CylinderGeometry(r, r, h, 10), material); mesh.position.set(x, y, z); return mesh }
const iron = () => paint('#30343a', { metal: 0.7, rough: 0.45 })

export const DECKS: DeckAsset[] = [
  {
    id: 'deck.planks', name: 'Planks', group: 'deck', surface: 'boards',
    build([w, d], thickness, below) {
      const [boards, beam] = [soft(floorboards()), soft(wood('#4a2f1c', 'y'))]
      const result = group(box(w, thickness, d, 0, -thickness / 2, 0, boards))
      for (const z of [-1, 1]) result.add(box(w, 0.16, 0.12, 0, -thickness - 0.08, z * (d / 2 - 0.12), beam))
      // Posts at the corners, so that a bridge does not float.
      if (below > 0.8) for (const x of [-1, 1]) for (const z of [-1, 1]) result.add(box(0.14, below - thickness, 0.14, x * (w / 2 - 0.12), -(below + thickness) / 2, z * (d / 2 - 0.12), beam))
      return mergeByMaterial(result)
    },
  },
  { id: 'deck.stone', name: 'Stone Floor', group: 'deck', surface: 'stone', build: ([w, d], thickness) => group(box(w, thickness, d, 0, -thickness / 2, 0, soft(flagstones()))) },
]

/** Steps as one body: seen from the side a saw, closed at the back. */
function steps(length: number, width: number, rise: number): BufferGeometry {
  const count = Math.max(1, Math.round(rise / 0.14))
  const [positions, normals]: [number[], number[]] = [[], []]
  const quad = (corners: [number, number, number][], normal: [number, number, number]) => {
    for (const i of [0, 1, 2, 0, 2, 3]) { positions.push(...corners[i]!); normals.push(...normal) }
  }
  const [z0, z1] = [-width / 2, width / 2]
  for (let i = 0; i < count; i++) {
    const [x0, x1] = [-length / 2 + (length * i) / count, -length / 2 + (length * (i + 1)) / count]
    const [low, high] = [(rise * i) / count, (rise * (i + 1)) / count]
    // The upper side lies in the middle of the slope the figures walk on.
    const top = (low + high) / 2
    const before = i === 0 ? 0 : low - rise / count / 2
    const floor = Math.max(0, low - 0.3)
    quad([[x0, before, z1], [x0, top, z1], [x0, top, z0], [x0, before, z0]], [-1, 0, 0])
    quad([[x0, top, z1], [x1, top, z1], [x1, top, z0], [x0, top, z0]], [0, 1, 0])
    quad([[x0, floor, z1], [x1, floor, z1], [x1, top, z1], [x0, top, z1]], [0, 0, 1])
    quad([[x1, floor, z0], [x0, floor, z0], [x0, top, z0], [x1, top, z0]], [0, 0, -1])
    quad([[x0, floor, z0], [x1, floor, z0], [x1, floor, z1], [x0, floor, z1]], [0, -1, 0])
  }
  quad([[length / 2, Math.max(0, rise - 0.35), z0], [length / 2, rise, z0], [length / 2, rise, z1], [length / 2, Math.max(0, rise - 0.35), z1]], [1, 0, 0])
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3)).setAttribute('normal', new Float32BufferAttribute(normals, 3))
}
const flight = (material: () => Material) => (length: number, width: number, rise: number): Object3D => group(new Mesh(steps(length, width, rise), material()))
export const STAIRS: StairsAsset[] = [
  { id: 'stairs.stone', name: 'Stone Stairs', group: 'stairs', surface: 'stone', build: flight(() => soft(stoneWall())) },
  { id: 'stairs.wood', name: 'Wooden Stairs', group: 'stairs', surface: 'boards', build: flight(() => soft(wood('#6f4a2a', 'x'))) },
  {
    id: 'stairs.ladder', name: 'Ladder', group: 'stairs', surface: 'boards',
    build(_length, width, rise) {
      const oak = soft(wood('#7a5433'))
      const result = group()
      for (const z of [-1, 1]) result.add(rod(0.04, rise + 0.5, 0, (rise + 0.5) / 2, z * (width / 2), oak))
      for (let y = 0.2; y < rise + 0.4; y += 0.28) result.add(box(0.05, 0.05, width, 0, y, 0, oak))
      return mergeByMaterial(result)
    },
  },
  {
    id: 'stairs.rope', name: 'Rope', group: 'stairs', surface: 'none',
    build(_length, _width, rise) {
      const hemp = soft(paint('#a58a5c', { rough: 1, noise: 0.4, scale: 14 }))
      const result = group(rod(0.03, rise, 0, rise / 2, 0, hemp))
      for (let y = 0.4; y < rise; y += 0.5) { const knot = new Mesh(new SphereGeometry(0.06, 8, 6), hemp); knot.position.y = y; result.add(knot) }
      return mergeByMaterial(result)
    },
  },
]

export const THINGS: PropAsset[] = [
  {
    id: 'door.hatch', name: 'Trapdoor', group: 'thing', footprint: { blocks: 'none', x: 0.5, y: 0.5 }, height: 0.06,
    build() {
      // One square wide. It turns around its far edge, and its frame stays.
      const lid = group(box(0.94, 0.06, 0.94, 0, 0, 0.47, wood('#5d3d22', 'x')), box(0.9, 0.02, 0.08, 0, 0.035, 0.25, iron()), box(0.9, 0.02, 0.08, 0, 0.035, 0.7, iron()), box(0.14, 0.03, 0.05, 0, 0.045, 0.85, iron()))
      const hinge = swinging(mergeByMaterial(lid), 'x', -112)
      hinge.position.set(0, 0.01, -0.47)
      const frame = wood('#3c2613', 'x')
      return group(hinge, mergeByMaterial(group(box(1, 0.05, 0.05, 0, 0, -0.5, frame), box(1, 0.05, 0.05, 0, 0, 0.5, frame), box(0.05, 0.05, 1, -0.5, 0, 0, frame), box(0.05, 0.05, 1, 0.5, 0, 0, frame))))
    },
  },
  {
    id: 'prop.lever', name: 'Lever', group: 'thing', footprint: { blocks: 'none', x: 0.2, y: 0.2 }, height: 0.8,
    build() {
      const handle = swinging(mergeByMaterial(group(rod(0.03, 0.62, 0, 0.31, 0, iron()), rod(0.055, 0.16, 0, 0.6, 0, wood('#7a2f22')))), 'x', 38, -38)
      handle.position.y = 0.14
      return group(mergeByMaterial(group(box(0.34, 0.16, 0.44, 0, 0.08, 0, stoneWall()), box(0.12, 0.05, 0.36, 0, 0.17, 0, iron()))), handle)
    },
  },
]
