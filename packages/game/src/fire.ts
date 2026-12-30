// Fire for shows, imported as "@fukuro/game/fire". One mesh: every jet and every bowl is an instance of the same tube, so all of them together are one thing to draw.
import { AdditiveBlending, Color, CylinderGeometry, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicNodeMaterial, OctahedronGeometry, Vector3, type Node } from './three.ts'
import { attribute, float, mix, mx_noise_float, normalView, positionGeometry, pow, smoothstep, vec3, vec4, varying } from './tsl.ts'
export { boom, whoosh } from './noises.ts'

const rgb = (hex: string) => { const c = new Color(hex); return vec3(c.r, c.g, c.b) }
const PALETTES = { fire: ['#e02a04', '#ff8c1a', '#fff0b8'], gold: ['#ff8a1e', '#ffdc8c', '#fffcf0'], blood: ['#8a0410', '#ff3038', '#ffdccc'] } as const
export type Hue = keyof typeof PALETTES
const soft = (v: number) => { const x = Math.min(1, Math.max(0, v)); return x * x * (3 - 2 * x) }

export interface Flame {
  x: number; y: number; z: number
  radius: number; height: number
  hue: Hue
  /** How bright it burns all the time. */
  steady: number
  /** Seconds since it was fired. */
  age: number; hold: number; strength: number
  seed: number
}
export const flame = (part: Partial<Flame> & Pick<Flame, 'x' | 'z'>, seed: number): Flame => ({ y: 0, radius: 0.5, height: 3, hue: 'fire', steady: 0, age: 99, hold: 0, strength: 0, seed, ...part })
/** Up in a blink, held, and eaten by its own noise when it dies. */
export const brightness = ({ age, hold, strength, steady }: Flame): number => {
  const out = age - hold
  return Math.max(steady, age > 8 ? 0 : strength * soft(age / 0.05) * (out < 0 ? 1 : (1 - Math.min(1, out / 0.55)) ** 1.5))
}
function material(): MeshBasicNodeMaterial {
  const it = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, fog: false })
  // Brightness, height so far, its own time, its own seed. And how much it is gold or blood.
  const jet = attribute('jet', 'vec4') as unknown as Node<'vec4'>
  const hue = attribute('hue', 'vec2') as unknown as Node<'vec2'>
  const y = positionGeometry.y
  const wide = float(0.16).add(pow(y, 0.8).mul(0.84).mul(float(1).sub(smoothstep(0.8, 1, y).mul(0.35))))
  // A material that says where its points are has to place every copy itself: the matrices of an InstancedMesh would be lost.
  const spot = attribute('spot', 'vec3') as unknown as Node<'vec3'>
  const size = attribute('size', 'vec2') as unknown as Node<'vec2'>
  it.positionNode = vec3(positionGeometry.x.mul(wide).mul(size.x), y.mul(size.y), positionGeometry.z.mul(wide).mul(size.x)).add(spot)
  const [k, grow, t, seed] = [varying(jet.x), varying(jet.y), varying(jet.z), varying(jet.w)]
  const place = varying(positionGeometry)
  const facing = normalView.z.abs()
  const noise = (at: Node<'vec3'>) => mx_noise_float(at).mul(0.5).add(0.5) as Node<'float'>
  const q = vec3(place.x.mul(1.6).add(seed.mul(9)), place.y.mul(3.2).sub(t.mul(3.4)), place.z.mul(1.6).add(seed.mul(4)))
  const bent = q.add(noise(q.mul(0.7).add(11)).mul(1.3)) as Node<'vec3'>
  const n = noise(bent).mul(0.55).add(noise(bent.mul(2.1).add(7) as Node<'vec3'>).mul(0.3)).add(noise(bent.mul(4.3).add(3) as Node<'vec3'>).mul(0.15))
  const eaten = float(1).sub(k.min(1)).mul(0.42)
  const front = smoothstep(0, 0.3, grow.add(0.02).sub(place.y.add(n.sub(0.5).mul(0.45))))
  const lick = smoothstep(place.y.mul(0.32).add(0.26).add(eaten), place.y.mul(0.2).add(0.72).add(eaten), n.add(float(1).sub(place.y).mul(0.22)))
  const heat = lick.mul(front).mul(pow(facing, 1.35)).mul(smoothstep(0, 0.05, place.y.add(n.mul(0.03))))
  const [gold, blood] = [varying(hue.x), varying(hue.y)]
  const tone = (i: 0 | 1 | 2) => mix(mix(rgb(PALETTES.fire[i]), rgb(PALETTES.gold[i]), gold), rgb(PALETTES.blood[i]), blood)
  const color = mix(mix(tone(0), tone(1), smoothstep(0.05, 0.55, heat)), tone(2), smoothstep(0.45, 0.95, heat.add(0.07)))
  it.colorNode = vec4(color.mul(heat).mul(k), 1)
  return it
}
/** All flames of a show. `flames` may be changed at any time; draw() brings it onto the screen. */
export class Flames {
  readonly object: Mesh
  readonly flames: Flame[]
  #jet: InstancedBufferAttribute
  #hue: InstancedBufferAttribute
  #spot: InstancedBufferAttribute
  #size: InstancedBufferAttribute
  constructor(flames: Flame[]) {
    this.flames = flames
    const tube = new CylinderGeometry(1, 1, 1, 20, 10, true).translate(0, 0.5, 0)
    const all = new InstancedBufferGeometry()
    all.index = tube.index
    for (const name of ['position', 'normal', 'uv']) all.setAttribute(name, tube.getAttribute(name))
    all.instanceCount = flames.length
    const each = (name: string, size: number) => {
      const it = new InstancedBufferAttribute(new Float32Array(flames.length * size), size).setUsage(DynamicDrawUsage)
      all.setAttribute(name, it)
      return it
    }
    this.#jet = each('jet', 4)
    this.#hue = each('hue', 2)
    this.#spot = each('spot', 3)
    this.#size = each('size', 2)
    this.object = new Mesh(all, material())
    this.object.frustumCulled = false
    this.object.renderOrder = 4
  }
  draw(dt: number): void {
    this.flames.forEach((it, i) => {
      it.age += dt
      const k = brightness(it)
      const burning = it.steady > 0 && it.steady >= k
      this.#jet.setXYZW(i, k * 1.5, burning ? 1.17 : 0.12 + 1.05 * soft(it.age / 0.16), it.seed + it.age * 1.5, it.seed)
      this.#hue.setXY(i, it.hue === 'gold' ? 1 : 0, it.hue === 'blood' ? 1 : 0)
      // One that is out has no size, so it costs nothing.
      const size = k > 0.004 ? 1 : 0
      this.#spot.setXYZ(i, it.x, it.y, it.z)
      this.#size.setXY(i, it.radius * size, it.height * size)
    })
    for (const it of [this.#jet, this.#hue, this.#spot, this.#size]) it.needsUpdate = true
  }
}

interface Spark { at: Vector3; way: Vector3; left: number; life: number }
/** Sparks: a fixed number of them, the oldest ones make room. */
export class Sparks {
  readonly object = new Group()
  #mesh: InstancedMesh
  #all: Spark[]
  #next = 0
  #matrix = new Matrix4()
  constructor(count: number) {
    const glow = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false })
    glow.colorNode = vec3(3.2, 1.35, 0.3)
    this.#mesh = new InstancedMesh(new OctahedronGeometry(1, 0), glow, count)
    this.#mesh.frustumCulled = false
    this.object.add(this.#mesh)
    this.#all = Array.from({ length: count }, () => ({ at: new Vector3(), way: new Vector3(), left: 0, life: 1 }))
  }
  throw(x: number, y: number, z: number, count: number, up: number): void {
    for (let i = 0; i < count; i++) {
      const it = this.#all[this.#next]!
      this.#next = (this.#next + 1) % this.#all.length
      it.at.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4)
      it.way.set((Math.random() - 0.5) * 4, up * (0.6 + Math.random() * 0.6), (Math.random() - 0.5) * 4)
      it.left = it.life = 0.8 + Math.random() * 0.7
    }
  }
  draw(dt: number): void {
    this.#all.forEach((it, i) => {
      it.left -= dt
      it.way.y -= 9 * dt
      it.at.addScaledVector(it.way, dt)
      const size = it.left > 0 && it.at.y > 0 ? 0.045 * (it.left / it.life) : 0
      this.#mesh.setMatrixAt(i, this.#matrix.makeScale(size, size * 1.8, size).setPosition(it.at))
    })
    this.#mesh.instanceMatrix.needsUpdate = true
  }
}
