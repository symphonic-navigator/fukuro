// Surfaces painted by shaders: no textures, everything is worked out from positions.
import { Color, MeshStandardNodeMaterial, type Node } from 'three/webgpu'
import { dissolving, landGlow, landGlowFrom } from '@fukuro/render'
import { abs, attribute, cross, dFdx, dFdy, dot, float, floor, fract, hash, max, min, mix, mx_fractal_noise_float, mx_noise_float, normalLocal, normalView, normalWorld, normalWorldGeometry, normalize, positionGeometry, positionLocal, positionView, positionWorld, select, sign, smoothstep, uniform, vec2, vec3 } from 'three/tsl'

type F = Node<'float'>
type V2 = Node<'vec2'>
/** Colors are uniforms, so that materials of one kind share a single shader. */
const rgb = (color: string) => uniform(new Color(color)) as unknown as Node<'vec3'>
const kept = new Map<string, MeshStandardNodeMaterial>()
/** The same wishes give the same material. It is never thrown away. */
function keep(key: string, build: () => MeshStandardNodeMaterial): MeshStandardNodeMaterial {
  const old = kept.get(key)
  if (old) return old
  const material = build()
  material.userData['shared'] = true
  kept.set(key, material)
  return material
}
export interface Paint { color: string; rough: number; metal: number; glow: number; noise: number; scale: number }
/** A different number for each cell. */
const random = (cell: V2, salt = 0): F => hash(floor(cell.x).mul(157.3).add(floor(cell.y).mul(311.7)).add(salt * 17 + 5000)) as F

/** Tilts the surface along a height field, worked out from its change between pixels. */
export function bumped(height: F, strength: number) {
  const [dx, dy, n] = [dFdx(positionView), dFdy(positionView), normalView]
  const [r1, r2] = [cross(dy, n), cross(n, dx)]
  const det = dot(dx, r1)
  const slope = r1.mul(dFdx(height)).add(r2.mul(dFdy(height))).mul(sign(det)).mul(strength)
  return normalize(n.mul(abs(det)).sub(slope))
}
/** Blocks in rows, every second row shifted. Gives the height (0 in the gaps) and a random number per block. */
function blocks(at: V2, width: number, height: number, gap: number, shift = 0.5): { solid: F; id: F } {
  const row = floor(at.y.div(height))
  const cell = vec2(at.x.div(width).add(row.mul(shift).add(hash(row.add(300)).mul(0.25))), at.y.div(height)) as V2
  const inside = fract(cell)
  const edge = min(min(inside.x, float(1).sub(inside.x)).mul(width), min(inside.y, float(1).sub(inside.y)).mul(height))
  return { solid: smoothstep(gap * 0.4, gap, edge) as F, id: random(cell) }
}
/** Coordinates on the sides of a box: along the wall and up. */
const onWall = (): V2 => vec2(select(abs(normalLocal.x).greaterThan(0.5), positionLocal.z.add(37), positionLocal.x), positionLocal.y) as V2

