// Hair made by code: locks that grow on the head of a model, whatever its shape. Every style is a few lines in HAIR.
import { BufferAttribute, BufferGeometry, MathUtils, Ray, Vector3 } from 'three/webgpu'

/** The head hair grows on, measured on the model as it stands in the file. x is to its left, y up, z to the front. */
export interface Scalp {
  middle: Vector3
  /** Half the height of the head, from the chin to the top. */
  half: number
  /** How far the skin is from the middle in a direction. */
  reach(direction: Vector3): number
}
const [ACROSS, DOWN] = [72, 36]
/** Measures a head. `corners` are the triangles of the skin that move with the head, three points each. */
export function scalpOf(corners: Vector3[]): Scalp {
  const [low, high] = [Math.min(...corners.map((p) => p.y)), Math.max(...corners.map((p) => p.y))]
  const top = corners.filter((p) => p.y > MathUtils.lerp(low, high, 0.6))
  const middle = new Vector3(0, (low + high) / 2, (Math.max(...top.map((p) => p.z)) + Math.min(...top.map((p) => p.z))) / 2)
  const at = (a: number, d: number) => MathUtils.clamp(d, 0, DOWN) * ACROSS + ((a + ACROSS) % ACROSS)
  const [ray, hit] = [new Ray(middle), new Vector3()]
  // From the inside: ears stick out of the hair, they do not lift it.
  let far = Array.from({ length: ACROSS * (DOWN + 1) }, (_, i) => {
    const [a, d] = [((i % ACROSS) / ACROSS) * Math.PI * 2, (Math.floor(i / ACROSS) / DOWN) * Math.PI]
    ray.direction.set(Math.sin(a) * Math.sin(d), Math.cos(d), Math.cos(a) * Math.sin(d))
    let nearest = Infinity
    for (let k = 0; k < corners.length; k += 3) if (ray.intersectTriangle(corners[k]!, corners[k + 1]!, corners[k + 2]!, false, hit)) nearest = Math.min(nearest, hit.distanceTo(middle))
    return nearest
  })
  // The neck is a hole: what is around it closes it.
  for (let round = 0; round < DOWN && far.includes(Infinity); round++) far = far.map((n, i) => {
    if (n !== Infinity) return n
    const [a, d] = [i % ACROSS, Math.floor(i / ACROSS)]
    const near = [far[at(a - 1, d)]!, far[at(a + 1, d)]!, far[at(a, d - 1)]!, far[at(a, d + 1)]!].filter((m) => m !== Infinity)
    return near.length > 0 ? near.reduce((x, y) => x + y, 0) / near.length : n
  })
  return {
    middle, half: (high - low) / 2,
    reach(direction) {
      const [x, y] = [((Math.atan2(direction.x, direction.z) / (2 * Math.PI) + 1) % 1) * ACROSS, (Math.acos(MathUtils.clamp(direction.y, -1, 1)) / Math.PI) * DOWN]
      const [i, j, s, t] = [Math.floor(x), Math.floor(y), x - Math.floor(x), y - Math.floor(y)]
      return MathUtils.lerp(MathUtils.lerp(far[at(i, j)]!, far[at(i + 1, j)]!, s), MathUtils.lerp(far[at(i, j + 1)]!, far[at(i + 1, j + 1)]!, s), t)
    },
  }
}

type Patch = (angle: number) => readonly [top: number, bottom: number] | null
export interface HairStyle {
  id: string
  name: string
  /** How many locks, how long and how wide they are. Lengths count half heads. */
  locks: number
  long: number
  wide: number
  /** How far the hair stands off the head. */
  lift: number
  /** How crooked every lock is. */
  curl?: number
  /** Which way hair wants to go at a place, both as seen from the middle of the head. */
  flow(at: Vector3, out: Vector3): void
  /** Pulls the hair together at the back of the head, in this direction from its middle, and what hangs from there. */
  tied?: { at: [number, number, number]; tail: number; knot?: boolean }
  /** No lock goes further down than this, -1 is the chin. */
  ends?: number
  /** Hair grows above this height, by the angle from the front: 0 is the forehead, 180 the back. */
  line?(angle: number): number
  /** Nothing grows above this height: 1 is the top of the head. */
  bald?: number
  /** For beards: the patches it is made of, such as one below the nose and one on the chin. Each says from where down to where it grows at an angle, or null. */
  patches?: readonly Patch[]
}
const curve = (angle: number, ...points: [number, number][]): number => {
  for (let i = 1; i < points.length; i++) if (angle <= points[i]![0]) return MathUtils.lerp(points[i - 1]![1], points[i]![1], MathUtils.smoothstep(angle, points[i - 1]![0], points[i]![0]))
  return points.at(-1)![1]
}
/** Where hair begins on a head: high on the forehead, down in front of the ears, around them, and low at the neck. */
const hairline = (angle: number) => curve(angle, [0, 0.62], [35, 0.6], [58, 0.42], [74, 0.02], [88, 0.12], [112, 0.02], [135, -0.35], [180, -0.42])
const beardline = (angle: number) => curve(angle, [0, -0.62], [22, -0.42], [45, -0.36], [70, 0.02], [80, 0.05])

