// The tavern "The Dry Cellar": a whole room as one landscape, with firelight, moonlight and much too little beer.
import { BufferAttribute, BufferGeometry, Group, Material, MathUtils, Mesh, Sprite } from 'three/webgpu'
import type { LandAsset, LandScape, Quality } from '@fukuro/render'
import { litAt } from './light.ts'
import { cellarDoor, furnish, type DoorState } from './room.ts'
import { blocks, CUT, HEARTH, LIGHTS, MOON, SIZE, WALL, WINDOWS } from './shape.ts'
import { brightMaterial, candleSprites, dustSprites, fireSprite, haloSprites, LEVEL, Mood, roomMaterial, shaftMaterial, sparkSprites, TINT } from './surfaces.ts'
import { sharpenTavern } from './textures.ts'

const SPEND: Record<Quality, { people: number; gloss: boolean; sharp: number; sparks: number; dust: number; shafts: boolean }> = {
  low: { people: 5, gloss: false, sharp: 1, sparks: 14, dust: 40, shafts: false },
  medium: { people: 8, gloss: true, sharp: 2, sparks: 26, dust: 90, shafts: true },
  high: { people: 12, gloss: true, sharp: 8, sparks: 40, dust: 160, shafts: true },
}
/** Geometry and light take a moment, so they are worked out once. */
let made: Record<'floor' | 'things' | 'walls' | 'bright', BufferGeometry> | null = null
function shapes(): NonNullable<typeof made> {
  if (made) return made
  const room = furnish()
  return (made = { floor: room.floor.build(false), things: room.things.build(), walls: room.walls.build(), bright: room.bright.build(false) })
}
/** From each window down to the floor, the way the moonlight goes. */
function shafts(): BufferGeometry {
  const [p, uv, index]: [number[], number[], number[]] = [[], [], []]
  for (const { x: [a, b], y: [low, high] } of WINDOWS) for (const y of [low + 0.1, (low + high) / 2, high - 0.1]) {
    const far = y / -MOON[1]
    const first = p.length / 3
    for (const [x, u] of [[a, 0], [b, 1]] as const) {
      p.push(x, y, 1, x + MOON[0] * far, 0, 1 + MOON[2] * far)
      uv.push(u, 0, u, 1)
    }
    index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2)
  }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(p), 3)).setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)).setIndex(index)
}
const DOORS: readonly string[] = ['closed', 'open', 'broken'] satisfies DoorState[]

