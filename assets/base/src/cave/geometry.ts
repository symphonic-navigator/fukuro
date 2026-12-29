// Shapes of the cave in meters, collected into few large meshes, and the light of the fungi baked onto them.
import { BufferAttribute, BufferGeometry, Color, Euler, LatheGeometry, Matrix4, Quaternion, SphereGeometry, CylinderGeometry, Vector2, Vector3, Vector4, type Camera } from 'three/webgpu'
import { cells, layers, noise, random } from '@fukuro/render/land'
import { AROUND, caveShell, ceiling, cutHeight, cutPlace, FLOOR_ROWS, ground, innerRadius, inCave, METERS, rim, rocks, SIZE, toMeters } from './shape.ts'

export interface Glow { at: Vector3; color: Color; power: number }
type Triple = [number, number, number]

export const matrix = (at: Triple | Vector3, size: number | Triple = 1, turn: Triple = [0, 0, 0]): Matrix4 => new Matrix4().compose(
  at instanceof Vector3 ? at : new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), typeof size === 'number' ? new Vector3(size, size, size) : new Vector3(...size))
export function warp(geometry: BufferGeometry, change: (v: Vector3) => void): BufferGeometry {
  const p = geometry.getAttribute('position')
  const v = new Vector3()
  for (let i = 0; i < p.count; i++) {
    change(v.fromBufferAttribute(p, i))
    p.setXYZ(i, v.x, v.y, v.z)
  }
  geometry.computeVertexNormals()
  return geometry
}
/** Many copies of small shapes, written into one mesh. */
export class Pile {
  #positions: number[] = []
  #normals: number[] = []
  #colors: number[] = []
  #index: number[] = []
  add(shape: BufferGeometry, place: Matrix4 = new Matrix4(), color: Color = new Color(1, 1, 1)): this {
    const [p, n] = [shape.getAttribute('position'), shape.getAttribute('normal')]
    const first = this.#positions.length / 3
    const v = new Vector3()
    const turned = place.clone().invert().transpose()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(place)
      this.#positions.push(v.x, v.y, v.z)
      v.fromBufferAttribute(n, i).transformDirection(turned)
      this.#normals.push(v.x, v.y, v.z)
      this.#colors.push(color.r, color.g, color.b)
    }
    if (shape.index) for (const i of shape.index.array) this.#index.push(first + i)
    else for (let i = 0; i < p.count; i++) this.#index.push(first + i)
    return this
  }
  build(): BufferGeometry {
    return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(this.#positions), 3)).setAttribute('normal', new BufferAttribute(new Float32Array(this.#normals), 3))
      .setAttribute('color', new BufferAttribute(new Float32Array(this.#colors), 3)).setIndex(this.#index)
  }
}
/** From meters around the middle to squares. */
export function onSquares(geometry: BufferGeometry): BufferGeometry {
  return geometry.scale(1 / METERS, 1 / METERS, 1 / METERS).translate(SIZE[0] / 2, 0, SIZE[1] / 2)
}
/** The steady light at a place: how much, and mostly from where. */
export function lightAt(p: Vector3, n: Vector3 | null, glows: Glow[]): { light: Triple; from: Vector3 } {
  const from = new Vector3()
  const light: Triple = [0, 0, 0]
  const l = new Vector3()
  for (const { at, color, power } of glows) {
    l.copy(at).sub(p)
    const d2 = l.lengthSq() + 0.6
    l.normalize()
    const level = (power / d2 / Math.PI) * (n ? Math.max(0, n.dot(l) * 0.85 + 0.15) : 1)
    light[0] += color.r * level
    light[1] += color.g * level
    light[2] += color.b * level
    from.addScaledVector(l, level * (color.r + color.g + color.b))
  }
  return { light, from: from.lengthSq() > 0 ? from.normalize() : from.set(0, 1, 0) }
}
/** Writes the light of all fungi onto the corners of a mesh, so that it costs nothing while drawing. */
export function bakeGlow(geometry: BufferGeometry, glows: Glow[]): BufferGeometry {
  const [p, n] = [geometry.getAttribute('position'), geometry.getAttribute('normal')]
  const [light, toward] = [new Float32Array(p.count * 3), new Float32Array(p.count * 3)]
  const [v, m] = [new Vector3(), new Vector3()]
  for (let i = 0; i < p.count; i++) {
    const found = lightAt(v.fromBufferAttribute(p, i), m.fromBufferAttribute(n, i), glows)
    light.set(found.light, i * 3)
    toward.set(found.from.toArray(), i * 3)
  }
  return geometry.setAttribute('glow', new BufferAttribute(light, 3)).setAttribute('toward', new BufferAttribute(toward, 3))
}

// ---- rock ----

/** The closed surface of the cave. A step of 2 takes every second point, with the shading of the full shape. */
export function shellGeometry(step = 1): BufferGeometry {
  const { positions, rows } = caveShell()
  const index = new Uint32Array((rows - 1) * AROUND * 6)
  let o = 0
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < AROUND; i++) {
    const [a, b] = [j * AROUND + i, j * AROUND + ((i + 1) % AROUND)]
    index.set([a, b, a + AROUND, b, b + AROUND, a + AROUND], o)
    o += 6
  }
  const full = new BufferGeometry().setAttribute('position', new BufferAttribute(positions.slice(), 3)).setIndex(new BufferAttribute(index, 1))
  full.computeVertexNormals()
  if (step === 1) return full
  const around = AROUND / step
  const taken = Array.from({ length: Math.ceil(rows / step) }, (_, j) => j * step)
  if (taken.at(-1) !== rows - 1) taken.push(rows - 1)
  const [p, n] = [new Float32Array(taken.length * around * 3), new Float32Array(taken.length * around * 3)]
  const normals = full.getAttribute('normal').array
  const thin: number[] = []
  taken.forEach((row, j) => {
    for (let i = 0; i < around; i++) {
      const [from, to] = [(row * AROUND + i * step) * 3, (j * around + i) * 3]
      p.set(positions.subarray(from, from + 3), to)
      n.set(normals.subarray(from, from + 3), to)
      if (j === taken.length - 1) continue
      const [a, b] = [j * around + i, j * around + ((i + 1) % around)]
      thin.push(a, b, a + around, b, b + around, a + around)
    }
  })
  return new BufferGeometry().setAttribute('position', new BufferAttribute(p, 3)).setAttribute('normal', new BufferAttribute(n, 3)).setIndex(thin)
}
export type Part = 'rock' | 'floor' | 'bed'
/** From this depth on, and from this flatness on, the ground is nothing but gravel. The material holds to the same numbers. */
export const BED = -0.15
export const FLAT = 0.93
/** The shell in three parts that share their corners. Dry floor and lake bed need only a fraction of the work that bare rock does. */
export function partsOf(shell: BufferGeometry): Record<Part, BufferGeometry> {
  const [p, n, index] = [shell.getAttribute('position'), shell.getAttribute('normal'), shell.index!.array]
  const lists: Record<Part, number[]> = { rock: [], floor: [], bed: [] }
  for (let t = 0; t < index.length; t += 3) {
    const corners = [index[t]!, index[t + 1]!, index[t + 2]!]
    const all = (test: (i: number) => boolean) => corners.every(test)
    const part = all((i) => p.getY(i) < BED) ? 'bed' : all((i) => n.getY(i) > FLAT && p.getY(i) > 0.02 && p.getY(i) < 1) ? 'floor' : 'rock'
    lists[part].push(...corners)
  }
  const cut = (part: Part) => {
    const geometry = new BufferGeometry().setIndex(lists[part])
    for (const [name, attribute] of Object.entries(shell.attributes)) geometry.setAttribute(name, attribute)
    return geometry
  }
  return { rock: cut('rock'), floor: cut('floor'), bed: cut('bed') }
}
/** From so many sides the shell is prepared. More of them leave out a little more, and keep more lists of corners in memory. */
const SIDES = 12
/** What is left of the shell (on squares) once the walls in the way are lowered. The material cuts to the point, but only after the
 *  chip has worked on every point of the roof, which lies over the whole picture. So the roof is not even drawn. */
export function cutShell(shell: BufferGeometry): { from(tx: number, tz: number): BufferGeometry; dispose(): void } {
  const [p, index] = [shell.getAttribute('position'), shell.index!.array]
  const made: BufferGeometry[] = []
  const [angles, near, waves] = [new Float32Array(p.count), new Float32Array(p.count), new Float32Array(p.count)]
  for (let i = 0; i < p.count; i++) {
    const place = cutPlace(...toMeters(p.getX(i), p.getZ(i)))
    angles[i] = place.angle
    near[i] = place.near
    waves[i] = place.waves
  }
  const make = (side: number): BufferGeometry => {
    const angle = (side / SIDES) * Math.PI * 2
    const below = new Uint8Array(p.count)
    for (let i = 0; i < p.count; i++) {
      const turn = Math.abs(angles[i]! - angle) % (Math.PI * 2)
      // The highest cut of all the cameras that this side serves. And the edge is ragged between the corners, too.
      const away = Math.min(Math.PI, Math.min(turn, Math.PI * 2 - turn) + Math.PI / SIDES)
      if (p.getY(i) * METERS < cutHeight(away, near[i]!, waves[i]!) + 0.3) below[i] = 1
    }
    const list = new Uint32Array(index.length)
    let count = 0
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t]!, index[t + 1]!, index[t + 2]!]
      if (!below[a] && !below[b] && !below[c]) continue
      list[count++] = a
      list[count++] = b
      list[count++] = c
    }
    const kept = new BufferAttribute(list.slice(0, count), 1)
    const geometry = new BufferGeometry().setIndex(kept)
    for (const [name, attribute] of Object.entries(shell.attributes)) geometry.setAttribute(name, attribute)
    return geometry
  }
  return {
    from(tx, tz) {
      const side = (Math.round((Math.atan2(tx, tz) / (Math.PI * 2)) * SIDES) + SIDES) % SIDES
      return (made[side] ??= make(side))
    },
    dispose() { for (const geometry of made) geometry?.dispose() },
  }
}
/** Hides the underside of the floor when one looks over the near rim. */
export function skirtGeometry(): BufferGeometry {
  const { positions } = caveShell()
  const [p, index]: [number[], number[]] = [[], []]
  for (let i = 0; i < AROUND; i++) {
    const o = ((FLOOR_ROWS - 1) * AROUND + i) * 3
    const [x, y, z] = [positions[o]! * 1.004, positions[o + 1]!, positions[o + 2]! * 1.004]
    p.push(x, y + 0.02, z, x, -9, z)
    const [a, b] = [i * 2, ((i + 1) % AROUND) * 2]
    index.push(a, b, a + 1, b, b + 1, a + 1)
  }
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(p), 3)).setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}
const boulder = (seed: number, wide: number, high: number) => warp(new SphereGeometry(1, wide, high), (v) => {
  v.multiplyScalar(0.72 + 0.42 * (1 - cells(v.x * 1.1 + seed, v.y * 1.1, v.z * 1.1 + seed)) + 0.2 * layers(v.x * 1.5 + seed, v.y * 1.5, v.z * 1.5))
  v.y *= 0.72
})
const spike = (seed: number, wide: number, high: number) => warp(new CylinderGeometry(0.06, 1, 1, wide, high).translate(0, 0.5, 0), (v) => {
  const [t, a, far] = [v.y, Math.atan2(v.z, v.x), Math.hypot(v.x, v.z)]
  const r = far ? 0.07 + 0.93 * Math.pow(1 - t, 1.7) + 0.09 * Math.sin(t * 23 + seed) * (1 - t) + 0.16 * noise(Math.cos(a) * 1.4 + seed, t * 4, Math.sin(a) * 1.4) * (1 - t * 0.7) : 0
  v.x = (v.x / (far || 1)) * r + 0.1 * Math.sin(t * 3 + seed) * t
  v.z = (v.z / (far || 1)) * r
})
/** `detail` is the share of rings and segments that round things get. */
export function rockGeometry(detail = 1): BufferGeometry {
  const n = (count: number) => Math.max(4, Math.round(count * detail))
  const pile = new Pile()
  const { boulders, pebbles, spikes } = rocks()
  const [large, small, tall] = [[0, 7.3, 14.6].map((seed) => boulder(seed, n(20), n(14))), boulder(9, detail < 1 ? 5 : 6, detail < 1 ? 3 : 4), [1, 4].map((seed) => spike(seed, n(14), n(18)))]
  boulders.forEach(({ x, z, size, turn, tilt }, i) => pile.add(large[i % 3]!, matrix([x, ground(x, z) + size[0] * 0.12, z], size, [tilt[0], turn, tilt[1]])))
  pebbles.forEach(({ x, z, size, turn, tilt }) => pile.add(small, matrix([x, ground(x, z) + size[0] * 0.15, z], size, [tilt[0], turn, tilt[1]])))
  spikes.forEach(({ x, z, width, height, turn }, i) => pile.add(tall[i % 2]!, matrix([x, ground(x, z) - 0.15, z], [width, height, width], [0, turn, 0])))
  return pile.build()
}
/** Stalactites hang above the picture; they are seen only in the water. */
export function ceilingGeometry(detail = 1): BufferGeometry {
  const next = random(23)
  const pile = new Pile()
  const shapes = [2, 7].map((seed) => spike(seed, detail < 1 ? 5 : 7, detail < 1 ? 5 : 8))
  for (let i = 0; i < 200; i++) {
    const a = next() * 6.283
    const r = Math.sqrt(next()) * 0.9 * rim(a)
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
    const [s, big] = [0.18 + next() * 0.57, next() < 0.15 ? 1.8 : 1]
    pile.add(shapes[i % 2]!, matrix([x, ceiling(x, z) + 0.5, z], [s * big, (1.2 + next() * 2.2) * big, s * big], [Math.PI, next() * 6, 0]))
  }
  return pile.build()
}

