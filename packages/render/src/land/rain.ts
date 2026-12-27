// Rain that falls wherever the camera looks. It costs the same in a small place and in a large one.
import { AdditiveBlending, Sprite, SpriteNodeMaterial, Vector3, type Node, type PerspectiveCamera } from 'three/webgpu'
import { float, hash, instanceIndex, mix, positionWorld, smoothstep, time, uniform, uv, vec2, vec3 } from 'three/tsl'

export interface RainOptions {
  /** How many drops there are at once. A few hundred are light rain. */
  drops: number
  /** How far around the middle of the picture it rains, in squares. */
  reach?: number
  /** Where the drops begin, in squares above the ground. */
  height?: number
  /** Squares per second. */
  speed?: number
  /** Where the wind blows them, in squares for each square they fall. */
  wind?: [number, number]
  /** The color of the drops, and how much one sees of them. */
  color?: [number, number, number]
  /** Light that falls on them at a place, such as that of a lantern. Added to the color. */
  lit?: (at: Node<'vec3'>) => Node<'vec3'>
  /** False where it stays dry, such as under a roof. */
  open?: (at: Node<'vec3'>) => Node<'float'>
}
export interface Rain { object: Sprite; /** Before each picture. */ update(camera: PerspectiveCamera): void; dispose(): void }

const [ahead, middle] = [new Vector3(), new Vector3()]
/** Where the camera looks, on the plane at this height. */
export function lookedAt(camera: PerspectiveCamera, height = 0, out = new Vector3()): Vector3 {
  camera.getWorldDirection(ahead)
  const far = ahead.y < -0.02 ? (camera.position.y - height) / -ahead.y : 30
  return out.copy(camera.position).addScaledVector(ahead, Math.min(far, 120))
}
export function rainfall({ drops, reach = 15, height = 9, speed = 15, wind = [0.1, 0.04], color = [0.1, 0.12, 0.16], lit, open }: RainOptions): Rain {
  const around = uniform(new Vector3())
  const material = new SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending })
  const [a, b, c] = [hash(instanceIndex), hash(instanceIndex.add(7919)), hash(instanceIndex.add(15731))]
  const pace = b.mul(0.35).add(0.85)
  const fall = time.mul(speed / height).mul(pace).add(c).fract()
  const high = float(1).sub(fall).mul(height)
  // Each drop keeps its place in the world while the camera moves, and comes back on the other side.
  const wide = reach * 2
  const wrap = (place: Node<'float'>, center: Node<'float'>): Node<'float'> => place.sub(center).div(wide).add(0.5).fract().sub(0.5).mul(wide).add(center) as Node<'float'>
  const x = wrap(a.mul(wide).add(high.mul(-wind[0])) as Node<'float'>, around.x as unknown as Node<'float'>)
  const z = wrap(b.mul(7.31).add(c).fract().mul(wide).add(high.mul(-wind[1])) as Node<'float'>, around.z as unknown as Node<'float'>)
  const at = vec3(x, high, z) as unknown as Node<'vec3'>
  material.positionNode = at
  material.scaleNode = vec2(0.014, mix(float(0.35), float(0.75), a))
  const p = uv()
  const body = smoothstep(0.5, 0.1, p.x.sub(0.5).abs()).mul(smoothstep(0, 0.6, p.y)).mul(smoothstep(1, 0.7, p.y))
  const edge = float(1).sub(smoothstep(reach * 0.6, reach, vec2(x.sub(around.x), z.sub(around.z)).length()))
  let shown = vec3(...color) as unknown as Node<'vec3'>
  if (lit) shown = shown.add(lit(positionWorld as unknown as Node<'vec3'>)) as Node<'vec3'>
  let level = body.mul(edge) as Node<'float'>
  if (open) level = level.mul(open(positionWorld as unknown as Node<'vec3'>)) as Node<'float'>
  material.colorNode = shown.mul(level)
  const object = new Sprite(material)
  object.count = drops
  object.frustumCulled = false
  object.renderOrder = 6
  return { object, update(camera) { around.value.copy(lookedAt(camera, 0, middle)) }, dispose() { material.dispose() } }
}
/** Rings where drops fall on something wet, as a slope to be added to the normal. `p` counts squares. `share`: of all cells, how many are hit at a time. */
export function rainRings(p: Node<'vec2'>, options: { cells?: number; share?: number } = {}): Node<'vec2'> {
  const { cells = 2.2, share = 0.75 } = options
  const q = p.mul(cells)
  const cell = q.floor()
  const seed = hash(cell.x.add(cell.y.mul(157)).add(4096)) as unknown as Node<'float'>
  const beat = time.mul(0.9).add(seed.mul(17))
  const [age, turn] = [beat.fract(), beat.floor()]
  const [r, s, hit] = [hash(turn.add(seed.mul(911)).add(1)), hash(turn.add(seed.mul(577)).add(77)), hash(turn.add(seed.mul(313)).add(151))]
  const away = q.fract().sub(vec2(r.mul(0.4).add(0.3), s.mul(0.4).add(0.3)))
  const far = away.length().max(0.001)
  const front = far.sub(age.mul(0.42))
  const ring = front.mul(38).sin().mul(smoothstep(0.09, 0, front.abs())).mul(float(1).sub(age)).mul(hit.lessThan(share).select(1, 0))
  return away.div(far).mul(ring) as unknown as Node<'vec2'>
}
