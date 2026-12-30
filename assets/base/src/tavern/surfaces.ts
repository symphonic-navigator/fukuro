// How the tavern looks. All steady light is worked out beforehand, so that a weak graphics chip only has to add it up:
// what remains to be done in a picture is the flicker, the gloss, and the long shadows that people throw away from the fire.
import { AdditiveBlending, Color, DataTexture, DataUtils, DoubleSide, HalfFloatType, LinearFilter, MeshBasicNodeMaterial, RGBAFormat, SpriteNodeMaterial, InstancedBufferAttribute, Sprite, Vector4, type Node } from 'three/webgpu'
import { attribute, cameraPosition, float, frontFacing, hash as noiseOf, instancedBufferAttribute, instanceIndex, int, length, max, mix, normalize, normalWorldGeometry, positionWorld, pow, reflect, select, sin, smoothstep, texture, time, uniform, uv, vec2, vec3, dot } from 'three/tsl'
import { CarriedGlow } from '@fukuro/render/land'
import { caveTextures } from '../cave/textures.ts'
import { floorLight } from './light.ts'
import { HEARTH, LIGHTS, MOON, SIZE, WINDOWS } from './shape.ts'
import { tavernTextures } from './textures.ts'

type F = Node<'float'>
type V2 = Node<'vec2'>
type V3 = Node<'vec3'>
type V4 = Node<'vec4'>
/** Colors of the four kinds of light. */
export const TINT = { fire: new Color(1, 0.36, 0.09), candle: new Color(1, 0.56, 0.2), moon: new Color(0.3, 0.48, 1), open: new Color(0.125, 0.098, 0.105) }
export const LEVEL = { fire: 1.25, candle: 1.55, moon: 1.5, open: 1 }