/** Whiskers all along the jaw. */
const jaw: Patch = (angle) => (angle < 78 ? [beardline(angle), -1.02] : null)
/** Between nose and mouth. */
const lip: Patch = (angle) => (angle < 21 ? [-0.375 - angle * 0.002, -0.475 - angle * 0.002] : null)
/** Bald on top, with a ring of hair from ear to ear. */
const ring = (angle: number) => (angle < 62 ? 1.2 : hairline(angle))
export const HAIR: HairStyle[] = [
  { id: 'cropped', name: 'Cropped', locks: 260, long: 0.42, wide: 0.13, lift: 0.05, flow: (at, out) => out.set(at.x * 0.5, -0.25, at.z > 0 ? 0.7 : -0.5) },
  { id: 'swept', name: 'Swept back', locks: 210, long: 1.05, wide: 0.17, lift: 0.1, flow: (at, out) => (at.z > -0.55 ? out.set(at.x * 0.35, at.z > 0.35 ? 0.5 : -0.35, -1) : out.set(-at.x * 0.3, -1, 0.45)), ends: -0.82 },
  { id: 'crown', name: 'Bald on top', locks: 420, long: 0.36, wide: 0.13, lift: 0.09, curl: 0.18, flow: (at, out) => out.set(at.x * 0.5, -1, -0.45), line: ring, bald: 0.6 },
  { id: 'long', name: 'Long', locks: 240, long: 2.35, wide: 0.19, lift: 0.09, curl: 0.05, flow: (at, out) => (at.y > 0.62 ? out.set(at.x < 0.12 ? -1 : 1, -0.45, at.z > 0 ? -0.3 : -0.5) : out.set(at.z > 0.1 && Math.abs(at.x) < 0.8 ? Math.sign(at.x) * 0.5 : -at.x * 0.4, -1, at.z > 0 ? -0.5 : at.z < -0.85 ? 0.3 : 0)), ends: -1.6 },
  { id: 'curls', name: 'Curls', locks: 300, long: 0.95, wide: 0.15, lift: 0.17, curl: 0.55, flow: (at, out) => out.set(at.x, -0.35, at.z * 0.6) },
  { id: 'ponytail', name: 'Ponytail', locks: 200, long: 1.5, wide: 0.17, lift: 0.055, flow: (at, out) => out.set(0, 0.3, -1.25).sub(at), tied: { at: [0, 0.3, -1.12], tail: 1.7 } },
  { id: 'bun', name: 'Bun', locks: 200, long: 1.5, wide: 0.17, lift: 0.055, flow: (at, out) => out.set(0, 0.55, -1.1).sub(at), tied: { at: [0, 0.52, -1.05], tail: 0, knot: true } },
]
export const BEARDS: HairStyle[] = [
  { id: 'short', name: 'Short beard', locks: 170, long: 0.2, wide: 0.1, lift: 0.025, flow: (at, out) => out.set(at.x * 0.2, -1, at.z * 0.3), patches: [jaw] },
  { id: 'full', name: 'Full beard', locks: 190, long: 0.62, wide: 0.14, lift: 0.07, curl: 0.12, flow: (at, out) => out.set(-at.x * 0.35, -1, 0.25), patches: [jaw] },
  { id: 'moustache', name: 'Moustache', locks: 700, long: 0.24, wide: 0.055, lift: 0.03, flow: (at, out) => out.set(Math.sign(at.x || 1) * 1.2, -0.75, 0), patches: [lip] },
  { id: 'walrus', name: 'Walrus moustache', locks: 800, long: 0.42, wide: 0.075, lift: 0.055, curl: 0.05, flow: (at, out) => out.set(Math.sign(at.x || 1) * 0.55, -1, 0.1), patches: [lip] },
  { id: 'goatee', name: 'Goatee', locks: 420, long: 0.34, wide: 0.08, lift: 0.045, flow: (at, out) => out.set(-at.x * 1.1, -1, 0.3), patches: [lip, (angle) => (angle < 19 ? [beardline(angle), -1.02] : null)] },
  { id: 'patriarch', name: 'Beard and moustache', locks: 280, long: 0.36, wide: 0.12, lift: 0.045, curl: 0.06, flow: (at, out) => (at.y > -0.55 && at.z > 0.7 ? out.set(Math.sign(at.x || 1), -0.8, 0) : out.set(-at.x * 0.2, -1, 0.25)), patches: [lip, jaw] },
  { id: 'chinstrap', name: 'Sailor', locks: 330, long: 0.3, wide: 0.1, lift: 0.05, flow: (at, out) => out.set(at.x * 0.1, -1, 0.3), patches: [(angle) => (angle < 78 ? [curve(angle, [0, -0.86], [30, -0.8], [55, -0.6], [70, 0.02], [80, 0.05]), -1.02] : null)] },
  { id: 'chops', name: 'Mutton chops', locks: 380, long: 0.3, wide: 0.1, lift: 0.06, curl: 0.1, flow: (at, out) => (at.z > 0.75 ? out.set(Math.sign(at.x || 1) * 1.1, -0.8, 0) : out.set(at.x * 0.3, -1, 0.35)), patches: [lip, (angle) => (angle > 34 && angle < 78 ? [curve(angle, [34, -0.5], [48, -0.36], [70, 0.02], [80, 0.05]), -0.95] : null)] },
]

