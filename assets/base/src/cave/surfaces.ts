// How the cave looks: wet rock, glowing fungi, wood and water.
import { BackSide, Color, CustomBlending, DataTexture, DataUtils, DoubleSide, HalfFloatType, LinearFilter, MeshBasicNodeMaterial, MeshStandardNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, RGBAFormat, Vector3, type Node, type Object3D, type RenderTarget } from 'three/webgpu'
import {
  abs, attribute, bool, cameraPosition, cameraViewMatrix, cameraWorldMatrix, cos, dot, exp, float, frontFacing, length, max, min, mix, normalize, normalWorldGeometry, positionWorld, pow, reflector, screenUV, select, sin, smoothstep,
  sqrt, texture, time, uniform, vec2, vec3, vec4, viewportSharedTexture,
} from 'three/tsl'
import { BED, FLAT, type Frame, type Glow, type Part } from './geometry.ts'
import { CUT, ground, inCave, METERS, RAGGED, SIZE, toMeters } from './shape.ts'
import { caveTextures } from './textures.ts'

type F = Node<'float'>
type V2 = Node<'vec2'>
type V3 = Node<'vec3'>
type V4 = Node<'vec4'>
/** Position in meters around the middle of the cave. */
/** How far a wave bends the reflection, as a share of the picture, one square away from the camera. */
export const BENT = 3.7
const here = positionWorld.sub(vec3(SIZE[0] / 2, 0, SIZE[1] / 2)).mul(METERS) as V3
/** True while the reflection is drawn: its camera is under water. */
const mirrored = cameraPosition.y.lessThan(0)
/** Walls that face the camera are lowered, as in `cutHeight`. In the reflection the cave is whole. */
const toCamera = normalize((cameraWorldMatrix as unknown as { element(i: number): V4 }).element(2).xz) as V2
const facing = dot(normalize(here.xz), toCamera).mul(smoothstep(CUT.from, CUT.to, length(here.xz))) as F
const ragged = RAGGED.map(([a, b, by, level]) => sin(here.x.mul(a).add(here.z.mul(b)).add(by)).mul(level)).reduce((sum, wave) => sum.add(wave))
const cutAt = select(mirrored, float(1e4), mix(CUT.high, CUT.low, smoothstep(0, CUT.turn, facing)).add(ragged)) as F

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
/** What water swallows on the way down and back up again. */
const swallow = (deep: F, steep: F): V3 => exp(vec3(0.95, 0.40, 0.33).mul(deep.div(max(steep, 0.3)).add(deep)).negate()) as V3
/** For the cheap water, which cannot look at the picture below it: things under the surface carry its color themselves. */
const soaked = swallow(max(here.y.negate(), 0) as F, normalize(cameraPosition.sub(positionWorld)).y as F)
/** Leaves out the reflected surroundings. Their light becomes one number per direction. */
function plainLight(material: MeshStandardNodeMaterial): void {
  Object.assign(material, { setupEnvironment: () => null })
}
const surroundings = (n: V3): V3 => mix(vec3(0.028, 0.034, 0.05), vec3(0.085, 0.1, 0.15), n.y.mul(0.5).add(0.5)) as V3
/** Light that was baked onto the corners, bent by the relief. */
const baked = (n: V3, plain: V3): V3 => {
  const toward = normalize(attribute<'vec3'>('toward', 'vec3'))
  return attribute<'vec3'>('glow', 'vec3').mul(max(dot(n, toward), 0).add(0.12).div(max(dot(plain, toward), 0.2).add(0.12)).min(2.2)) as V3
}