/** What changes from picture to picture. */
export class Mood {
  /** How bright fire and candles are right now, around 1. */
  readonly fire = uniform(1)
  readonly candle = uniform(1)
  /** Height at which each wall is cut: north, east, south, west. */
  readonly cuts = uniform(new Vector4(9, 9, 9, 9))
  /** Who stands in the light of the fire: place and height. */
  readonly people: { at: Vector4; node: V4 }[]
  /** The light somebody carries. */
  readonly carried = new CarriedGlow()
  constructor(people: number) {
    this.people = Array.from({ length: people }, () => { const at = new Vector4(0, 0, 0, 0); return { at, node: uniform(at) as unknown as V4 } })
  }
}
const vec = (c: Color, level = 1) => vec3(c.r * level, c.g * level, c.b * level) as unknown as V3
let floorMap: DataTexture | null = null
function mapOfFloor(): DataTexture {
  if (floorMap) return floorMap
  const { data, width, height } = floorLight()
  floorMap = new DataTexture(Uint16Array.from(data, (value) => DataUtils.toHalfFloat(value)), width, height, RGBAFormat, HalfFloatType)
  floorMap.minFilter = floorMap.magFilter = LinearFilter
  floorMap.needsUpdate = true
  return floorMap
}
const flame = LIGHTS.find((light) => light.glow === 'fire')!.at
/** Long soft shadows on the floor, away from the fire. Each is worked out from the line between this place and the flame. */
function shadows(mood: Mood): F {
  const from = vec2(flame[0], flame[2])
  const here = positionWorld.xz as V2
  const way = from.sub(here)
  const far = max(length(way), 0.01)
  let light = float(1) as F
  for (const { node } of mood.people) {
    const to = node.xy.sub(here)
    const along = dot(to, way).div(far)
    const beside = length(to.sub(way.mul(along.div(far))))
    // The higher the line runs above the feet, the less is in its way; the further off, the softer.
    const rise = along.div(far).mul(flame[1])
    const soft = along.mul(0.14).add(0.07)
    const width = float(0.2)
    const hit = smoothstep(width.add(soft), width.sub(soft.mul(0.7)), beside).mul(smoothstep(0.02, 0.2, along)).mul(smoothstep(node.z, node.z.mul(0.7), rise)).mul(smoothstep(far, far.sub(0.3), along))
    const foot = smoothstep(0.62, 0.2, length(to)).mul(0.45)
    light = light.mul(float(1).sub(max(hit.mul(0.8), foot).mul(node.w))) as F
  }
  return light
}
const kind = () => attribute<'vec3'>('kind', 'vec3')
/** Is this part of a wall that is not cut off here? */
function standing(mood: Mood): Node<'bool'> {
  const side = kind().z
  const { cuts } = mood
  const top = select(side.lessThan(0.5), float(99), select(side.lessThan(1.5), cuts.x, select(side.lessThan(2.5), cuts.y, select(side.lessThan(3.5), cuts.z, cuts.w))))
  return positionWorld.y.lessThan(top) as unknown as Node<'bool'>
}
export function roomMaterial(mood: Mood, options: { floor?: boolean; cut?: boolean; gloss: boolean }): MeshBasicNodeMaterial {
  const k = kind()
  const tile = texture(tavernTextures(), uv()).depth(int(k.x.add(0.5))) as unknown as V4
  const n = normalWorldGeometry as unknown as V3
  const base = attribute<'vec3'>('color', 'vec3').mul(tile.z.mul(1.25).add(0.22)).mul(mix(vec3(0.84, 0.9, 0.98), vec3(1.16, 1.08, 0.98), tile.w)) as V3
  const lit = (options.floor ? texture(mapOfFloor(), positionWorld.xz.div(vec2(...SIZE))) : attribute<'vec4'>('light', 'vec4')) as unknown as V4
  // The relief catches the light of the fire from its side.
  const toward = vec3(...flame).sub(positionWorld)
  const catching = options.floor ? tile.x.sub(0.5).mul(normalize(toward.xz).x).add(tile.y.sub(0.5).mul(normalize(toward.xz).y)).mul(1.1).add(1) : tile.x.add(tile.y).sub(1).mul(0.5).add(1)
  const open = lit.w.mul(0.85).add(0.15)
  const shade = options.floor ? shadows(mood) : float(1)
  const fire = lit.x.mul(mood.fire).mul(LEVEL.fire).mul(shade).mul(catching)
  const candles = lit.y.mul(mood.candle).mul(LEVEL.candle).mul(options.floor ? shade.mul(0.35).add(0.65) : 1).mul(catching.mul(0.5).add(0.5))
  // The room throws back what it gets, and the more so the more of it can be seen.
  let light = vec(TINT.fire).mul(fire.add(lit.x.mul(0.1).mul(open))).add(vec(TINT.candle).mul(candles)).add(vec(TINT.moon, LEVEL.moon).mul(lit.z)).mul(open.mul(0.55).add(0.45)) as V3
  light = light.add(vec(TINT.open, LEVEL.open).mul(open).mul(n.y.mul(0.3).add(0.85))).add(mood.carried.on(positionWorld as unknown as V3, n).mul(1.1)) as V3
  let color = base.mul(light) as V3
  if (options.gloss) {
    const view = normalize(cameraPosition.sub(positionWorld))
    const bent = reflect(view.negate(), normalize(n.add(vec3(tile.x.sub(0.5), 0, tile.y.sub(0.5)).mul(0.35))))
    const sharp = k.y.mul(70).add(6)
    let shine = vec(TINT.fire).mul(pow(max(dot(bent, normalize(toward)), 0), sharp)).mul(lit.x).mul(mood.fire).mul(shade).mul(2.4) as V3
    // Of the candles only what is close: they stand on the bar and hang over it.
    for (const at of [LIGHTS[1]!, LIGHTS[7]!, LIGHTS[6]!]) shine = shine.add(vec(TINT.candle).mul(pow(max(dot(bent, normalize(vec3(...at.at).sub(positionWorld))), 0), sharp)).mul(lit.y).mul(1.3)) as V3
    // At flat angles even wood shows a little of the windows.
    shine = shine.add(vec(TINT.moon).mul(pow(float(1).sub(max(dot(view, n), 0)), 4)).mul(0.05).mul(open)) as V3
    color = color.add(shine.mul(k.y).mul(k.y.mul(1.4).add(0.3)).mul(tile.z.mul(0.8).add(0.3))) as V3
  }
  const material = new MeshBasicNodeMaterial()
  material.colorNode = color
  if (options.cut) {
    material.side = DoubleSide
    // Where a wall is cut one looks into it.
    material.colorNode = select(frontFacing, color, vec3(0.006, 0.004, 0.003))
    material.maskNode = standing(mood)
  }
  return material
}
/** Windows, lanterns and embers. */
export function brightMaterial(mood: Mood): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide })
  const warm = attribute<'vec3'>('color', 'vec3')
  const breath = sin(time.mul(1.7).add(positionWorld.x.mul(23)).add(positionWorld.z.mul(31))).mul(0.25).add(0.85)
  material.colorNode = warm.mul(select(warm.x.greaterThan(warm.z), breath.mul(mood.fire), float(1)))
  material.maskNode = standing(mood)
  return material
}

