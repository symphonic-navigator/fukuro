// Holes in the ground: pits with walls and a bottom, and whoever is down there. The ground itself is never cut.
// First comes the inside, then whoever is in it, then a lid that nobody sees and that keeps the ground from being drawn there.
import { BufferAttribute, BufferGeometry, ConeGeometry, Float32BufferAttribute, Matrix4, Mesh, MeshBasicNodeMaterial, MeshLambertNodeMaterial, MeshStandardNodeMaterial, Quaternion, Vector3, type Node } from 'three/webgpu'
import { attribute, bool, cameraPosition, float, mix, positionLocal, positionWorld, sin, varying, vec3 } from 'three/tsl'
import { FOOT } from './actors.ts'
import type { GroundSpot } from './grounds.ts'
import { hash } from './land/numbers.ts'
import type { Quality } from './pace.ts'

type F = Node<'float'>
/** Who is drawn when. Everything else has 0 and comes later. */
export const ORDER = { inside: -3, down: -2, lid: -1 } as const
/** No pit looks deeper than this, in feet. Whoever is at the bottom of a real one could not be seen any more. */
const SHOWN = 7
/** How deep a pit is drawn. The rules know better. */
export const shownDepth = (feet: number): number => Math.min(feet, SHOWN)

/** Where a pixel of the wall or the bottom is, for whoever paints it. */
export interface HollowSpot extends Pick<GroundSpot, 'tint' | 'time' | 'noise'> {
  /** For walls and bottom alike: a place to ask `noise` for, in squares. */
  at: Node<'vec2'>
  /** 0 at the edge, 1 at the bottom. */
  deep: F
  /** 1 on the bottom, 0 on the walls. */
  bottom: F
}
export interface HollowPaint {
  /** Called once for each pit, when the shader is built. */
  paint(spot: HollowSpot): { color: Node<'vec3'>; /** Light of its own. */ glow?: Node<'vec3'>; /** 0 is wet, 1 is dry. */ rough?: F }
  /** Spikes on the bottom and the walls, in this color. */
  spikes?: string
  /** The bottom is flat, like something that has been poured in. */
  pool?: boolean
  /** The walls move, this far, in squares. */
  breathes?: number
}

/** Quads along each side of a square, and across the bottom. */
const N = 6
const LOW = 0.5
/** Rough walls: how far something is pushed, by where it is. The same place is pushed the same way, so nothing tears. */
const shove = (x: number, y: number, z: number, amount: number): [number, number, number] => {
  const r = (salt: number) => (hash(Math.round(x * 97), Math.round(z * 97), Math.round(y * 61) + salt) - 0.5) * 2 * amount
  return [r(1), r(2) * 0.6, r(3)]
}
export interface Hole { inside: Mesh; spikes: Mesh | null; lid: Mesh; dispose(): void }

