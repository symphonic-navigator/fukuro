// How the cave looks: wet rock, glowing fungi, wood and water.
import { Color, DataTexture, DataUtils, DoubleSide, HalfFloatType, LinearFilter, MeshBasicNodeMaterial, MeshStandardNodeMaterial, RGBAFormat, Vector3, type Node, type Object3D } from 'three/webgpu'
import {
  abs, attribute, bool, cameraPosition, cameraViewMatrix, cameraWorldMatrix, cos, dot, exp, float, frontFacing, length, max, min, mix, normalize, normalWorldGeometry, positionWorld, pow, reflector, screenUV, select, sin, smoothstep,
  sqrt, texture, time, uniform, vec2, vec3, vec4, viewportSharedTexture,
} from 'three/tsl'
import type { Glow } from './geometry.ts'
import { ground, inCave, METERS, SIZE, toMeters } from './shape.ts'
import { caveTextures } from './textures.ts'

type F = Node<'float'>
type V2 = Node<'vec2'>
type V3 = Node<'vec3'>
type V4 = Node<'vec4'>
/** Position in meters around the middle of the cave. */
const here = positionWorld.sub(vec3(SIZE[0] / 2, 0, SIZE[1] / 2)).mul(METERS) as V3
/** True while the reflection is drawn: its camera is under water. */
const mirrored = cameraPosition.y.lessThan(0)
/** Walls that face the camera are lowered. In the reflection the cave is whole. */
const toCamera = normalize((cameraWorldMatrix as unknown as { element(i: number): V4 }).element(2).xz) as V2
const facing = dot(normalize(here.xz), toCamera).mul(smoothstep(8, 15, length(here.xz))) as F
const ragged = sin(here.x.mul(0.9)).mul(0.25).add(sin(here.z.mul(1.3).add(1)).mul(0.25)).add(sin(here.x.mul(2.7).add(here.z.mul(2.1))).mul(0.12))
const cutAt = select(mirrored, float(1e4), mix(8.6, 1.7, smoothstep(0, 0.6, facing)).add(ragged)) as F

/** A texture seen from three sides. Gives height and variation, and the slope in the world. */
function threeSided(map: DataTexture, p: V3, w: V3): { level: V2; slope: V3 } {
  const [a, b, c] = [texture(map, p.zy), texture(map, p.xz), texture(map, p.xy)] as [V4, V4, V4]
  const [sa, sb, sc] = [a.xy.mul(2).sub(1), b.xy.mul(2).sub(1), c.xy.mul(2).sub(1)]
  return {
    level: a.zw.mul(w.x).add(b.zw.mul(w.y)).add(c.zw.mul(w.z)) as V2,
    slope: vec3(0, sa.y, sa.x).mul(w.x).add(vec3(sb.x, 0, sb.y).mul(w.y)).add(vec3(sc.x, sc.y, 0).mul(w.z)) as V3,
  }
}
/** Moving bright nets: strong under water, a shimmer on the walls above it. */
function caustics(n: V3): F {
  const map = caveTextures().water
  const at = here.xz.mul(0.16).add(n.xz.mul(here.y).mul(0.12))
  const t = time.mul(0.016)
  const net = min(texture(map, at.add(vec2(t, t.mul(0.7)))).a, texture(map, at.mul(1.13).add(vec2(t.mul(-0.8), t)).add(0.4)).a)
  const above = float(1).sub(smoothstep(0, 5, here.y)).mul(0.55).mul(float(1).sub(smoothstep(0.5, 0.9, n.y)))
  return net.mul(select(here.y.lessThan(0), float(1), above)) as F
}
/** Light that was baked onto the corners, bent by the relief. */
const baked = (n: V3, plain: V3): V3 => {
  const toward = normalize(attribute<'vec3'>('toward', 'vec3'))
  return attribute<'vec3'>('glow', 'vec3').mul(max(dot(n, toward), 0).add(0.12).div(max(dot(plain, toward), 0.2).add(0.12)).min(2.2)) as V3
}

