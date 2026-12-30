// Walls, doors and floors.
import { BoxGeometry, Group, Mesh, MeshStandardNodeMaterial, type Material, type Object3D } from 'three/webgpu'
import { cuttable, swinging, type FloorAsset, type WallAsset } from '@fukuro/render'
import { brickWall, flagstones, floorboards, meadow, rock, paint, plaster, stoneWall, wood } from './materials.ts'

const HEIGHT = 2.4
const solid = { blocks: 'sight', x: 0, y: 0 } as const
/** A box that stands on the ground, plus a lid that the stage lowers to where the wall is cut. */
function block(length: number, height: number, thickness: number, material: Material, lid = '#3a3835', x = 0): Object3D[] {
  const wall = new Mesh(new BoxGeometry(length, height, thickness).translate(x, height / 2, 0), material)
  const cap = new Mesh(new BoxGeometry(length, 0.02, thickness).translate(x, 0, 0), paint(lid, { rough: 1 }))
  cap.userData['cap'] = true
  cap.position.y = height
  return [wall, cap]
}
const group = (...parts: Object3D[]) => { const g = new Group(); if (parts.length > 0) g.add(...parts); return g }
const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: Material) => new Mesh(new BoxGeometry(w, h, d).translate(x, y, z), material)

export const WALLS: WallAsset[] = [
  { id: 'wall.stone', name: 'Stone Wall', group: 'wall', footprint: solid, build: (l, t) => group(...block(l, HEIGHT, t, cuttable(stoneWall()))) },
  { id: 'wall.brick', name: 'Brick Wall', group: 'wall', footprint: solid, build: (l, t) => group(...block(l, HEIGHT, t, cuttable(brickWall()), '#4b2a20')) },
  {
    id: 'wall.timber', name: 'Timbered Wall', group: 'wall', footprint: solid,
    build(l, t) {
      const beam = cuttable(wood('#4a2f1c', 'y').clone() as MeshStandardNodeMaterial)
      const rail = cuttable(wood('#4a2f1c', 'x').clone() as MeshStandardNodeMaterial)
      const result = group(...block(l, HEIGHT, t * 0.86, cuttable(plaster()), '#8a7a60'))
      const count = Math.max(1, Math.round(l / 1.6))
      for (let i = 0; i <= count; i++) result.add(box(0.16, HEIGHT, t, -l / 2 + 0.08 + ((l - 0.16) * i) / count, HEIGHT / 2, 0, beam))
      for (const y of [0.09, 1.25, HEIGHT - 0.09]) result.add(box(l, 0.16, t * 0.96, 0, y, 0, rail))
      return result
    },
  },
  {
    id: 'wall.palisade', name: 'Low Stone Fence', group: 'wall', footprint: { blocks: 'movement', x: 0, y: 0 },
    build: (l, t) => group(...block(l, 0.75, t * 0.7, cuttable(stoneWall()), '#5f5b55')),
  },
  {
    id: 'door.arch', name: 'Archway', group: 'door', footprint: { blocks: 'none', x: 0, y: 0 },
    build(l, t) {
      const material = cuttable(stoneWall())
      const post = Math.min(0.22, l * 0.12)
      const result = group(...block(post, HEIGHT, t, material, undefined, -l / 2 + post / 2), ...block(post, HEIGHT, t, material, undefined, l / 2 - post / 2))
      result.add(box(l, 0.4, t, 0, HEIGHT - 0.2, 0, material))
      return result
    },
  },
  {
    id: 'door.oak', name: 'Oak Door', group: 'door', footprint: solid,
    build(l, t) {
      const [oak, iron] = [cuttable(wood('#6d4524').clone() as MeshStandardNodeMaterial), cuttable(paint('#2f3338', { metal: 0.6, rough: 0.45 }).clone() as MeshStandardNodeMaterial)]
      const [wide, post] = [l - 0.2, wood('#43290f').clone() as MeshStandardNodeMaterial]
      // The leaf turns around its left edge; the posts stay.
      const leaf = swinging(group(...block(wide, HEIGHT, t * 0.3, oak, '#3f2814', wide / 2)), 'y', 100)
      for (const y of [0.45, 1.75]) leaf.add(box(l * 0.86, 0.1, t * 0.36, wide / 2, y, 0, iron))
      leaf.add(box(0.07, 0.2, t * 0.55, wide * 0.88, 1.05, 0, iron))
      leaf.position.x = -wide / 2
      const result = group(leaf)
      for (const x of [-l / 2 + 0.09, l / 2 - 0.09]) result.add(box(0.18, HEIGHT, t, x, HEIGHT / 2, 0, cuttable(post)))
      return result
    },
  },
]
export const FLOORS: FloorAsset[] = [
  { id: 'floor.flagstones', name: 'Flagstones', group: 'floor', surface: 'stone', build: flagstones },
  { id: 'floor.boards', name: 'Floorboards', group: 'floor', surface: 'boards', build: floorboards },
  { id: 'floor.meadow', name: 'Meadow', group: 'floor', surface: 'grass', build: meadow },
  { id: 'floor.rock', name: 'Bare rock', group: 'floor', cliffs: true, surface: 'stone', build: rock },
]