/** Squares as "x,y". `top`: height of the ground there, in the units of the scene. */
export function holeOf(squares: readonly string[], top: (x: number, y: number) => number, feet: number, hollow: HollowPaint, lidShape: BufferGeometry, open: (at?: Node<'vec2'>, less?: number) => F, sink: F, spot: Pick<HollowSpot, 'tint' | 'time' | 'noise'>, quality: Quality): Hole {
  const cells = squares.map((s) => s.split(',').map(Number) as [number, number])
  const has = new Set(cells.map(([x, y]) => `${x},${y}`))
  const down = shownDepth(feet) * FOOT
  const floor = Math.min(...cells.map(([x, y]) => top(x + 0.5, y + 0.5))) - down
  const [positions, holes, inward, index]: [number[], number[], number[], number[]] = [[], [], [], []]
  const put = (x: number, y: number, z: number, rim: number, bottom: number, into: readonly [number, number] = [0, 0]) => {
    const deep = Math.min(1, Math.max(0, (rim - y) / Math.max(0.01, rim - floor)))
    const [dx, dy, dz] = shove(x, y, z, 0.07 * Math.min(1, deep * 4) * (hollow.pool && bottom ? 0 : 1))
    positions.push(x + dx, y + (deep > 0 ? dy : 0), z + dz)
    holes.push(deep, bottom, rim)
    inward.push(...into)
  }
  const grid = (at: (i: number, j: number) => void) => {
    const first = positions.length / 3
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) at(i / N, j / N)
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = first + j * (N + 1) + i
      index.push(a, a + N + 1, a + N + 2, a, a + N + 2, a + 1)
    }
  }
  // A little under the ground, which hangs over it.
  const rimAt = (x: number, z: number) => top(x, z) - 0.03
  for (const [x, z] of cells) {
    grid((i, j) => put(x + i, floor, z + j, rimAt(x + i, z + j), 1))
    // Each wall runs so that it looks inward. From behind it is not drawn: the camera looks over the near one.
    const sides: [number, number, (i: number) => [number, number]][] = [[0, -1, (i) => [x + i, z]], [0, 1, (i) => [x + 1 - i, z + 1]], [-1, 0, (i) => [x, z + 1 - i]], [1, 0, (i) => [x + 1, z + i]]]
    for (const [dx, dz, along] of sides) if (!has.has(`${x + dx},${z + dz}`)) grid((i, j) => { const [px, pz] = along(i); const rim = rimAt(px, pz); const pull = Math.sin(Math.PI * i); put(px, rim + (floor - rim) * j, pz, rim, 0, [-dx * pull, -dz * pull]) })
  }
  const shape = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3)).setAttribute('hole', new Float32BufferAttribute(holes, 3)).setAttribute('inward', new Float32BufferAttribute(inward, 2)).setIndex(index)
  shape.computeVertexNormals()

  const hole = attribute('hole', 'vec3') as unknown as Node<'vec3'>
  // It opens: the bottom sinks away from the edge.
  const sunk = (at: Node<'vec3'>) => vec3(at.x, mix(hole.z, at.y, sink), at.z)
  const material = quality === 'low' ? new MeshLambertNodeMaterial() : new MeshStandardNodeMaterial({ metalness: 0 })
  const local = positionLocal as unknown as Node<'vec3'>
  const world = positionWorld as unknown as Node<'vec3'>
  const deep = hole.x as unknown as F
  // Halfway down they move most, and in the corners not at all.
  const into = attribute('inward', 'vec2') as unknown as Node<'vec2'>
  const chew = hollow.breathes ? into.mul(sin(spot.time.mul(1.7)).mul(0.5).add(0.5).mul(hollow.breathes).mul(sin(deep.mul(Math.PI)))) : null
  material.positionNode = sunk((chew ? local.add(vec3(chew.x, 0, chew.y)) : local) as Node<'vec3'>)
  const painted = hollow.paint({ ...spot, at: vec3(world.x.add(world.y.mul(0.31)), 0, world.z.add(world.y.mul(0.87))).xz as unknown as Node<'vec2'>, deep, bottom: hole.y as unknown as F })
  // The deeper, the less light finds its way down.
  material.colorNode = painted.color.mul(mix(float(1), float(0.34), deep))
  if (painted.glow) material.emissiveNode = painted.glow
  if (material instanceof MeshStandardNodeMaterial) material.roughnessNode = painted.rough ?? float(0.95)
  // Only what can be seen through the opening. Ground hides the rest, but water would not.
  const through = (it: MeshLambertNodeMaterial | MeshStandardNodeMaterial) => {
    const eye = cameraPosition as unknown as Node<'vec3'>
    const share = varying(hole.z).sub(eye.y).div(world.y.sub(eye.y).min(-0.001)).clamp(0, 1)
    it.maskNode = open(mix(eye.xz, world.xz, share) as unknown as Node<'vec2'>, -0.2).greaterThan(0.5)
    it.maskShadowNode = bool(true)
  }
  through(material)
  const inside = new Mesh(shape, material)
  inside.renderOrder = ORDER.inside
  inside.castShadow = inside.receiveShadow = true

  let spikes: Mesh | null = null
  if (hollow.spikes) {
    const iron = quality === 'low' ? new MeshLambertNodeMaterial({ color: hollow.spikes }) : new MeshStandardNodeMaterial({ color: hollow.spikes, roughness: LOW, metalness: 0.55 })
    iron.positionNode = sunk(local)
    through(iron)
    spikes = new Mesh(spikesIn(cells, has, floor, down, rimAt), iron)
    spikes.renderOrder = ORDER.inside
    spikes.castShadow = spikes.receiveShadow = true
  }

  const shut = new MeshBasicNodeMaterial({ alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -20 })
  shut.colorWrite = false
  shut.opacityNode = open()
  const lid = new Mesh(lidShape, shut)
  lid.renderOrder = ORDER.lid
  return { inside, spikes, lid, dispose: () => { for (const it of [inside, spikes, lid]) if (it) { it.removeFromParent(); it.geometry.dispose(); (it.material as MeshBasicNodeMaterial).dispose() } } }
}