export function rockMaterial(options: { fine: boolean; hollow: boolean }): MeshStandardNodeMaterial {
  const { rock, gravel } = caveTextures()
  const plain = normalWorldGeometry.mul(select(frontFacing, float(1), float(-1))) as V3
  const powers = pow(abs(plain), vec3(5))
  const w = powers.div(powers.x.add(powers.y).add(powers.z)) as V3
  const large = threeSided(rock, here.mul(0.13) as V3, w)
  const small = options.fine ? threeSided(rock, here.mul(0.47).add(0.3) as V3, w) : { level: large.level.yx as V2, slope: vec3(0) as V3 }
  const floor = texture(gravel, here.xz.mul(0.21)) as V4
  const [height, tone] = [large.level.x, large.level.y]
  const flat = smoothstep(0.62, 0.9, plain.y.add(height.sub(0.5).mul(0.5))) as F
  const stone = mix(vec3(0.045, 0.042, 0.047), vec3(0.30, 0.275, 0.265), smoothstep(0.2, 1.05, height.mul(0.75).add(small.level.x.mul(0.35)))).mul(mix(vec3(0.78, 0.86, 1), vec3(1.22, 1.05, 0.86), tone))
  const earth = mix(vec3(0.05, 0.045, 0.042), vec3(0.27, 0.25, 0.225), smoothstep(0.2, 0.85, floor.z)).mul(floor.w.mul(0.5).add(0.72))
  const wet = float(1).sub(smoothstep(0.05, 0.75, here.y.add(floor.z.sub(0.5).mul(0.5)).add(height.sub(0.5).mul(0.4)))) as F
  const puddle = flat.mul(float(1).sub(smoothstep(0.27, 0.4, floor.z.add(small.level.y.sub(0.5).mul(0.35))))).mul(float(1).sub(wet)) as F
  const relief = mix(large.slope.mul(1.25).add(small.slope.mul(0.6)), vec3(floor.x.mul(2).sub(1), 0, floor.y.mul(2).sub(1)).mul(1.3), flat)
  const n = normalize(plain.add(relief.mul(float(1).sub(wet.mul(0.55))).mul(float(1).sub(puddle.mul(0.93))))) as V3
  const rough = mix(mix(mix(mix(float(0.82), float(0.46), small.level.y), float(0.9), flat), float(0.33), wet), float(0.07), puddle)
  // The cut edge fades to black, and so does everything high up in the reflection.
  const edge = select(mirrored, mix(float(1), float(0.3), smoothstep(4, 9.5, here.y)), float(1).sub(smoothstep(cutAt.sub(mix(float(0.7), float(5.5), smoothstep(3, 8.5, cutAt))), cutAt.sub(0.1), here.y)))
  const seen = options.hollow ? edge.mul(select(frontFacing, float(1), float(0))) : edge
  const net = caustics(plain)
  const color = stone.mul(float(1).sub(flat)).add(earth.mul(flat)).mul(mix(float(1), float(0.42), max(wet, puddle))).mul(seen)

  const material = new MeshStandardNodeMaterial({ side: options.hollow ? DoubleSide : 0 })
  material.colorNode = color.mul(net.mul(5).add(1))
  material.roughnessNode = rough
  material.normalNode = cameraViewMatrix.transformDirection(n)
  material.emissiveNode = color.mul(baked(n, plain)).mul(net.mul(5).add(1)).add(color.mul(net).mul(vec3(0.10, 0.42, 0.6)))
  material.maskNode = here.y.lessThan(cutAt)
  material.maskShadowNode = bool(true)
  return material
}
export function woodMaterial(): MeshStandardNodeMaterial {
  const { rock } = caveTextures()
  const plain = normalWorldGeometry.mul(select(frontFacing, float(1), float(-1))) as V3
  const grain = texture(rock, vec2(here.x.add(here.y).mul(0.6), here.z.mul(0.6)))
  const wet = float(1).sub(smoothstep(0, 0.35, here.y))
  const color = attribute<'vec3'>('color', 'vec3').mul(grain.z.mul(0.9).add(0.45)).mul(mix(float(1), float(0.5), wet))
  const material = new MeshStandardNodeMaterial({ side: DoubleSide })
  material.colorNode = color
  material.roughnessNode = mix(float(0.8), float(0.3), wet)
  material.emissiveNode = color.mul(baked(plain, plain))
  return material
}
export function glowMaterial(): MeshBasicNodeMaterial {
  const { rock, water } = caveTextures()
  const n = normalWorldGeometry
  const rim = pow(float(1).sub(abs(dot(n, normalize(cameraPosition.sub(positionWorld))))), 2)
  const at = here.xz.mul(0.2).add(vec2(here.y.mul(0.13), here.y.mul(0.17)))
  const breath = sin(time.mul(0.7).add(here.x.mul(0.8)).add(here.z.mul(0.6))).mul(0.14).add(0.86)
  const level = texture(rock, at.mul(1.4)).b.mul(0.34).add(texture(water, at).a.mul(0.55)).add(rim.mul(0.4)).add(0.1)
  const material = new MeshBasicNodeMaterial({ side: DoubleSide })
  material.colorNode = attribute<'vec3'>('color', 'vec3').mul(level).mul(breath).mul(smoothstep(-0.9, 0.5, n.y).mul(0.5).add(0.5)).mul(select(mirrored, float(1), float(1).sub(smoothstep(cutAt.sub(0.9), cutAt, here.y))))
  material.maskNode = here.y.lessThan(cutAt)
  return material
}