function build(quality: Quality): LandScape {
  const spend = SPEND[quality]
  sharpenTavern(spend.sharp)
  const mood = new Mood(spend.people)
  const { floor, things, walls, bright } = shapes()
  const solid = roomMaterial(mood, { gloss: spend.gloss, cut: true })
  const object = new Group()
  const door = new Mesh(new BufferGeometry(), solid)
  object.add(
    new Mesh(floor, roomMaterial(mood, { gloss: spend.gloss, floor: true })), new Mesh(things, solid), new Mesh(walls, solid), new Mesh(bright, brightMaterial(mood)), door,
    fireSprite(mood), candleSprites(LIGHTS.filter((light) => light.glow === 'candle' && light.size < 0.1).map(({ at }) => at)), haloSprites(mood), sparkSprites(spend.sparks), dustSprites(spend.dust))
  if (spend.shafts) object.add(Object.assign(new Mesh(shafts(), shaftMaterial(mood)), { renderOrder: 3 }))
  object.children[0]!.renderOrder = 1
  for (const child of object.children) child.frustumCulled = false
  const setDoor = (state: string) => {
    door.geometry.dispose()
    door.geometry = cellarDoor(DOORS.includes(state) ? state as DoorState : 'closed').build()
  }
  setDoor('closed')

  let last = 0
  const cuts = mood.cuts.value
  let fresh = true
  return {
    object,
    setParts(parts) { setDoor(parts['cellar-door'] ?? 'closed') },
    update(now, camera, _lamps, people = []) {
      mood.carried.follow(people)
      const soft = fresh ? 1 : 1 - Math.exp(-Math.min(0.1, Math.max(0, now - last)) * 7)
      last = now
      fresh = false
      const { x, z } = camera.position
      // A wall that the camera looks over from outside goes down.
      const low = [z < 1, x > SIZE[0] - 1, z > SIZE[1] - 1, x < 1]
      low.forEach((is, i) => cuts.setComponent(i, MathUtils.lerp(cuts.getComponent(i), is ? CUT : WALL + 0.3, soft)))
      mood.fire.value = flicker(now)
      mood.candle.value = 1 + 0.05 * Math.sin(now * 5.3) * Math.sin(now * 2.1)
      // Those next to the fire throw the longest shadows.
      const near = [...people].sort((a, b) => Math.hypot(a.x - HEARTH.fire[0], a.y - HEARTH.fire[1]) - Math.hypot(b.x - HEARTH.fire[0], b.y - HEARTH.fire[1]))
      mood.people.forEach(({ at }, i) => {
        const one = near[i]
        if (one) at.set(one.x, one.y, Math.max(0.15, one.height), 1)
        else at.set(0, 0, 0.1, 0)
      })
    },
    dispose() {
      const shared = new Set<unknown>(Object.values(shapes()))
      object.traverse((child) => {
        if (!(child instanceof Mesh || child instanceof Sprite)) return
        if (child instanceof Mesh && !shared.has(child.geometry)) child.geometry.dispose()
        ;(child.material as Material).dispose()
      })
    },
  }
}
const flicker = (now: number) => 1 + 0.09 * Math.sin(now * 11.3 + Math.sin(now * 3.7) * 2) + 0.06 * Math.sin(now * 5.9) + 0.04 * Math.sin(now * 23.1)

const known = new Map<string, ReturnType<NonNullable<LandAsset['glow']>>>()
export const TAVERN: LandAsset = {
  id: 'land.tavern', name: 'Tavern', group: 'land', mood: 'tavern', size: SIZE, blocks, rough: () => false, height: () => 0, surface: () => 'boards', build,
  parts: { 'cellar-door': [...DOORS] },
  lamps: [{ at: [HEARTH.fire[0], HEARTH.fire[1] + 0.45], info: { color: '#ff7a2c', intensity: 9, distance: 12, height: 0.95, flicker: 0.12 } }, { at: [8, 4.3], info: { color: '#ffb060', intensity: 4, distance: 7, height: 2, flicker: 0.04 } }],
  glow(x, y) {
    const key = `${Math.round(x * 8)},${Math.round(y * 8)}`
    let found = known.get(key)
    if (!found) {
      // From which side most of it comes, and how much there is at chest height.
      const [from, light, up] = [[0, 0, 0], [0, 0, 0], litAt(x, 0.7, y, [0, 1, 0])]
      for (const { at, power, glow } of LIGHTS) {
        const [dx, dy, dz] = [at[0] - x, at[1] - 0.7, at[2] - y]
        const d2 = dx * dx + dy * dy + dz * dz
        const level = power / (d2 + 0.8)
        const far = Math.sqrt(d2) + 0.01
        ;[dx, dy, dz].forEach((d, i) => { from[i]! += (d / far) * level })
        TINT[glow].toArray().forEach((c, i) => { light[i]! += c * level * LEVEL[glow] })
      }
      TINT.moon.toArray().forEach((c, i) => { light[i]! += c * up[2] * 1.2 })
      const soft = 1 / (1 + Math.max(...light) * 0.55)
      const long = Math.hypot(...from) || 1
      found = { light: [light[0]! * soft, light[1]! * soft, light[2]! * soft], from: [from[0]! / long, from[1]! / long + 0.25, from[2]! / long] }
      known.set(key, found)
    }
    return found
  },
}