const additive = { transparent: true, depthWrite: false, blending: AdditiveBlending } as const
const instanced = (list: number[], size: 3 | 4) => instancedBufferAttribute(new InstancedBufferAttribute(new Float32Array(list), size), size === 3 ? 'vec3' : 'vec4')
/** A sprite at many places, drawn at once. */
function many(material: SpriteNodeMaterial, count: number): Sprite {
  const sprite = new Sprite(material)
  sprite.count = count
  sprite.frustumCulled = false
  sprite.renderOrder = 4
  return sprite
}
/** The fire in the hearth: tongues of flame that lick upward and tear off. */
export function fireSprite(mood: Mood): Sprite {
  const places = [[0, 0.44, 0, 1.15], [-0.24, 0.32, 0.08, 0.85], [0.23, 0.35, 0.05, 0.92], [0.05, 0.28, 0.16, 0.75], [-0.1, 0.38, -0.12, 1]] as const
  const material = new SpriteNodeMaterial(additive)
  const at = instanced(places.flatMap(([x, y, z, s]) => [HEARTH.fire[0] + x, HEARTH.bed + y * s, HEARTH.fire[1] + z, s]), 4) as unknown as V4
  material.positionNode = at.xyz
  material.scaleNode = vec2(0.62, 0.98).mul(at.w)
  const p = uv()
  const seed = float(instanceIndex).mul(0.37)
  const noise = caveTextures().water
  const rising = texture(noise, vec2(p.x.mul(0.16).add(seed), p.y.mul(0.13).sub(time.mul(0.33)).add(seed))).x.add(texture(noise, vec2(p.x.mul(0.3).add(seed.mul(3)), p.y.mul(0.2).sub(time.mul(0.52)))).y).sub(1)
  const x = p.x.sub(0.5).add(rising.mul(p.y).mul(0.75))
  const wide = pow(float(1).sub(p.y), 0.75).mul(smoothstep(-0.12, 0.2, p.y)).mul(0.36)
  const body = smoothstep(wide, wide.mul(0.25), x.abs()).mul(smoothstep(0, 0.12, p.y)).mul(smoothstep(1, 0.55, p.y.add(rising.mul(0.4))))
  const heat = body.mul(float(1.25).sub(p.y))
  material.colorNode = vec3(heat.mul(2.6), pow(heat, 1.9).mul(1.25), pow(heat, 4).mul(0.4)).mul(body).mul(mood.fire).mul(1.1)
  return many(material, places.length)
}
/** One small flame per candle. */
export function candleSprites(places: [number, number, number][]): Sprite {
  const material = new SpriteNodeMaterial(additive)
  const seed = float(instanceIndex).mul(1.93)
  material.positionNode = instanced(places.flat(), 3) as unknown as V3
  material.scaleNode = vec2(0.11, 0.16)
  const p = uv().sub(vec2(0.5, 0.3))
  const lean = sin(time.mul(3.1).add(seed)).mul(0.1).add(sin(time.mul(7.7).add(seed.mul(3))).mul(0.05))
  const x = p.x.sub(p.y.mul(lean))
  const wide = select(p.y.greaterThan(0), float(0.17).mul(float(1).sub(p.y.div(0.62)).max(0)), float(0.17).mul(float(1).add(p.y.div(0.2)).max(0)))
  const body = smoothstep(wide, wide.mul(0.3), x.abs()).mul(smoothstep(0.6, 0.5, p.y)).mul(smoothstep(-0.2, -0.12, p.y))
  material.colorNode = vec3(3, 1.7, 0.6).mul(body).add(vec3(0.05, 0.12, 0.5).mul(smoothstep(0.05, -0.12, p.y)).mul(body))
  return many(material, places.length)
}
/** The soft light around each flame, as smoke and dust make it. */
export function haloSprites(mood: Mood, small = false): Sprite {
  const material = new SpriteNodeMaterial(additive)
  const list = LIGHTS.flatMap(({ at, power, glow }) => [...at, (glow === 'fire' ? 3.4 : 1.15 + power * 0.35) * (small ? 0.8 : 1)])
  const at = instanced(list, 4) as unknown as V4
  material.positionNode = at.xyz
  material.scaleNode = at.w as unknown as V2
  const soft = float(1).sub(length(uv().sub(0.5)).mul(2)).clamp(0, 1)
  const first = instanceIndex.equal(0)
  material.colorNode = select(first, vec(TINT.fire, 0.16).mul(mood.fire), vec(TINT.candle, 0.15).mul(mood.candle)).mul(pow(soft, 2.6))
  material.depthTest = false
  return many(material, LIGHTS.length)
}
/** Sparks above the fire. */
export function sparkSprites(count: number): Sprite {
  const material = new SpriteNodeMaterial(additive)
  const [a, b, c] = [noiseOf(instanceIndex), noiseOf(instanceIndex.add(91)), noiseOf(instanceIndex.add(517))]
  const life = time.mul(b.mul(0.25).add(0.22)).add(a).fract()
  material.positionNode = vec3(
    a.sub(0.5).mul(0.7).add(HEARTH.fire[0]).add(sin(life.mul(9).add(c.mul(6))).mul(0.09)), life.mul(b.mul(0.7).add(0.7)).add(HEARTH.bed + 0.15), c.sub(0.5).mul(0.35).add(HEARTH.fire[1] + 0.1).add(life.mul(0.25)))
  material.scaleNode = float(0.03).mul(float(1).sub(life))
  material.colorNode = vec3(3.4, 1.1, 0.2).mul(smoothstep(0.5, 0.1, length(uv().sub(0.5)))).mul(float(1).sub(life))
  return many(material, count)
}
/** Dust that floats in the moonlight. */
export function dustSprites(count: number): Sprite {
  const material = new SpriteNodeMaterial(additive)
  const [a, b, c, d] = [0, 131, 523, 907].map((salt) => noiseOf(instanceIndex.add(salt)))
  const pane = select(d!.lessThan(0.45), vec2(WINDOWS[0]!.x[0], WINDOWS[0]!.x[1]), vec2(WINDOWS[1]!.x[0], WINDOWS[1]!.x[1]))
  const deep = a!.mul(3.1)
  const drift = (speed: number, salt: F) => sin(time.mul(speed).add(salt.mul(40))).mul(0.16)
  material.positionNode = vec3(mix(pane.x, pane.y, b!).add(deep.mul(MOON[0] / MOON[2])).add(drift(0.21, c!)), c!.mul(0.9).add(1.1).add(deep.mul(MOON[1] / MOON[2])).add(drift(0.17, b!)).max(0.05), deep.add(1).add(drift(0.13, a!)))
  material.scaleNode = float(0.022)
  material.colorNode = vec3(0.5, 0.65, 1).mul(smoothstep(0.5, 0, length(uv().sub(0.5)))).mul(sin(time.mul(0.7).add(a!.mul(60))).mul(0.35).add(0.5))
  return many(material, count)
}
/** Shafts of moonlight, from each window to the floor. */
export function shaftMaterial(mood: Mood): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ ...additive, side: DoubleSide })
  const at = uv()
  const stripes = smoothstep(0.03, 0.12, at.x.mul(3).fract()).mul(smoothstep(0.97, 0.88, at.x.mul(3).fract()))
  const dust = texture(caveTextures().water, vec2(at.x.mul(0.2).add(time.mul(0.004)), at.y.mul(0.25))).z
  material.colorNode = vec(TINT.moon, 0.075).mul(stripes.mul(0.6).add(0.4)).mul(float(1).sub(at.y)).mul(dust.add(0.35)).mul(smoothstep(0.4, 2, mood.cuts.x))
  return material
}