/** Depth of the lake bed, for the color of the water. Outside the cave there is none. */
function bedMap(): DataTexture {
  const [w, h] = [SIZE[0] * 6, SIZE[1] * 6]
  const data = new Uint16Array(w * h * 4)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const [x, z] = toMeters((i + 0.5) / 6, (j + 0.5) / 6)
    data.fill(DataUtils.toHalfFloat(inCave(x, z, -1) ? ground(x, z) : 0.5), (j * w + i) * 4, (j * w + i) * 4 + 4)
  }
  const map = new DataTexture(data, w, h, RGBAFormat, HalfFloatType)
  map.minFilter = map.magFilter = LinearFilter
  map.needsUpdate = true
  return map
}
export const FIRES = 3
export const DRIPS = 5
export interface Water {
  material: MeshBasicNodeMaterial
  /** Has to lie on the water: the reflection is taken from there. */
  mirror: Object3D
  /** Lamps of the scene: place in meters, and light. */
  fires: { at: Vector3; light: Color }[]
  /** Rings on the water: place, and seconds since the drop fell. */
  drips: Vector3[]
  /** The picture may be moved aside to make room for panels; the reflection has to move the other way. */
  aside: { value: number }
}
export function waterMaterial(glows: Glow[], options: { mirror: number; samples: number }): Water {
  const map = caveTextures().water
  const p = here.xz
  // Long swell.
  let slope = vec2(0) as V2
  for (const [dx, dz, k, a, speed] of [[0.8, 0.6, 1.1, 0.016, 1.1], [-0.5, 0.86, 1.9, 0.009, 1.6], [0.2, -0.98, 2.9, 0.0055, 2.1], [-0.93, -0.36, 4.3, 0.0032, 2.7]] as const) {
    const phase = p.x.mul(dx).add(p.y.mul(dz)).mul(k).add(time.mul(speed)).add(sin(p.y.mul(0.31 * dx).sub(p.x.mul(0.27 * dz))).mul(1.3))
    slope = slope.add(vec2(dx, dz).mul(cos(phase).mul(k * a))) as V2
  }
  const chop = (at: V2) => texture(map, at).xy.mul(2).sub(1)
  const small = chop(p.mul(0.11).add(vec2(time.mul(0.011), time.mul(0.007))) as V2).mul(0.075).add(chop(p.yx.mul(0.27).add(vec2(time.mul(-0.017), time.mul(0.013))) as V2).yx.mul(0.055)).add(chop(p.mul(0.7).add(vec2(time.mul(0.02), time.mul(-0.03))) as V2).mul(0.022))
  const bed = texture(bedMap(), positionWorld.xz.div(vec2(...SIZE))).x
  const deep = max(bed.negate(), 0) as F
  slope = slope.mul(1.1).sub(small).mul(mix(float(0.45), float(1), smoothstep(0, 0.6, deep))) as V2
  // Rings where drops fell.
  const drips = Array.from({ length: DRIPS }, () => new Vector3(0, 0, 99))
  for (const drip of drips) {
    const d = uniform(drip)
    const away = p.sub(d.xy)
    const far = max(length(away), 0.05)
    const front = far.sub(d.z.mul(1.1))
    slope = slope.add(away.div(far).mul(sin(front.mul(9)).mul(exp(front.mul(front).mul(-2.2))).mul(exp(d.z.mul(-0.75))).mul(0.16))) as V2
  }
  const n = normalize(vec3(slope.x.negate(), 1, slope.y.negate())) as V3
  const view = normalize(cameraPosition.sub(positionWorld)) as V3

  let ambient = vec3(0) as V3
  let shine = vec3(0) as V3
  const lit = (at: V3, light: V3) => {
    const to = at.sub(here)
    const d2 = dot(to, to)
    ambient = ambient.add(light.div(d2.add(3))) as V3
    const nh = max(dot(n, normalize(to.div(sqrt(d2)).add(view))), 0)
    shine = shine.add(light.mul(pow(nh, 900).mul(5).add(pow(nh, 140).mul(0.32))).div(d2.add(6))) as V3
  }
  for (const { at, color, power } of glows) lit(vec3(at.x, at.y, at.z) as V3, vec3(color.r, color.g, color.b).mul(power) as V3)
  const fires = Array.from({ length: FIRES }, () => ({ at: new Vector3(0, 5, 0), light: new Color(0, 0, 0) }))
  for (const fire of fires) lit(uniform(fire.at) as unknown as V3, uniform(fire.light) as unknown as V3)

  // What lies under the surface, bent and swallowed with depth.
  const bent = cameraViewMatrix.transformDirection(vec3(n.x, 0, n.z)).xy.mul(0.05).mul(min(deep, 1))
  const through = deep.div(max(view.y, 0.3)).add(deep)
  const clear = exp(vec3(0.95, 0.40, 0.33).mul(through.negate()))
  const under = (viewportSharedTexture(screenUV.add(bent.mul(vec2(1, -1)))) as unknown as V4).rgb.mul(clear).add(ambient.mul(vec3(0.012, 0.042, 0.050)).add(vec3(0.0006, 0.0022, 0.0032)).mul(clear.oneMinus()))

  const aside = uniform(0)
  const mirror = reflector({ resolutionScale: options.mirror, bounces: false, generateMipmaps: true, samples: options.samples })
  mirror.target.rotateX(-Math.PI / 2)
  ;(mirror as unknown as { biasNode: F }).biasNode = float(1.5)
  const wavy = cameraViewMatrix.transformDirection(vec3(n.x, 0, n.z)).xy.mul(vec2(-1, 1)).mul(float(3.7).div(max(length(cameraPosition.sub(positionWorld)), 8)))
  ;(mirror as unknown as { uvNode: V2 }).uvNode = (mirror as unknown as { uvNode: V2 }).uvNode.add(vec2(aside, 0)).add(wavy) as V2
  const fresnel = pow(float(1).sub(max(dot(n, view), 0)), 3.2).mul(0.79).add(0.21).min(1)
  // A thin bright line where the water laps at the shore.
  const lap = sin(time.mul(0.9).add(p.x.mul(0.8)).add(p.y.mul(1.1))).mul(0.03).add(0.055)
  const foam = float(1).sub(smoothstep(lap.mul(0.35), lap, deep)).mul(smoothstep(0, 0.012, deep)).mul(texture(map, p.mul(0.9).add(time.mul(0.02))).a).mul(0.07)

  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
  material.colorNode = vec4(under.mul(fresnel.oneMinus()).add((mirror as unknown as V4).rgb.mul(1.55).mul(fresnel)).add(shine.mul(0.4)).add(ambient.mul(foam)), smoothstep(0, 0.03, deep))
  return { material, mirror: mirror.target, fires, drips, aside: aside as unknown as { value: number } }
}
