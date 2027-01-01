// Somebody ends in lava, the way it goes in an early cartoon: up in the air, around in circles with the seat of their trousers on fire,
// black as soot with two blinking eyes, and then a small heap. Nobody is ever hurt in a picture here.
import { Color, CylinderGeometry, Group, IcosahedronGeometry, LatheGeometry, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, SphereGeometry, Vector2, Vector3, type Material, type Object3D } from 'three/webgpu'
import { float, mix, positionLocal, smoothstep, uv, vec3 } from 'three/tsl'
import type { Actor } from './actors.ts'
import { dissolving, figureGlow } from './shared.ts'

/** When what begins, in seconds: it burns, they shoot up, they are down again and run, all is black, they fall apart, the eyes close. */
export const BURNING = { leaps: 0.22, runs: 1.05, black: 3.65, falls: 4.55, heap: 4.8, closes: 6.4, over: 6.7 } as const
/** Those who stay have no heap to become: they are black, and then they fall over. */
export const SINGED = BURNING.falls
const [HIGH, WIDE, ROUNDS, SKIP] = [1.25, 0.34, 3, 0.13]
/** How fast their legs go, in squares per second. */
export const PANIC = 6.5

export interface Scorched {
  /** What they do, for the pose. */
  does: 'stands' | 'flies' | 'runs' | 'stares' | 'is-gone'
  /** Away from their place, in squares, and how high up. */
  x: number; y: number; up: number
  /** Where they look while they run, as a direction. */
  way: { x: number; y: number }
  /** Drawn taller than they are, 1 as usual. */
  tall: number
  /** How much there is of the heap, 0 to 1. */
  heap: number
  /** How far the eyes are open, 0 to 1. Null: nobody sees them. */
  eyes: number | null
  burns: boolean
}
const between = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)))
/** Eyes that blink at these moments. */
const BLINKS = [3.9, 4.12, 5.45, 5.65]
/** Where somebody is who has been burning for so many seconds. Plain numbers, without a picture. */
export function scorchedAt(seconds: number): Scorched {
  const { leaps, runs, black, falls, heap, closes } = BURNING
  const calm: Scorched = { does: 'stands', x: 0, y: 0, up: 0, way: { x: 0, y: 1 }, tall: 1, heap: 0, eyes: null, burns: true }
  // They duck first, or nobody would believe the leap.
  if (seconds < leaps) return { ...calm, tall: 1 - 0.3 * Math.sin((Math.PI / 2) * between(seconds, 0, leaps)) }
  if (seconds < runs) {
    const t = between(seconds, leaps, runs)
    return { ...calm, does: 'flies', up: HIGH * 4 * t * (1 - t), tall: 0.7 + 0.3 * between(t, 0, 0.08) + 0.35 * Math.sin(Math.PI * t) ** 2 }
  }
  if (seconds < black) {
    const t = between(seconds, runs, black)
    const turn = t * ROUNDS * Math.PI * 2
    // Out of the middle and back into it, so that nobody jumps.
    const far = WIDE * Math.min(1, t * 6, (1 - t) * 6)
    return { ...calm, does: 'runs', x: Math.sin(turn) * far, y: (1 - Math.cos(turn)) * far * 0.5 - far * 0.5, up: SKIP * Math.abs(Math.sin(seconds * 11)), way: { x: Math.cos(turn), y: Math.sin(turn) * 0.5 }, tall: 1 + 0.06 * Math.sin(seconds * 22) }
  }
  const lid = Math.min(...BLINKS.map((at) => between(Math.abs(seconds - at), 0.03, 0.09)), 1 - between(seconds, closes, closes + 0.2))
  const eyes = seconds >= closes + 0.2 ? null : lid
  if (seconds < falls) return { ...calm, does: 'stares', burns: false, eyes }
  const gone = between(seconds, falls, heap)
  return { ...calm, does: gone < 1 ? 'stares' : 'is-gone', burns: false, tall: Math.max(0.02, 1 - gone * gone), heap: between(seconds, falls + 0.1, heap + 0.08), eyes }
}

