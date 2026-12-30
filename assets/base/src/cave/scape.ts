// The cave with a lake, after a study by Chris: fungi light the rock, and the water shows the ceiling nobody else sees.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, InstancedBufferAttribute, Material, Mesh, MeshBasicNodeMaterial, Sprite, SpriteNodeMaterial, Vector3 } from 'three/webgpu'
import { float, instancedBufferAttribute, instanceIndex, length, positionWorld, sin, smoothstep, texture, time, uv, vec2, vec3 } from 'three/tsl'
import type { LandAsset, LandScape, Quality } from '@fukuro/render'
import { random } from '@fukuro/render/land'
import { bakeGlow, ceilingGeometry, cutShell, frameOf, fungi, lightAt, onSquares, partsOf, rockGeometry, shellGeometry, skirtGeometry, type Glow, type Part } from './geometry.ts'
import { AROUND, blocks, ceiling, caveShell, ground, height, inCave, METERS, rim, rough, SIZE, toMeters, toSquares } from './shape.ts'
import { BENT, glowMaterial, outsideMaterial, rockMaterial, waterMaterial, woodMaterial } from './surfaces.ts'
import { caveTextures, sharpen } from './textures.ts'
import { boatGeometry, jettyGeometry } from './wood.ts'

/** What each level spends: size and smoothness of the reflection, the second layer of relief, sharpness at flat angles,
 *  corners (every how manyeth of the shell, and what share on round things), sheets of mist, floating lights.
 *  `mirror` is a share of the canvas at most, and of the picture of the scene, which may be smaller. The water reads it softly, so half is
 *  enough: the picture stays the same as with a reflection of full size, for a quarter of the points.
 *  `every` is how many pictures one reflection serves, while the camera moves and while it rests. */
const SPEND: Record<Quality, { mirror: [canvas: number, picture: number]; samples: number; fine: boolean; sharp: number; step: number; detail: number; lean: boolean; every: [moving: number, still: number]; mist: number; spores: number }> = {
  low: { mirror: [0.35, 0.6], samples: 0, fine: false, sharp: 1, step: 2, detail: 0.6, lean: true, every: [2, 4], mist: 1, spores: 120 },
  medium: { mirror: [0.3, 0.45], samples: 4, fine: true, sharp: 2, step: 1, detail: 1, lean: false, every: [1, 2], mist: 3, spores: 260 },
  high: { mirror: [0.5, 0.5], samples: 4, fine: true, sharp: 4, step: 1, detail: 1, lean: false, every: [1, 1], mist: 5, spores: 420 },
}
let grown: ReturnType<typeof fungi> | null = null
const glows = (): Glow[] => (grown ??= fungi()).glows

/** The surface of the lake: a disc whose edge follows the shore. */
function lakeGeometry(beyond = 0.12): BufferGeometry {
  const { shore } = caveShell()
  const [rings, p, index] = [12, [] as number[], [] as number[]]
  for (let j = 0; j <= rings; j++) for (let i = 0; i < AROUND; i++) {
    const [a, r] = [(i / AROUND) * Math.PI * 2, ((shore[i]! + beyond) * j) / rings]
    p.push(Math.cos(a) * r, 0, Math.sin(a) * r)
    if (j === rings) continue
    const [k, l] = [j * AROUND + i, j * AROUND + ((i + 1) % AROUND)]
    index.push(k, l, k + AROUND, l, l + AROUND, k + AROUND)
  }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(p), 3)).setIndex(index)
}
const additive = { transparent: true, depthWrite: false, blending: AdditiveBlending } as const
/** Soft round lights at many places, drawn at once. */
function lightsAt(places: { at: [number, number, number]; color: Color }[], size: number, options: { drift?: boolean; twinkle?: boolean } = {}): Sprite {
  const material = new SpriteNodeMaterial(additive)
  const [at, color] = [new Float32Array(places.length * 3), new Float32Array(places.length * 3)]
  places.forEach((place, i) => {
    const [x, y] = toSquares(place.at[0], place.at[2])
    at.set([x, place.at[1] / METERS, y], i * 3)
    color.set(place.color.toArray(), i * 3)
  })
  const phase = float(instanceIndex).mul(2.399)
  const from = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(at, 3), 'vec3')
  material.positionNode = options.drift ? from.add(vec3(sin(time.mul(0.13).add(phase)), sin(time.mul(0.21).add(phase.mul(3))).mul(0.4), sin(time.mul(0.11).add(phase.mul(2)))).mul(0.5)) : from
  material.scaleNode = float(size)
  const soft = float(1).sub(length(uv().sub(0.5)).mul(2)).clamp(0, 1)
  const twinkle = options.drift || options.twinkle ? sin(time.mul(0.9).add(phase.mul(5))).mul(0.45).add(0.55) : float(1)
  material.colorNode = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(color, 3), 'vec3').mul(soft.pow(options.drift ? 2 : 3)).mul(twinkle)
  const sprite = new Sprite(material)
  sprite.count = places.length
  sprite.frustumCulled = false
  return sprite
}
/** Thin sheets of mist over the water, no wider than it is. */
function mist(sheets: number): Mesh[] {
  const map = caveTextures().water
  return [0.42, 0.18, 0.7, 1.05, 1.45].slice(0, sheets).map((y) => {
    const material = new MeshBasicNodeMaterial(additive)
    const p = positionWorld.xz.sub(vec2(SIZE[0] / 2, SIZE[1] / 2)).mul(METERS)
    const a = texture(map, p.mul(0.021).add(vec2(time.mul(0.0032), time.mul(0.0013))).add(y * 0.31)).b
    const b = texture(map, p.mul(0.055).add(vec2(time.mul(-0.005), time.mul(0.0037))).add(y * 0.7)).b
    const thick = smoothstep(0.42, 1.05, a.mul(0.75).add(b.mul(0.45))).mul(float(1).sub(smoothstep(7, 15, length(p.add(vec2(6, 4)).mul(vec2(0.8, 1))))))
    material.colorNode = vec3(0.035, 0.055, 0.085).mul(thick).mul([0, 1.6, 1.2, 1, 0.8, 0.7][sheets]!)
    const mesh = new Mesh(lakeGeometry(1.5).translate(0, y, 0), material)
    onSquares(mesh.geometry)
    return mesh
  })
}

