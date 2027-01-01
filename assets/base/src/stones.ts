// Stones to put down, each one worked out from a few numbers: @fukuro/render/land, stone().
import { random, stoneGeometry, type StoneLook } from '@fukuro/render/land'
import { type PropAsset, tinted } from '@fukuro/render'
import { attribute, float, mix, mx_fractal_noise_float, mx_noise_float, positionGeometry } from 'three/tsl'
import { Group, Matrix4, Mesh, MeshStandardNodeMaterial, type Node } from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { bumped } from './materials.ts'

let skin: MeshStandardNodeMaterial | null = null
/** One material for all stones: what differs is written on their corners. */
function stoneSkin(): MeshStandardNodeMaterial {
  if (skin) return skin
  const [color, shine, moss] = [attribute<'vec3'>('color', 'vec3'), attribute<'float'>('shine', 'float'), attribute<'float'>('moss', 'float')]
  const rough = mx_fractal_noise_float(positionGeometry.mul(7), 3) as Node<'float'>
  const grain = mix(rough, mx_noise_float(positionGeometry.mul(24)), moss.mul(0.7)) as Node<'float'>
  skin = new MeshStandardNodeMaterial()
  skin.colorNode = color.mul(grain.mul(0.4).add(1)).mul(tinted)
  skin.roughnessNode = float(1).sub(shine.mul(0.62)).add(grain.mul(0.12)).clamp(0.2, 1)
  skin.normalNode = bumped(grain.mul(0.014) as Node<'float'>, 1)
  skin.userData['shared'] = true
  return skin
}
/** One stone of a thing. `at`: where it lies, in squares from the middle. `up`: how far above the ground. */
export interface LaidStone extends StoneLook { at?: readonly [number, number]; up?: number }
export interface StoneProp { id: string; name: string; tags?: readonly string[]; stones: readonly LaidStone[]; /** What it is in the way of. Without it, what stands higher than a knee is in the way. */ blocks?: 'none' | 'movement' | 'sight' }
/** A stone, or a few that lie together, as a thing for the list of the Studio. */
export function stoneProp({ id, name, tags = [], stones, blocks }: StoneProp): PropAsset {
  const height = Math.max(...stones.map((it) => (it.up ?? 0) + it.size * (it.tall ?? 0.8)))
  // Only what one would stumble over is in the way, not the chips around it.
  const large = stones.filter((it) => it.size * (it.tall ?? 0.8) > 0.3)
  const reach = Math.max(...(large.length > 0 ? large : stones).map((it) => Math.hypot(...(it.at ?? [0, 0])) + it.size))
  return {
    id, name, group: 'prop', tags: [...new Set(['stone', 'nature', ...tags])], height, tints: true,
    footprint: { blocks: blocks ?? (large.length > 0 ? 'movement' : 'none'), x: reach * 0.92, y: reach * 0.92, round: true },
    build() {
      const shapes = stones.map((it) => stoneGeometry(it).applyMatrix4(new Matrix4().setPosition(it.at?.[0] ?? 0, it.up ?? 0, it.at?.[1] ?? 0)))
      const all = mergeGeometries(shapes)!
      for (const it of shapes) it.dispose()
      return new Group().add(new Mesh(all, stoneSkin()))
    },
  }
}
/** Smaller ones around a place, each time the same. */
const chips = (count: number, near: number, far: number, look: Partial<StoneLook>, seed = 1): LaidStone[] => {
  const next = random(seed)
  return Array.from({ length: count }, (_, i) => {
    const [a, out, lot] = [((i + next() * 0.8) / count) * 6.283, near + (far - near) * Math.sqrt(next()), next()]
    return { tall: 0.5 + 0.4 * next(), ...look, seed: seed * 50 + i, size: (look.size ?? 0.12) * (0.5 + lot * 0.9), at: [Math.cos(a) * out, Math.sin(a) * out] }
  })
}
export const STONES: PropAsset[] = [
  { id: 'prop.rock', name: 'Rock', stones: [{ seed: 3, size: 0.56, tall: 1.3, wear: 0.25, moss: 0.15, at: [-0.02, 0] }, ...chips(4, 0.5, 0.68, { wear: 0.2 }, 3)] },
  { id: 'prop.rubble', name: 'Rubble', tags: ['ruin'], stones: [...chips(16, 0.05, 0.5, { kind: 'hewn', wear: 0.2, size: 0.13 }, 7)] },
  { id: 'prop.boulder', name: 'Mossy Boulder', tags: ['forest'], stones: [{ seed: 11, size: 1.1, tall: 1.05, wear: 0.45, moss: 0.6 }, { seed: 12, size: 0.42, tall: 0.8, wear: 0.4, moss: 0.5, at: [1.02, 0.55] }, ...chips(7, 1.1, 1.45, { wear: 0.4, moss: 0.3 }, 11)] },
  { id: 'prop.slate', name: 'Slabs of Slate', tags: ['cave'], stones: [{ kind: 'slate', seed: 21, size: 0.8, tall: 0.42, wear: 0.05 }, { kind: 'slate', seed: 22, size: 0.6, tall: 0.45, wear: 0.05, at: [0.12, -0.08], up: 0.27 }, { kind: 'slate', seed: 23, size: 0.4, tall: 0.4, wear: 0.05, at: [-0.7, 0.45] }, ...chips(7, 0.7, 1, { kind: 'slate', wear: 0.05, tall: 0.35 }, 21)] },
  { id: 'prop.sandstone', name: 'Sandstone', tags: ['desert'], stones: [{ kind: 'sandstone', seed: 31, size: 0.85, tall: 0.95, wear: 0.6 }, { kind: 'sandstone', seed: 33, size: 0.4, tall: 0.7, wear: 0.6, at: [0.75, 0.5] }, ...chips(6, 0.8, 1.15, { kind: 'sandstone', wear: 0.6 }, 31)] },
  { id: 'prop.limestone', name: 'Limestone', tags: ['cave'], stones: [{ kind: 'limestone', seed: 41, size: 0.75, tall: 1, wear: 0.5 }, ...chips(6, 0.7, 1, { kind: 'limestone', wear: 0.5 }, 41)] },
  { id: 'prop.basalt', name: 'Columns of Basalt', tags: ['cave', 'fire'], stones: ([[0, 0, 4.4], [0.52, 0.12, 2.6], [-0.3, 0.44, 3.2], [-0.42, -0.34, 1.9], [0.22, -0.5, 1.3], [0.24, 0.6, 1.1]] as const).map(([x, y, tall], i) => ({ kind: 'basalt' as const, seed: 50 + i, size: 0.31, tall, wear: 0.05, detail: 8, at: [x, y] as const })) },
  { id: 'prop.pebbles', name: 'Pebbles', tags: ['beach'], stones: [...chips(9, 0.05, 0.6, { wear: 1, tall: 0.6, size: 0.09 }, 61), ...chips(7, 0.05, 0.6, { kind: 'slate', wear: 1, tall: 0.5, size: 0.08 }, 62), ...chips(5, 0.1, 0.55, { kind: 'limestone', wear: 1, tall: 0.6, size: 0.1 }, 63)] },
].map((it) => stoneProp(it as StoneProp))