/** Black as soot, with a faint edge of embers, or nobody would see them in the dark. The same for all, and never thrown away. */
const SOOT = dissolving(new MeshStandardNodeMaterial({ color: '#080605', roughness: 1 }))
SOOT.emissiveNode = figureGlow(vec3(0.02, 0.013, 0.011)).add(vec3(0.016, 0.004, 0.001))
SOOT.userData['shared'] = true
const plain = (color: string) => { const material = new MeshBasicNodeMaterial({ color }); material.userData['shared'] = true; return material }
const [WHITE, BLACK] = [plain('#fffdf6'), plain('#14100e')]
const smoke = (color: string) => { const [material, { r, g, b }] = [new MeshStandardNodeMaterial({ color, roughness: 1 }), new Color(color)]; material.emissiveNode = figureGlow(vec3(r, g, b)); material.userData['shared'] = true; return material }
const SMOKE = [smoke('#2a2220'), smoke('#8b807b')] as const
const FLAMES = [0, 1].map((layer) => {
  const material = new MeshBasicNodeMaterial()
  // Yellow at the bottom and red at the tip, as one would paint it. The inner one is brighter.
  const high = uv().y.sub(layer * 0.25)
  material.colorNode = mix(mix(vec3(1.25, 0.7, 0.08), vec3(1.1, 0.2, 0.012), smoothstep(0.1, 0.45, high)), vec3(0.55, 0.015, 0.004), smoothstep(0.45, 0.95, high))
  material.userData['shared'] = true
  return material
})
const ASH = new MeshStandardNodeMaterial({ color: '#4b443f', roughness: 1 })
ASH.emissiveNode = figureGlow(mix(vec3(0.03, 0.025, 0.022), vec3(0.075, 0.065, 0.06), smoothstep(float(0), float(0.24), positionLocal.y)))
ASH.userData['shared'] = true
const shared = <T extends { userData: Record<string, unknown> }>(shape: T): T => { shape.userData['shared'] = true; return shape }
const [BALL, PUFF, FLAME] = [shared(new SphereGeometry(1, 16, 12)), shared(new IcosahedronGeometry(1, 2)), shared(new LatheGeometry([[0.001, 0], [0.3, 0.05], [0.46, 0.16], [0.5, 0.28], [0.42, 0.45], [0.27, 0.64], [0.12, 0.83], [0.001, 1]].map(([x, y]) => new Vector2(x, y)), 12))]
const HEAP = shared((() => {
  const shape = new CylinderGeometry(0.02, 0.33, 0.26, 18, 5).translate(0, 0.13, 0)
  const at = shape.getAttribute('position')
  // Round at the top, and not two bumps alike.
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]
    const turn = Math.atan2(z, x)
    const wide = (Math.sqrt(Math.max(0, 1 - (y / 0.26) ** 1.5)) * 0.33 + 0.01) * (1 + 0.1 * Math.sin(turn * 3 + 1) + 0.06 * Math.sin(turn * 7))
    const long = Math.hypot(x, z) || 1
    at.setXYZ(i, (x / long) * wide, y * (1 + 0.08 * Math.sin(turn * 2)), (z / long) * wide)
  }
  shape.computeVertexNormals()
  return shape
})())
/** What is left of somebody, for a creature so many squares wide. */
export function ashes(space: number): Mesh {
  const mesh = new Mesh(HEAP, ASH)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.scale.setScalar(Math.max(0.7, space))
  return mesh
}
/** Makes all of somebody black. The function that comes back washes it off. */
export function blacken(figure: Object3D): () => void {
  const before = new Map<Mesh, Material | Material[]>()
  figure.traverse((child) => { if (child instanceof Mesh) (before.set(child, child.material), (child.material = SOOT)) })
  return () => { for (const [mesh, material] of before) mesh.material = material }
}