function build(quality: Quality): LandScape {
  const spend = SPEND[quality]
  sharpen(spend.sharp)
  const object = new Group()
  const { detail, lean, fine } = spend
  const lit = (geometry: BufferGeometry) => onSquares(bakeGlow(geometry, glows()))
  const bare = bakeGlow(shellGeometry(spend.step), glows())
  // Sorted in meters, then moved onto the squares all together, because they share their corners.
  const parts = partsOf(bare)
  onSquares(bare)
  // The dark outside of all the rock, for the reflection, and of what the picture shows of it. First, so that the chip skips what lies behind.
  const dark = outsideMaterial()
  const [outside, behind] = [new Mesh(parts.rock, dark), new Mesh(parts.rock, dark)]
  const shell = (Object.keys(parts) as Part[]).map((part) => new Mesh(parts[part], rockMaterial({ fine, lean, part, hollow: true })))
  // The roof is only in the reflection. In the picture itself it would be thrown away point by point, all over the screen.
  const whole = shell[0]!
  const walls = new Mesh(whole.geometry, whole.material)
  const cut = cutShell(whole.geometry)
  shell.push(walls)
  const stones = new Mesh(lit(rockGeometry(detail)), rockMaterial({ fine, lean, hollow: false }))
  const above = new Mesh(lit(ceilingGeometry(detail)), rockMaterial({ fine: false, lean, hollow: false }))
  const skirt = new Mesh(onSquares(skirtGeometry()), new MeshBasicNodeMaterial({ color: 0, side: 2 }))
  const wood = woodMaterial(lean)
  const jetty = new Mesh(onSquares(bakeGlow(jettyGeometry(), glows())), wood)
  const boat = new Mesh(bakeGlow(boatGeometry(), [{ at: new Vector3(4, 3, -3), color: new Color('#6a8cff'), power: 9 }]).scale(1 / METERS, 1 / METERS, 1 / METERS), wood)
  const [bx, by] = [18.6, 18.75]
  const fungus = new Mesh(onSquares(fungi(detail).geometry), glowMaterial())
  const water = waterMaterial(glows(), { ...spend, mirror: spend.mirror[0] })
  const lake = new Mesh(onSquares(lakeGeometry()), water.material)
  // The last ring of corners, which holds all the others.
  const coast = (lake.geometry.attributes.position!.array as Float32Array).slice(-AROUND * 3)
  // The floor comes last: figures and stones already hide a part of it.
  outside.renderOrder = behind.renderOrder = 1
  for (const part of shell) Object.assign(part, { receiveShadow: true, renderOrder: 1 })
  stones.receiveShadow = jetty.receiveShadow = boat.receiveShadow = true
  stones.castShadow = jetty.castShadow = boat.castShadow = true

  const next = random(99)
  const anywhere = (): [number, number] => {
    const [a, r] = [next() * 6.283, Math.sqrt(next()) * 17]
    return [Math.cos(a) * r * 1.2, Math.sin(a) * r]
  }
  const color = (h: number, l: number, level: number) => new Color().setHSL(h, 0.85, l).multiplyScalar(level)
  const spores = Array.from({ length: spend.spores }, () => {
    const [x, z] = anywhere()
    return { at: [x, Math.max(ground(x, z), 0) + 0.3 + next() * 4.2, z] as [number, number, number], color: color(0.5 + next() * 0.28, 0.6, 0.9) }
  }).filter(({ at }) => inCave(at[0], at[2], 1))
  const worms = Array.from({ length: 700 }, () => {
    const [a, r] = [next() * 6.283, Math.sqrt(next()) * 0.93]
    const [x, z] = [Math.cos(a) * r * rim(a), Math.sin(a) * r * rim(a)]
    return { at: [x, ceiling(x, z) - 0.7 - next() * 1.9, z] as [number, number, number], color: color(0.48 + next() * 0.1, 0.62, 2 + next() * 4) }
  })
  const crawling = lightsAt(worms, 0.09, { twinkle: true })
  const sheets = mist(spend.mist)
  object.add(outside, behind, ...shell, stones, above, skirt, jetty, boat, fungus, lake, water.mirror,
    lightsAt(glows().map((g) => ({ at: g.at.toArray(), color: g.color.clone().multiplyScalar(g.power * 0.006) })), 4.4),
    lightsAt(spores, 0.05, { drift: true }), crawling, ...sheets)
  for (const child of object.children) child.frustumCulled = false
  water.mirror.position.set(SIZE[0] / 2, 0, SIZE[1] / 2)

  const waiting = water.drips.map((_, i) => 1 + i * 0.9)
  let last = 0
  const eye = { seen: new Array<number>(20).fill(0), age: 99, due: true }
  // Hanging stones and what glows between them are only in the reflection. The mist lies on the water, not over it.
  water.setMirror(() => eye.due, [above, crawling, whole, outside], [...sheets, walls, behind])
  return {
    object,
    resize(share) { water.resize(Math.min(spend.mirror[0], spend.mirror[1] * share)) },
    update(now, camera, lamps) {
      const dt = Math.min(0.1, Math.max(0, now - last))
      last = now
      boat.position.set(bx, 0.03 + 0.012 * Math.sin(now * 1.1), by)
      boat.rotation.set(0.025 * Math.sin(now * 0.9), 0.12 + 0.02 * Math.sin(now * 0.31), 0.014 * Math.sin(now * 1.3 + 1))
      behind.geometry = walls.geometry = cut.from(camera.matrixWorld.elements[8]!, camera.matrixWorld.elements[10]!)
      const view = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements.slice(0, 10)]
      const moving = view.some((value, i) => Math.abs(value - (eye.seen[i] ?? 0)) > 2e-4)
      eye.seen = view
      // Only where water shows. The steepest wave turns the light by about a third.
      const wet = frameOf(coast, camera, 0.01 + BENT / 3 / Math.max(8, camera.matrixWorld.elements[13]!))
      if (wet) water.frame(wet)
      eye.due = ++eye.age >= spend.every[moving ? 0 : 1] && !!wet
      if (eye.due) eye.age = 0
      // The nearest lamps would be better than the first ones, but nobody puts more than three beside a lake.
      for (let i = 0; i < water.fires.length; i++) {
        const [fire, lamp] = [water.fires[i]!, lamps[i]]
        if (lamp) {
          const [x, z] = toMeters(lamp.position.x, lamp.position.z)
          fire.at.set(x, lamp.position.y * METERS, z)
          fire.light.copy(lamp.color).multiplyScalar(lamp.intensity * METERS * METERS)
        } else fire.light.setScalar(0)
      }
      water.drips.forEach((drip, i) => {
        drip.z += dt
        waiting[i]! -= dt
        if (waiting[i]! > 0) return
        waiting[i] = 4 + Math.random() * 5
        for (let tries = 0; tries < 20; tries++) {
          const [x, z] = [-20 + Math.random() * 28, -15 + Math.random() * 23]
          if (ground(x, z) < -0.4 && inCave(x, z, 1.5)) return void drip.set(x, z, 0)
        }
      })
    },
    dispose() {
      water.dispose()
      cut.dispose()
      object.traverse((child) => {
        if (!(child instanceof Mesh || child instanceof Sprite)) return
        if (child instanceof Mesh) child.geometry.dispose()
        ;(child.material as Material).dispose()
      })
    },
  }
}
export const CAVE: LandAsset = {
  id: 'land.cave-lake', name: 'Cave with a Lake', group: 'land', size: SIZE, blocks, rough, height, build,
  surface: (x, y) => (height(x, y) < 0 ? 'water' : 'stone'),
  glow(x, y) {
    const [mx, mz] = toMeters(x, y)
    const { light, from } = lightAt(new Vector3(mx, height(x, y) * METERS + 1, mz), null, glows())
    // Next to a fungus the light would drown the figure.
    const soft = 1 / (1 + Math.max(...light) * 0.9)
    return { light: [light[0] * soft, light[1] * soft, light[2] * soft], from: from.toArray() }
  },
}