// ---- fungi ----

const lathe = (points: [number, number][], around: number) => new LatheGeometry(points.map((p) => new Vector2(...p)), around)
const hue = (h: number, s: number, l: number, level = 1) => new Color().setHSL(((h % 1) + 1) % 1, s, l).multiplyScalar(level)
/** Everything that glows, as one mesh, and the lights it gives. */
export function fungi(detail = 1): { geometry: BufferGeometry; glows: Glow[] } {
  const n = (count: number) => Math.max(5, Math.round(count * detail))
  const next = random(41)
  const between = (a: number, b: number) => a + (b - a) * next()
  const pile = new Pile()
  const glows: Glow[] = []
  const { positions, rows } = caveShell()
  const shell = shellGeometry().getAttribute('normal')
  /** A point on the wall: degrees around, and height. */
  const wall = (degrees: number, y: number) => {
    const i = Math.round((((degrees % 360) + 360) % 360) / 360 * AROUND) % AROUND
    let j = FLOOR_ROWS
    while (j < rows - 1 && positions[(j * AROUND + i) * 3 + 1]! < y) j++
    const o = j * AROUND + i
    return { p: new Vector3().fromArray(positions, o * 3), n: new Vector3().fromBufferAttribute(shell, o) }
  }
  const shelf = warp(lathe([[0.02, -0.1], [0.5, -0.13], [0.85, -0.06], [1, 0.03], [0.93, 0.14], [0.65, 0.25], [0.3, 0.31], [0.01, 0.33]], n(30)), (v) => {
    const a = Math.atan2(v.z, v.x)
    const k = 1 + 0.09 * Math.sin(a * 7) + 0.05 * Math.sin(a * 13 + 1)
    v.set(v.x * k, v.y + 0.05 * Math.sin(a * 9) * Math.hypot(v.x, v.z), v.z * k)
  })
  const cap = lathe([[0.02, -0.18], [0.45, -0.26], [0.86, -0.2], [1, 0.05], [0.94, 0.4], [0.72, 0.74], [0.4, 0.95], [0.01, 1.02]], n(24))
  const stem = warp(new CylinderGeometry(0.09, 0.15, 1, 8, 6).translate(0, 0.5, 0), (v) => { v.x += 0.16 * Math.sin(v.y * 2.6) - 0.082 * v.y })
  const trumpet = lathe([[0.05, 0], [0.07, 0.4], [0.1, 0.7], [0.2, 0.92], [0.36, 1.04], [0.38, 1.06], [0.3, 1], [0.13, 0.86]], n(14))
  const button = new Pile().add(lathe([[0.02, -0.2], [0.86, -0.2], [1, 0.05], [0.72, 0.6], [0.01, 0.85]], n(8)), matrix([0, 1.3, 0])).add(new CylinderGeometry(0.15, 0.25, 1.35, detail < 1 ? 4 : 5, 1, true).translate(0, 0.675, 0)).build()

  const shelves = (degrees: number, y: number, count: number, size: number, h: number, power: number) => {
    const middle = wall(degrees, y)
    for (let i = 0; i < count; i++) {
      const { p, n: out } = wall(degrees + between(-1, 1) * size * 3.6, y + between(-1, 1) * size * 1.5)
      const s = between(0.35, 1) * size * (i ? 1 : 1.25)
      pile.add(shelf, matrix(p.addScaledVector(out, s * 0.25), [s, s * between(0.7, 1.1), s], [between(-0.2, 0.2), next() * 6, between(-0.2, 0.2)]), hue(h + between(-0.05, 0.05), 0.85, 0.5, 2.1))
    }
    glows.push({ at: middle.p.clone().addScaledVector(middle.n.clone().setY(0.15).normalize(), 1.7), color: hue(h, 0.85, 0.55), power })
  }
  shelves(222, 3.6, 13, 1.25, 0.66, 95)
  shelves(262, 2.8, 9, 0.95, 0.76, 58)
  shelves(183, 3.2, 9, 1, 0.8, 55)
  shelves(318, 3, 10, 1, 0.72, 60)
  shelves(100, 3.2, 8, 0.9, 0.6, 42)
  shelves(20, 3.2, 8, 0.9, 0.78, 40)
  const bulb = (x: number, z: number, s: number, h: number, color: number) => {
    const [y, turn] = [ground(x, z), next() * 6]
    pile.add(stem, matrix([x, y - 0.05, z], [s * 1.1, h, s * 1.1], [0, turn, 0]), hue(color - 0.08, 0.5, 0.35, 0.5))
    pile.add(cap, matrix([x, y + h - 0.03, z], [s, s * 0.95, s], [between(-0.2, 0.2), turn, between(-0.2, 0.2)]), hue(color, 0.85, 0.45, 1.9))
  }
  for (const b of [[-8, -5.8, 0.62, 1.7, 0.54], [-8.9, -5.1, 0.42, 1.1, 0.56], [-7.5, -6.6, 0.34, 0.8, 0.52], [-9.2, -6.3, 0.26, 0.55, 0.55], [-1.2, 8.6, 0.55, 1.4, 0.57], [-0.4, 9.3, 0.36, 0.9, 0.58], [-1.9, 9.2, 0.3, 0.6, 0.55],
    [11.2, -8.6, 0.5, 1.3, 0.62], [12, -8, 0.32, 0.8, 0.6], [16.5, 0.6, 0.45, 1.1, 0.55]] as [number, number, number, number, number][]) bulb(...b)
  glows.push({ at: new Vector3(-8.2, 2.7, -5.6), color: hue(0.53, 0.9, 0.5), power: 46 }, { at: new Vector3(-1, 2.4, 8.6), color: hue(0.57, 0.9, 0.5), power: 24 })
  const patch = (cx: number, cz: number, count: number, spread: number, put: (x: number, y: number, z: number) => void) => {
    for (let i = 0; i < count; i++) {
      const [a, r] = [next() * 6.283, next() * spread]
      const [x, z] = [cx + Math.cos(a) * r, cz + Math.sin(a) * r]
      if (inCave(x, z, 0.7) && ground(x, z) > 0.04) put(x, ground(x, z), z)
    }
  }
  for (let i = 0; i < 46; i++) {
    const a = next() * 6.283
    const r = between(0.45, 0.95) * innerRadius(a)
    patch(Math.cos(a) * r, Math.sin(a) * r, 14, 0.9, (x, y, z) => {
      const s = between(0.05, 0.125)
      pile.add(button, matrix([x, y - 0.01, z], [s, s * between(1.2, 2.1), s], [between(-0.2, 0.2), next() * 6, between(-0.2, 0.2)]), hue(0.6 + between(-0.03, 0.08), 0.75, 0.56, 1.1))
    })
  }
  for (const [x, z] of [[7.5, -1.6], [2.7, 8.4], [-7.2, -4.8], [13, -3], [-12.8, 5.6], [6.4, 8.9], [-4.8, 9.6], [10, 3.8]] as const) {
    patch(x, z, 13, 1.4, (px, y, pz) => {
      const s = between(0.4, 0.95)
      pile.add(trumpet, matrix([px, y - 0.03, pz], [s * 0.8, s, s * 0.8], [between(-0.22, 0.22), next() * 6, between(-0.22, 0.22)]), hue(0.46 + between(-0.03, 0.05), 0.8, 0.3, 0.6))
    })
  }
  return { geometry: pile.build(), glows }
}