export function stoneWall(): MeshStandardNodeMaterial {
  const { solid, id } = blocks(onWall(), 0.62, 0.34, 0.035)
  const grain = mx_fractal_noise_float(positionLocal.mul(5), 3) as F
  const material = new MeshStandardNodeMaterial({ roughness: 0.92 })
  const stone = mix(rgb('#6d6a66'), rgb('#8e877b'), id).mul(grain.mul(0.35).add(0.95))
  const damp = smoothstep(0.7, 0, positionLocal.y.add(grain.mul(0.4)))
  material.colorNode = mix(rgb('#2d2b2a'), mix(stone, rgb('#4b5442'), damp.mul(0.45)), solid)
  material.normalNode = bumped(solid.mul(0.03).add(grain.mul(0.012)) as F, 1)
  return material
}
export function brickWall(): MeshStandardNodeMaterial {
  const { solid, id } = blocks(onWall(), 0.3, 0.115, 0.014)
  const grain = mx_fractal_noise_float(positionLocal.mul(9), 2) as F
  const material = new MeshStandardNodeMaterial({ roughness: 0.88 })
  material.colorNode = mix(rgb('#8d857a'), mix(rgb('#7a3a2a'), rgb('#a5583c'), id).mul(grain.mul(0.3).add(0.95)), solid)
  material.normalNode = bumped(solid.mul(0.012).add(grain.mul(0.005)) as F, 1)
  return material
}
export function plaster(): MeshStandardNodeMaterial {
  const grain = mx_fractal_noise_float(positionLocal.mul(2.2), 4) as F
  const material = new MeshStandardNodeMaterial({ roughness: 0.95 })
  const dirt = smoothstep(0.55, 0, positionLocal.y.add(grain.mul(0.35)))
  material.colorNode = mix(rgb('#cbbd9f').mul(grain.mul(0.18).add(0.97)), rgb('#6f6250'), dirt.mul(0.7))
  material.normalNode = bumped(grain.mul(0.02) as F, 1)
  return material
}
export function wood(color = '#6a4629', along: 'x' | 'y' | 'z' = 'y'): MeshStandardNodeMaterial {
  return keep(`wood ${color} ${along}`, () => {
  const p = positionLocal
  const [a, b, c] = along === 'x' ? [p.y, p.z, p.x] : along === 'y' ? [p.x, p.z, p.y] : [p.x, p.y, p.z]
  const grain = mx_noise_float(vec3(a.mul(26), b.mul(26), c.mul(1.8))) as F
  const material = new MeshStandardNodeMaterial({ roughness: 0.75 })
  material.colorNode = rgb(color).mul(grain.mul(0.4).add(0.95))
  material.normalNode = bumped(grain.mul(0.006) as F, 1)
  material.userData['paint'] = { color, rough: 0.75, metal: 0, glow: 0, noise: 0.3, scale: 24 } satisfies Paint
  return material
  })
}
export function flagstones(): MeshStandardNodeMaterial {
  const at = positionWorld.xz as V2
  const { solid, id } = blocks(at, 1.1, 0.8, 0.045, 0.37)
  const grain = mx_fractal_noise_float(positionWorld.mul(2.6), 4) as F
  const material = new MeshStandardNodeMaterial()
  material.colorNode = mix(rgb('#252321'), mix(rgb('#57534e'), rgb('#77706a'), id).mul(grain.mul(0.4).add(0.95)), solid)
  // Worn stones shine a little, some more than others.
  material.roughnessNode = mix(float(0.95), mix(float(0.42), float(0.8), id).add(grain.mul(0.25)), solid)
  material.normalNode = bumped(solid.mul(0.022).add(grain.mul(0.012)).add(id.mul(0.004)) as F, 1)
  return material
}
export function floorboards(): MeshStandardNodeMaterial {
  const at = positionWorld.xz as V2
  const { solid, id } = blocks(at, 3.4, 0.26, 0.012, 0.31)
  const grain = mx_noise_float(vec3(at.x.mul(1.4), at.y.mul(22), id.mul(40))) as F
  const material = new MeshStandardNodeMaterial()
  material.colorNode = mix(rgb('#1c120a'), mix(rgb('#6b4526'), rgb('#8f6239'), id).mul(grain.mul(0.35).add(0.95)), solid)
  material.roughnessNode = float(0.6).add(grain.mul(0.2))
  material.normalNode = bumped(solid.mul(0.01).add(grain.mul(0.004)) as F, 1)
  return material
}
export function meadow(): MeshStandardNodeMaterial {
  const at = positionWorld
  const large = mx_fractal_noise_float(at.mul(0.28), 3) as F
  const small = mx_fractal_noise_float(at.mul(6), 3) as F
  const earth = smoothstep(0.12, 0.42, large.add(small.mul(0.25)))
  const material = new MeshStandardNodeMaterial({ roughness: 1 })
  const grass = mix(rgb('#3e5a26'), rgb('#6a8238'), small.mul(0.5).add(0.5))
  // Slopes are darker and barer, so that one sees from above where it goes up.
  const slope = smoothstep(0.985, 0.72, normalWorldGeometry.y) as F
  const turf = mix(grass, rgb('#6b5438').mul(small.mul(0.3).add(1)), max(earth, slope.mul(small.mul(0.6).add(0.55)).clamp(0, 1)))
  material.colorNode = turf.mul(slope.mul(-0.28).add(1))
  material.normalNode = bumped(small.mul(0.05) as F, 1)
  return material
}
/** Bare rock in layers, for cliffs and for ground on which nothing grows. */
export function rock(): MeshStandardNodeMaterial {
  const at = positionWorld
  const large = mx_fractal_noise_float(at.mul(0.55), 4) as F
  const small = mx_fractal_noise_float(at.mul(3.4), 3) as F
  // The layers lie almost level, and lean a little here and there.
  const layer = mx_noise_float(vec3(at.x.mul(0.25), at.y.mul(4.5).add(large.mul(1.6)), at.z.mul(0.25))) as F
  const crack = smoothstep(0.0, 0.14, abs(layer)) as F
  const material = new MeshStandardNodeMaterial({ roughness: 0.96 })
  const stone = mix(rgb('#5d574e'), rgb('#8b8375'), large.mul(0.6).add(layer.mul(0.35)).add(0.5).clamp(0, 1))
  material.colorNode = mix(rgb('#2f2b27'), stone.mul(small.mul(0.35).add(0.98)), crack.mul(0.65).add(0.35))
  material.normalNode = bumped(large.mul(0.12).add(small.mul(0.045)).add(crack.mul(0.03)) as F, 1)
  return material
}
/** One color with a little life in it: skin, cloth, leather, painted metal. */
export function paint(color: string, options: Partial<Omit<Paint, 'color'>> = {}): MeshStandardNodeMaterial {
  const { rough = 0.8, metal = 0, glow = 0, noise = 0.18, scale = 14 } = options
  return keep(`paint ${color} ${rough} ${metal} ${glow} ${noise} ${scale}`, () => {
    const material = new MeshStandardNodeMaterial({ roughness: rough, metalness: metal })
    const grain = mx_noise_float(positionLocal.mul(uniform(scale))) as F
    material.colorNode = rgb(color).mul(grain.mul(uniform(noise)).add(1))
    material.emissiveNode = rgb(color).mul(uniform(glow))
    material.userData['paint'] = { color, rough, metal, glow, noise, scale } satisfies Paint
    return material
  })
}
/** The one material of all figures: what differs is written on their vertices. */
export function figurePaint(ghost: boolean): MeshStandardNodeMaterial {
  return keep(`figure ${ghost}`, () => {
    const material = new MeshStandardNodeMaterial({ side: 2 })
    const color = attribute<'vec3'>('tint', 'vec3')
    const surface = attribute<'vec4'>('surface', 'vec4')
    const grain = mx_noise_float(positionGeometry.mul(attribute<'float'>('grain', 'float'))) as F
    material.colorNode = color.mul(grain.mul(surface.w).add(1))
    material.roughnessNode = surface.x
    material.metalnessNode = surface.y
    // A bright edge lifts the figures off a dark floor, like the light on a painted miniature.
    const rim = float(1).sub(abs(dot(normalView, normalize(positionView)))).pow(2.5)
    material.emissiveNode = color.mul(surface.z.add(0.05)).add(color.add(0.12).mul(rim).mul(0.3))
      .add(color.mul(landGlow).mul(max(dot(normalWorld, landGlowFrom), 0).mul(0.8).add(0.2)))
    if (ghost) {
      const edge = float(1).sub(abs(dot(normalView, normalize(positionView)))).pow(1.5)
      material.transparent = true
      material.opacityNode = max(max(edge.mul(0.9), 0.35).mul(smoothstep(0.02, 0.5, positionWorld.y)), surface.z.min(1))
      return material
    }
    return dissolving(material)
  })
}