/** All of them in one shape. */
function spikesIn(cells: readonly (readonly [number, number])[], has: ReadonlySet<string>, floor: number, down: number, rimAt: (x: number, z: number) => number): BufferGeometry {
  const cone = new ConeGeometry(1, 1, 5, 1, true).translate(0, 0.5, 0).toNonIndexed()
  const [from, normal] = [cone.getAttribute('position'), cone.getAttribute('normal')]
  const [positions, normals, holes]: [number[], number[], number[]] = [[], [], []]
  const [matrix, turn, p, up] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3(0, 1, 0)]
  const add = (x: number, y: number, z: number, to: Vector3, long: number) => {
    matrix.compose(p.set(x, y, z), turn.setFromUnitVectors(up, to.normalize()), new Vector3(0.045, long, 0.045))
    const [at, n, rim] = [new Vector3(), new Vector3(), rimAt(x, z)]
    for (let i = 0; i < from.count; i++) {
      at.fromBufferAttribute(from as BufferAttribute, i).applyMatrix4(matrix)
      n.fromBufferAttribute(normal as BufferAttribute, i).applyQuaternion(turn)
      positions.push(at.x, at.y, at.z)
      normals.push(n.x, n.y, n.z)
      holes.push(0, 0, rim)
    }
  }
  for (const [x, z] of cells) {
    for (let i = 0; i < 9; i++) {
      const r = (salt: number) => hash(x, z, i * 5 + salt)
      add(x + (i % 3 + 0.25 + r(1) * 0.5) / 3, floor - 0.02, z + (Math.floor(i / 3) + 0.25 + r(2) * 0.5) / 3, new Vector3(r(3) - 0.5, 2.4, r(4) - 0.5), 0.26 + r(5) * 0.2)
    }
    for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
      if (has.has(`${x + dx},${z + dz}`)) continue
      for (let i = 0; i < 4; i++) {
        const r = (salt: number) => hash(x * 4 + dx, z * 4 + dz, i * 5 + salt)
        const [along, y] = [0.12 + (i + r(1) * 0.8) / 4 * 0.85, floor + down * (0.25 + r(2) * 0.45)]
        add(dx === 0 ? x + along : x + (dx > 0 ? 1 : 0), y, dz === 0 ? z + along : z + (dz > 0 ? 1 : 0), new Vector3(-dx + (r(3) - 0.5) * 0.4, 0.35, -dz + (r(4) - 0.5) * 0.4), 0.17 + r(5) * 0.1)
      }
    }
  }
  cone.dispose()
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3)).setAttribute('normal', new Float32BufferAttribute(normals, 3)).setAttribute('hole', new Float32BufferAttribute(holes, 3))
}