const SEGMENTS = 11
/** The hair of a style on this head, in the place and size of the model. Its colors are only light and dark. */
export function growHair(style: HairStyle, scalp: Scalp): BufferGeometry {
  const [places, shades, faces]: [number[], number[], number[]] = [[], [], []]
  let seed = 11
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const { patches } = style
  const beard = patches !== undefined
  const line = style.line ?? hairline
  const grows = (at: Vector3) => {
    const angle = Math.abs(MathUtils.radToDeg(Math.atan2(at.x, at.z)))
    return patches ? patches.some((it) => { const patch = it(angle); return patch !== null && at.y < patch[0] && at.y > patch[1] }) : at.y > line(angle) && at.y < (style.bald ?? 2)
  }
  /** Outside of the head, at least `lift` away from the skin. Lower down: outside of the neck. */
  const [direction, tmp] = [new Vector3(), new Vector3()]
  const keepOut = (at: Vector3, lift: number) => {
    const far = at.length()
    if (at.y > -0.9 || beard) {
      const least = scalp.reach(direction.copy(at).divideScalar(far || 1)) / scalp.half + lift
      // On the upper half it lies on the head, further down it hangs.
      if (far < least) at.multiplyScalar(least / far)
      else if (at.y > 0.05 && !beard) at.multiplyScalar(MathUtils.lerp(1, least / far, 0.55))
    } else {
      // The neck gets wider toward the shoulders.
      const least = MathUtils.lerp(0.62, 1.5, MathUtils.smoothstep(-at.y, 1.5, 2.3)) + lift
      const flat = Math.hypot(at.x, at.z + 0.15)
      if (flat < least) { at.x *= least / flat; at.z = (at.z + 0.15) * (least / flat) - 0.15 }
    }
  }
  const point = (at: Vector3, shade: number) => { places.push(at.x, at.y, at.z); shades.push(shade, shade, shade) }
  /** A flat lock along a way, thickest in its middle. */
  const lock = (way: Vector3[], wide: number, tone: number, out: (at: Vector3, into: Vector3) => Vector3) => {
    const first = places.length / 3
    const [along, away, side] = [new Vector3(), new Vector3(), new Vector3()]
    way.forEach((at, i) => {
      const t = i / (way.length - 1)
      along.subVectors(way[Math.min(way.length - 1, i + 1)]!, way[Math.max(0, i - 1)]!).normalize()
      out(at, away)
      side.crossVectors(along, away).normalize()
      away.crossVectors(side, along).normalize()
      const w = (wide / 2) * Math.min(1, 0.55 + t * 2) * Math.sqrt(Math.max(0.02, 1 - t ** 3))
      const shade = tone * MathUtils.lerp(0.62, 1.08, MathUtils.smoothstep(t, 0, 0.5))
      point(tmp.copy(at).addScaledVector(side, -w).addScaledVector(away, -w * 0.45), shade * 0.72)
      point(tmp.copy(at).addScaledVector(away, w * 0.3), shade)
      point(tmp.copy(at).addScaledVector(side, w).addScaledVector(away, -w * 0.45), shade * 0.72)
      if (i === 0) return
      const n = first + i * 3
      for (const k of [0, 1]) faces.push(n + k - 3, n + k - 2, n + k, n + k - 2, n + k + 1, n + k)
    })
  }
  const fromMiddle = (at: Vector3, into: Vector3) => into.copy(at).setY(at.y < -0.6 ? 0 : at.y).normalize()

  // A layer close to the skin, so that nothing shines through between the locks. Its edge is the hairline, a little ragged.
  const [columns, rows] = [96, 14]
  const first = places.length / 3
  const skin = (a: number, d: number) => {
    const at = new Vector3(Math.sin(a) * Math.sin(d), Math.cos(d), Math.cos(a) * Math.sin(d))
    return at.multiplyScalar(scalp.reach(at) / scalp.half)
  }
  const reaches = (a: number, y: number): number => {
    let d = 0
    while (d < Math.PI - 0.02 && skin(a, d).y > y) d += 0.02
    return d
  }
  for (const patch of patches ?? [null]) {
    const begin = places.length / 3
    let before = false
    for (let i = 0; i <= columns; i++) {
      const a = (i / columns) * Math.PI * 2
      const angle = Math.abs(MathUtils.radToDeg(Math.atan2(Math.sin(a), Math.cos(a))))
      const here = patch && patch(angle)
      const ragged = Math.sin((i % columns) * 12.9) * (patch === lip ? 0.008 : 0.025)
      const edge = patch && !here ? 0 : reaches(a, (here ? here[0] : line(angle)) + ragged)
      const [from, to] = beard ? [edge, here ? Math.max(edge, reaches(a, here[1])) : edge] : [style.bald === undefined ? 0 : Math.min(edge, reaches(a, style.bald)), edge]
      for (let j = 0; j <= rows; j++) {
        const at = skin(a, MathUtils.lerp(from, to, j / rows))
        // At the edge it lies on the skin.
        const rim = beard || style.bald !== undefined ? Math.min(j, rows - j) : rows - j
        point(at.multiplyScalar(1 + (beard ? 0.006 : 0.04) * Math.min(1, 0.25 + rim * 0.4)), 0.5)
      }
      const grown = patch ? here !== null : style.bald === undefined || edge > from
      if (i > 0 && before && grown) for (let j = 0; j < rows; j++) {
        const n = begin + (i - 1) * (rows + 1) + j
        faces.push(n, n + 1, n + rows + 1, n + rows + 1, n + 1, n + rows + 2)
      }
      before = grown
    }
  }

  const last = places.length / 3

  // Spread evenly over the head, so that there are no gaps.
  const roots: Vector3[] = []
  const tries = style.locks * (beard ? 7 : 2)
  for (let i = 0; i < tries; i++) {
    const y = 1 - (2 * (i + 0.5)) / tries
    const [flat, a] = [Math.sqrt(1 - y * y), i * 2.399963]
    const at = new Vector3(Math.sin(a) * flat, y, Math.cos(a) * flat)
    at.multiplyScalar(scalp.reach(at) / scalp.half)
    if (grows(at)) roots.push(at)
  }
  // From the bottom up: the upper locks lie on the lower ones.
  roots.sort((a, b) => a.y - b.y)
  const knot = style.tied ? new Vector3(...style.tied.at).normalize() : null
  knot?.multiplyScalar(scalp.reach(knot) / scalp.half + 0.07)
  const wish = new Vector3()
  roots.forEach((root, index) => {
    const long = style.long * MathUtils.lerp(0.8, 1.2, random())
    const lift = style.lift * MathUtils.lerp(0.45, 1.1, index / roots.length) * MathUtils.lerp(0.75, 1.25, random())
    const [phase, tone, step] = [random() * 6.28, MathUtils.lerp(0.78, 1.15, random()), long / SEGMENTS]
    const at = root.clone()
    const way: Vector3[] = [at.clone()]
    const going = new Vector3()
    const curl = style.curl ?? 0.02
    for (let i = 1; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS
      if (knot && at.distanceTo(knot) < step) { way.push(knot.clone().lerp(at, 0.12)); break }
      style.flow(at, wish)
      wish.normalize()
      // Hair cannot go into the head: only what lies along the skin counts.
      const out = tmp.copy(at).normalize()
      if (at.y > -0.7) wish.addScaledVector(out, -wish.dot(out) * 0.9)
      wish.x += Math.sin(phase + t * 9) * curl * 2
      wish.y += Math.cos(phase * 1.7 + t * 10) * curl * 1.4
      wish.z += Math.sin(phase * 2.3 + t * 8) * curl
      going.lerp(wish.normalize(), i === 1 ? 1 : 0.75).normalize()
      at.addScaledVector(going, step)
      keepOut(at, lift * Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5) * (1 + curl * Math.sin(phase + t * 7)))
      // Nothing hangs into the eyes.
      if (!beard && at.z > 0.4 && at.y < 0.3 && Math.abs(at.x) < 0.5) break
      if (at.y < (style.ends ?? (beard ? -3 : -0.95))) break
      way.push(at.clone())
    }
    if (way.length > 3) lock(way, style.wide * MathUtils.lerp(0.75, 1.3, random()), tone, fromMiddle)
  })
  if (knot && style.tied) {
    if (style.tied.knot) for (let i = 0; i < 26; i++) {
      // Wound around itself.
      const [turn, tilt, size] = [random() * 6.28, (random() - 0.5) * 2.4, 0.27 * MathUtils.lerp(0.8, 1.1, random())]
      const middle = knot.clone().add(tmp.set(0, 0.04, -0.14))
      const way = Array.from({ length: SEGMENTS + 1 }, (_, k) => {
        const a = turn + (k / SEGMENTS) * 3.4
        return new Vector3(Math.cos(a) * size, Math.sin(a) * size, Math.sin(tilt) * size * 0.8).applyAxisAngle(new Vector3(0, 1, 0), tilt * 0.8).add(middle)
      })
      lock(way, 0.15, MathUtils.lerp(0.8, 1.12, random()), (at, into) => into.copy(at).sub(middle).normalize())
    }
    else for (let i = 0; i < 34; i++) {
      const [a, r, long] = [random() * 6.28, Math.sqrt(random()), style.tied.tail * MathUtils.lerp(0.7, 1.05, random())]
      const way = Array.from({ length: SEGMENTS + 1 }, (_, k) => {
        const t = k / SEGMENTS
        // Out to the back, then down, widest in the middle.
        const spread = (0.05 + 0.17 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.8)) * r
        return new Vector3(Math.cos(a) * spread, 0.1 * Math.sin(t * 3) - long * t ** 1.5, -0.32 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) + Math.sin(a) * spread).add(knot)
      })
      const middle = new Vector3(0, 0, 0)
      lock(way, 0.13, MathUtils.lerp(0.78, 1.15, random()), (at, into) => into.set(at.x - middle.x, 0, at.z - knot.z + 0.25).normalize().addScaledVector(tmp.set(0, 0, -1), 0.3).normalize())
    }
  }
  const geometry = new BufferGeometry()
  const scaled = new Float32Array(places.length)
  for (let i = 0; i < places.length; i += 3) {
    scaled[i] = places[i]! * scalp.half + scalp.middle.x
    scaled[i + 1] = places[i + 1]! * scalp.half + scalp.middle.y
    scaled[i + 2] = places[i + 2]! * scalp.half + scalp.middle.z
  }
  geometry.setAttribute('position', new BufferAttribute(scaled, 3))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(shades), 3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  // The layer is round like the head. Its slivers at the crown and the edges have no direction of their own, and would shine as bright dots.
  const normals = geometry.getAttribute('normal')
  for (let i = first; i < last; i++) {
    tmp.set(places[i * 3]!, places[i * 3 + 1]!, places[i * 3 + 2]!).normalize()
    normals.setXYZ(i, tmp.x, tmp.y, tmp.z)
  }
  return geometry
}