/** One look, computed only as far as the part needs it. `lean` is for weak graphics chips. */
export function rockMaterial(options: { fine: boolean; hollow: boolean; lean: boolean; part?: Part }): MeshStandardNodeMaterial {
  const { lean, part = 'rock' } = options
  const { rock, gravel } = caveTextures()
  const plain = normalWorldGeometry as unknown as V3
  const floor = texture(gravel, here.xz.mul(0.21)) as V4
  const earth = mix(vec3(0.05, 0.045, 0.042), vec3(0.27, 0.25, 0.225), smoothstep(0.2, 0.85, floor.z)).mul(floor.w.mul(0.5).add(0.72)) as V3
  const wetness = (extra: F) => float(1).sub(smoothstep(0.05, 0.75, here.y.add(floor.z.sub(0.5).mul(0.5)).add(extra))) as F
  const pebbled = vec3(floor.x.mul(2).sub(1), 0, floor.y.mul(2).sub(1)).mul(1.3) as V3
  const pools = float(1).sub(smoothstep(0.27, 0.4, floor.z.add(floor.w.sub(0.5).mul(0.35)))) as F
  let [flat, wet, base, relief, dry] = [float(1) as F, wetness(float(0)), earth, pebbled, float(0.9) as F]
  if (part === 'rock') {
    const powers = pow(abs(plain), vec3(5))
    const w = powers.div(powers.x.add(powers.y).add(powers.z)) as V3
    const large = threeSided(rock, here.mul(0.13) as V3, w)
    const small = options.fine ? threeSided(rock, here.mul(0.47).add(0.3) as V3, w) : { level: large.level.yx as V2, slope: vec3(0) as V3 }
    const [height, tone] = [large.level.x, large.level.y]
    const lying = max(smoothstep(0.62, 0.9, plain.y.add(height.sub(0.5).mul(0.5))), smoothstep(FLAT - 0.07, FLAT, plain.y))
    // Stones keep their own face under water, the ground turns to gravel.
    flat = (options.hollow ? max(lying, float(1).sub(smoothstep(BED, 0.05, here.y))) : lying) as F
    const stone = mix(vec3(0.045, 0.042, 0.047), vec3(0.30, 0.275, 0.265), smoothstep(0.2, 1.05, height.mul(0.75).add(small.level.x.mul(0.35)))).mul(mix(vec3(0.78, 0.86, 1), vec3(1.22, 1.05, 0.86), tone))
    wet = wetness(height.sub(0.5).mul(0.4).mul(flat.oneMinus()) as F)
    base = mix(stone, earth, flat) as V3
    relief = mix(large.slope.mul(1.25).add(small.slope.mul(0.6)), pebbled, flat) as V3
    dry = mix(mix(float(0.82), float(0.46), small.level.y), float(0.9), flat) as F
  }
  const puddle = flat.mul(pools).mul(wet.oneMinus()) as F
  const n = normalize(plain.add(relief.mul(float(1).sub(wet.mul(0.55))).mul(float(1).sub(puddle.mul(0.93))))) as V3
  const rough = mix(mix(dry, float(0.33), wet), float(0.07), puddle)
  // The cut edge fades to black, and so does everything high up in the reflection.
  const edge = select(mirrored, mix(float(1), float(0.3), smoothstep(4, 9.5, here.y)), float(1).sub(smoothstep(cutAt.sub(mix(float(0.7), float(5.5), smoothstep(3, 8.5, cutAt))), cutAt.sub(0.1), here.y)))
  let color = base.mul(mix(float(1), float(0.42), max(wet, puddle))).mul(edge) as V3
  if (lean) color = color.mul(soaked) as V3

  const material = new MeshStandardNodeMaterial()
  // The dry floor is out of reach for the nets of light; on weak chips so are the walls.
  const net = part === 'floor' || (lean && part === 'rock') ? null : caustics(plain)
  const bright = net ? net.mul(5).add(1) : float(1)
  material.colorNode = color.mul(bright)
  material.roughnessNode = rough
  material.normalNode = cameraViewMatrix.transformDirection(n)
  let glow = color.mul(baked(n, plain)).mul(bright)
  if (net) glow = glow.add(color.mul(net).mul(vec3(0.10, 0.42, 0.6)))
  if (lean) {
    plainLight(material)
    glow = glow.add(color.mul(surroundings(n)))
  }
  material.emissiveNode = glow
  // Without holes the chip can skip what is hidden. Only what reaches up to the cut needs them.
  if (part === 'rock') {
    material.maskNode = here.y.lessThan(cutAt)
    material.maskShadowNode = bool(true)
  }
  return material
}
/** The outside of the cave: nearly black, with the faint blue that the rock has where no light falls. Drawn on its own, because the chip would work out all of the rock for it, only to throw that away. */
export function outsideMaterial(): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ color: 0x090a18, side: BackSide })
  material.maskNode = here.y.lessThan(cutAt)
  return material
}
export function woodMaterial(lean: boolean): MeshStandardNodeMaterial {
  const { rock } = caveTextures()
  const plain = normalWorldGeometry.mul(select(frontFacing, float(1), float(-1))) as V3
  const grain = texture(rock, vec2(here.x.add(here.y).mul(0.6), here.z.mul(0.6)))
  const wet = float(1).sub(smoothstep(0, 0.35, here.y))
  let color = attribute<'vec3'>('color', 'vec3').mul(grain.z.mul(0.9).add(0.45)).mul(mix(float(1), float(0.5), wet)) as V3
  if (lean) color = color.mul(soaked) as V3
  const material = new MeshStandardNodeMaterial({ side: DoubleSide })
  material.colorNode = color
  material.roughnessNode = mix(float(0.8), float(0.3), wet)
  material.emissiveNode = color.mul(lean ? baked(plain, plain).add(surroundings(plain)) : baked(plain, plain))
  if (lean) plainLight(material)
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

/** Depth of the lake bed in the alpha channel, and the light of the fungi on the surface above it. */
function bedMap(glows: Glow[]): DataTexture {
  const [w, h] = [SIZE[0] * 6, SIZE[1] * 6]
  const data = new Uint16Array(w * h * 4)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const [x, z] = toMeters((i + 0.5) / 6, (j + 0.5) / 6)
    const light = [0, 0, 0]
    for (const { at, color, power } of glows) {
      const level = power / ((at.x - x) ** 2 + at.y ** 2 + (at.z - z) ** 2 + 3)
      light[0]! += color.r * level
      light[1]! += color.g * level
      light[2]! += color.b * level
    }
    data.set([...light, inCave(x, z, -1) ? ground(x, z) : 0.5].map((value) => DataUtils.toHalfFloat(value)), (j * w + i) * 4)
  }
  const map = new DataTexture(data, w, h, RGBAFormat, HalfFloatType)
  map.minFilter = map.magFilter = LinearFilter
  map.needsUpdate = true
  return map
}
export interface Water {
  material: MeshBasicNodeMaterial
  /** Has to lie on the water: the reflection is taken from there. */
  mirror: Object3D
  /** `due` is asked before a picture whether the reflection is drawn anew for it. `only` is seen in the reflection and nowhere else,
   *  `never` everywhere but there. */
  setMirror(due: () => boolean, only: Object3D[], never: Object3D[]): void
  /** The size of the reflection, as a share of the canvas on each side. */
  resize(share: number): void
  /** Which part of the picture shows water. The rest of the reflection is not drawn. */
  frame(part: Frame): void
  dispose(): void
  /** Lamps of the scene: place in meters, and light. */
  fires: { at: Vector3; light: Color }[]
  /** Rings on the water: place, and seconds since the drop fell. */
  drips: Vector3[]
}
export function waterMaterial(glows: Glow[], options: { mirror: number; samples: number; lean: boolean }): Water {
  const { lean } = options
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
  const beneath = bedMap(glows)
  const bed = texture(beneath, positionWorld.xz.div(vec2(...SIZE))) as V4
  const deep = max(bed.w.negate(), 0) as F
  slope = slope.mul(1.1).sub(small).mul(mix(float(0.45), float(1), smoothstep(0, 0.6, deep))) as V2
  // Rings where drops fell.
  const drips = Array.from({ length: lean ? 2 : 5 }, () => new Vector3(0, 0, 99))
  for (const drip of drips) {
    const d = uniform(drip)
    const away = p.sub(d.xy)
    const far = max(length(away), 0.05)
    const front = far.sub(d.z.mul(1.1))
    slope = slope.add(away.div(far).mul(sin(front.mul(9)).mul(exp(front.mul(front).mul(-2.2))).mul(exp(d.z.mul(-0.75))).mul(0.16))) as V2
  }
  const n = normalize(vec3(slope.x.negate(), 1, slope.y.negate())) as V3
  const view = normalize(cameraPosition.sub(positionWorld)) as V3

  let ambient = bed.rgb as V3
  let shine = vec3(0) as V3
  const lit = (at: V3, light: V3, steady: boolean) => {
    const to = at.sub(here)
    const d2 = dot(to, to)
    if (!steady) ambient = ambient.add(light.div(d2.add(3))) as V3
    const nh = max(dot(n, normalize(to.div(sqrt(d2)).add(view))), 0)
    shine = shine.add(light.mul(pow(nh, 900).mul(5).add(pow(nh, 140).mul(0.32))).div(d2.add(6))) as V3
  }
  // The weaker ones hardly show as sparkles.
  const sparkling = lean ? [...glows].sort((a, b) => b.power - a.power).slice(0, 5) : glows
  for (const { at, color, power } of sparkling) lit(vec3(at.x, at.y, at.z) as V3, vec3(color.r, color.g, color.b).mul(power) as V3, true)
  const fires = Array.from({ length: lean ? 2 : 3 }, () => ({ at: new Vector3(0, 5, 0), light: new Color(0, 0, 0) }))
  for (const fire of fires) lit(uniform(fire.at) as unknown as V3, uniform(fire.light) as unknown as V3, false)

  // What lies under the surface, bent and swallowed with depth.
  const bent = cameraViewMatrix.transformDirection(vec3(n.x, 0, n.z)).xy.mul(0.05).mul(min(deep, 1))
  const clear = swallow(deep, view.y as F)
  const murk = ambient.mul(vec3(0.012, 0.042, 0.050)).add(vec3(0.0006, 0.0022, 0.0032)).mul(clear.oneMinus())

  const mirror = reflector({ resolutionScale: options.mirror, bounces: false, generateMipmaps: true, samples: options.samples })
  mirror.target.rotateX(-Math.PI / 2)
  ;(mirror as unknown as { biasNode: F }).biasNode = float(1.5)
  // How far the waves bend it, `frameOf` has to leave as a margin: see `BENT`.
  const wavy = cameraViewMatrix.transformDirection(vec3(n.x, 0, n.z)).xy.mul(vec2(-1, 1)).mul(float(BENT).div(max(length(cameraPosition.sub(positionWorld)), 8)))
  ;(mirror as unknown as { uvNode: V2 }).uvNode = (mirror as unknown as { uvNode: V2 }).uvNode.add(wavy) as V2
  const fresnel = pow(float(1).sub(max(dot(n, view), 0)), 3.2).mul(0.79).add(0.21).min(1)
  // A thin bright line where the water laps at the shore.
  const lap = sin(time.mul(0.9).add(p.x.mul(0.8)).add(p.y.mul(1.1))).mul(0.03).add(0.055)
  const foam = float(1).sub(smoothstep(lap.mul(0.35), lap, deep)).mul(smoothstep(0, 0.012, deep)).mul(texture(map, p.mul(0.9).add(time.mul(0.02))).a).mul(0.07)

  const shore = smoothstep(0, 0.03, deep)
  const above = (mirror as unknown as V4).rgb.mul(1.55).mul(fresnel).add(shine.mul(0.4)).add(ambient.mul(foam))
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
  if (lean) {
    // Laid over the picture instead of looking at a copy of it. The copy costs a weak chip more than the bending is worth.
    Object.assign(material, { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor })
    material.colorNode = vec4(murk.mul(fresnel.oneMinus()).add(above).mul(shore), fresnel.mul(shore))
  } else {
    const below = (viewportSharedTexture(screenUV.add(bent.mul(vec2(1, -1)))) as unknown as V4).rgb.mul(clear).add(murk)
    material.colorNode = vec4(below.mul(fresnel.oneMinus()).add(above), shore)
  }
  const base = mirror.reflector as unknown as { updateBefore(frame: unknown): unknown; resolutionScale: number; _updateResolution(target: RenderTarget, renderer: unknown): void }
  const draw = base.updateBefore.bind(base)
  // three.js sets the size anew before each reflection, and with it the part that is drawn.
  const size = base._updateResolution.bind(base)
  let seen: Frame = [0, 0, 1, 1]
  base._updateResolution = (target, renderer) => {
    size(target, renderer)
    const { width, height } = target
    // The reflection is stored with left and right swapped.
    const [left, top, right, bottom] = [Math.floor((1 - seen[2]) * width), Math.floor(seen[1] * height), Math.ceil((1 - seen[0]) * width), Math.ceil(seen[3] * height)]
    target.scissorTest = true
    target.scissor.set(left, top, right - left, bottom - top)
  }
  return { material, mirror: mirror.target, fires, drips,
    setMirror(due, only, never) {
      const show = (mirrored: boolean) => {
        for (const it of only) it.visible = mirrored
        for (const it of never) it.visible = !mirrored
      }
      show(false)
      base.updateBefore = (frame) => {
        if (!due()) return undefined
        show(true)
        try { return draw(frame) } finally { show(false) }
      }
    },
    resize(share) { base.resolutionScale = share },
    frame(part) { seen = part },
    dispose() {
      mirror.dispose()
      beneath.dispose()
      material.dispose()
    },
  }
}