/** A part of the picture as shares of it: left, top, right, bottom. */
export type Frame = [left: number, top: number, right: number, bottom: number]
const [corner, onLens] = [new Vector4(), new Matrix4()]
/** Which part of the picture some corners take up, with `margin` around it. Null if they are not in it. */
export function frameOf(at: ArrayLike<number>, camera: Camera, margin: number): Frame | null {
  onLens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse.copy(camera.matrixWorld).invert())
  const frame: Frame = [Infinity, Infinity, -Infinity, -Infinity]
  let behind = 0
  for (let i = 0; i < at.length; i += 3) {
    const { x, y, w } = corner.set(at[i]!, at[i + 1]!, at[i + 2]!, 1).applyMatrix4(onLens)
    if (w <= 1e-6) { behind++; continue }
    const [across, down] = [0.5 + x / w / 2, 0.5 - y / w / 2]
    frame[0] = Math.min(frame[0], across)
    frame[1] = Math.min(frame[1], down)
    frame[2] = Math.max(frame[2], across)
    frame[3] = Math.max(frame[3], down)
  }
  if (behind * 3 >= at.length) return null
  // What reaches behind the camera has no edge in the picture.
  if (behind) return [0, 0, 1, 1]
  const cut = (value: number) => Math.min(1, Math.max(0, value))
  const [left, top, right, bottom] = [cut(frame[0] - margin), cut(frame[1] - margin), cut(frame[2] + margin), cut(frame[3] + margin)]
  return left < right && top < bottom ? [left, top, right, bottom] : null
}