interface Puff { mesh: Mesh; age: number; life: number; size: number; drift: Vector3 }
/** Everything around somebody who burns: flames, smoke and the eyes. It stands in the world, and not on them. */
export class Blaze {
  readonly object = new Group()
  #flames = new Group()
  #eyes = new Group()
  #puffs: Puff[] = []
  #count = 0
  #due = 0
  #often: number
  #tall: number
  /** `often`: puffs of smoke per second while they run. */
  constructor(tall: number, often = 16) {
    this.#often = often
    this.#tall = tall
    for (const [i, [x, high, wide]] of ([[0, 0.5, 0.3], [-0.09, 0.34, 0.2], [0.1, 0.38, 0.22]] as const).entries()) for (const [layer, share] of [[0, 1], [1, 0.58]] as const) {
      const mesh = new Mesh(FLAME, FLAMES[layer])
      mesh.position.set(x * tall, 0, layer * 0.02 * tall)
      mesh.userData['of'] = { high: high * share * tall, wide: wide * share * tall, beat: i * 2.1 + layer }
      this.#flames.add(mesh)
    }
    for (const side of [-1, 1]) {
      const eye = new Group()
      const [white, black] = [new Mesh(BALL, WHITE), new Mesh(BALL, BLACK)]
      white.scale.set(0.062, 0.082, 0.03)
      black.scale.set(0.024, 0.034, 0.02)
      black.position.set(-side * 0.012, -0.008, 0.022)
      eye.add(white, black)
      eye.position.x = side * 0.07
      this.#eyes.add(eye)
    }
    this.#eyes.scale.setScalar(tall)
    this.#eyes.visible = this.#flames.visible = false
    this.object.add(this.#flames, this.#eyes)
  }
  /** Puts the flames at the seat of their trousers. `behind`: the way their back points. */
  burn(at: Vector3, behind: { x: number; y: number } | null, seconds: number): void {
    this.#flames.visible = behind !== null
    if (!behind) return
    this.#flames.position.set(at.x + behind.x * 0.13 * this.#tall, at.y + this.#tall * 0.36, at.z + behind.y * 0.13 * this.#tall)
    this.#flames.rotation.set(0, Math.atan2(behind.x, behind.y), 0)
    for (const flame of this.#flames.children) {
      const { high, wide, beat } = flame.userData['of'] as { high: number; wide: number; beat: number }
      const lick = Math.sin(seconds * 19 + beat) * 0.5 + Math.sin(seconds * 31 + beat * 2) * 0.5
      flame.scale.set(wide * (1 - lick * 0.12), high * (1 + lick * 0.28), wide * (1 - lick * 0.12))
      flame.rotation.set(0.5 + lick * 0.1, 0, lick * 0.16)
    }
  }
  /** `open`: 0 to 1, or null if nobody sees them. They look at whoever looks at them. */
  look(at: Vector3, open: number | null, toward: Vector3): void {
    this.#eyes.visible = open !== null
    if (open === null) return
    this.#eyes.position.copy(at)
    this.#eyes.lookAt(toward)
    for (const eye of this.#eyes.children) eye.scale.y = Math.max(0.08, open)
  }
  /** One cloud, such as when they turn black. */
  poof(at: Vector3, many = 14, wide = 0.3): void { for (let i = 0; i < many; i++) this.#puff(at, wide, 1.3) }
  #puff(at: Vector3, wide: number, size = 1): void {
    // Spread by counting, so that it is the same every time.
    const i = this.#count++
    const turn = i * 2.4
    const mesh = new Mesh(PUFF, SMOKE[i % 3 === 0 ? 1 : 0])
    mesh.castShadow = true
    mesh.position.set(at.x + Math.cos(turn) * wide * ((i % 4) / 3), at.y + ((i % 5) / 5) * wide * 1.6, at.z + Math.sin(turn) * wide * ((i % 4) / 3))
    mesh.scale.setScalar(0.001)
    this.object.add(mesh)
    this.#puffs.push({ mesh, age: 0, life: 0.7 + (i % 3) * 0.16, size: this.#tall * (0.085 + (i % 4) * 0.02) * size, drift: new Vector3(Math.cos(turn) * 0.28, 0.75 + (i % 3) * 0.2, Math.sin(turn) * 0.28) })
  }
  /** `trail`: where smoke comes from right now. */
  step(dt: number, trail: Vector3 | null): void {
    this.#due = trail ? this.#due + dt * this.#often : 0
    for (; this.#due >= 1; this.#due--) this.#puff(trail!, 0.06)
    for (const puff of this.#puffs) {
      puff.age += dt
      const t = puff.age / puff.life
      puff.mesh.position.addScaledVector(puff.drift, dt)
      // Round puffs grow fast and shrink to nothing. They never fade.
      puff.mesh.scale.setScalar(Math.max(0.001, puff.size * (t < 0.25 ? Math.sin((t / 0.25) * (Math.PI / 2)) : 1 - (t - 0.25) / 0.75)))
      if (t >= 1) puff.mesh.removeFromParent()
    }
    this.#puffs = this.#puffs.filter((it) => it.age < it.life)
  }
}
const spot = new Vector3()
/** The middle of somebody's face, in the world, on the side of whoever looks. */
export function faceOf(actor: Actor, eye: Vector3): Vector3 {
  const tall = actor.figure.height
  let head: Object3D | undefined
  actor.figure.object.traverse((child) => { if (!head && /^(mixamorig:?)?head$/i.test(child.name)) head = child })
  if (head) head.getWorldPosition(spot).y += tall * 0.055
  else spot.copy(actor.object.position).setY(actor.object.position.y + actor.body.position.y + tall * 0.88)
  return spot.addScaledVector(eye.clone().sub(spot).setY(0).normalize(), tall * 0.19)
}
