// Makes a sidecut of long hair: takes away what hangs on the right side of the head, lays the new edge onto the skin, and lets the skin show there.
interface Ref { o: number; n: number; t: 'i8' | 'u8' | 'i16' | 'u16' | 'u32' | 'f32'; s?: number; own?: ArrayLike<number> }
interface Hair { n: number; F: Ref; weld: Ref; idx: Ref; body: Ref }

const smooth = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t) }
/** The middle of the head from ear to ear, and how wide and high the skull is around it. */
const [LEVEL, WIDE, HIGH] = [1.6, 0.084, 0.125]
const skull = (angle: number) => 1 / Math.hypot(Math.sin(angle) / WIDE, Math.cos(angle) / HIGH)
/** The parting goes this far to the right, in radians from the crown. */
const PART = 0.62
/** Where the edge is at this depth, from the crown to the right: along the parting on top, and at the back down behind the ear. */
const edgeAt = (z: number) => -PART - 1.25 * smooth(-0.04, -0.1, z)
/** Combs the hair over: what grows at the middle comes to lie at the new parting, and the left side and the back stay as they are. */
function combed(x: number, y: number, z: number): [number, number] {
  const angle = Math.atan2(x, y - LEVEL)
  if (Math.abs(angle) > 2) return [x, y]
  const to = angle - PART * smooth(1.45, 0.1, angle) * smooth(-2, -0.9, angle) * smooth(-0.1, -0.045, z)
  const far = Math.hypot(x, y - LEVEL) * (skull(to) / skull(angle))
  return [far * Math.sin(to), LEVEL + far * Math.cos(to)]
}
/** How far a place is inside of what is shaved, in meters. */
export function shavedAt(x: number, y: number, z: number): number {
  const angle = Math.atan2(x, y - LEVEL)
  if (y > LEVEL) return (edgeAt(z) - angle) * 0.1
  // Below, everything on the right that does not hang from the back.
  return -0.02 - 0.09 * smooth(-0.03, -0.09, z) - x
}
/** Smaller pieces than this fall to the ground. */
const CRUMB = 260

export function shaveSide<T extends Hair>({ hair, skin, get, plain }: { hair: T; skin: { place: Float32Array; point: ArrayLike<number>; triangles: ArrayLike<number> }; get: (ref: Ref) => Float32Array; plain: (ref: Ref) => ArrayLike<number> }): T & { from: string; shaved: number } {
  const place = get(hair.F)
  const [point, corners] = [plain(hair.weld), plain(hair.idx)]
  for (let i = 0; i < hair.n; i++) { const [x, y] = combed(place[i * 3]!, place[i * 3 + 1]!, place[i * 3 + 2]!); place[i * 3] = x; place[i * 3 + 1] = y }
  const inside = Float32Array.from({ length: hair.n }, (_, i) => shavedAt(place[i * 3]!, place[i * 3 + 1]!, place[i * 3 + 2]!))
  let kept: number[] = []
  for (let t = 0; t < corners.length; t += 3) if ([0, 1, 2].every((k) => inside[point[corners[t + k]!]!]! <= 0)) kept.push(corners[t]!, corners[t + 1]!, corners[t + 2]!)
  // What hangs together.
  const above = Int32Array.from({ length: hair.n }, (_, i) => i)
  const root = (i: number): number => { while (above[i] !== i) i = above[i] = above[above[i]!]!; return i }
  for (let t = 0; t < kept.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => root(point[kept[t + k]!]!)) as [number, number, number]; above[b] = a; above[root(c)] = a }
  const sizes = new Map<number, number>()
  for (let t = 0; t < kept.length; t += 3) { const r = root(point[kept[t]!]!); sizes.set(r, (sizes.get(r) ?? 0) + 1) }
  kept = kept.filter((_, i) => sizes.get(root(point[kept[i - (i % 3)]!]!))! >= CRUMB)

  // The edge bends down to the skin, as hair does where it grows.
  const head: number[] = []
  for (let i = 0; i < skin.place.length; i += 3) if (skin.place[i + 1]! > 1.5) head.push(i)
  const step = hair.F.s ?? 1
  const own = Array.from(place)
  for (let i = 0; i < hair.n; i++) {
    const near = smooth(-0.02, -0.001, inside[i]!)
    const y = place[i * 3 + 1]!
    if (near === 0 || y < 1.52) continue
    let [best, least] = [head[0]!, Infinity]
    for (const p of head) { const far = (skin.place[p]! - place[i * 3]!) ** 2 + (skin.place[p + 1]! - y) ** 2 + (skin.place[p + 2]! - place[i * 3 + 2]!) ** 2; if (far < least) [best, least] = [p, far] }
    const length = Math.sqrt(least) || 1
    // A little above the skin, or strands that cross would vanish in it.
    const share = near * Math.max(0, 1 - 0.002 / length) * smooth(1.52, 1.56, y)
    for (let k = 0; k < 3; k++) own[i * 3 + k]! += (skin.place[best + k]! - place[i * 3 + k]!) * share
  }

  // The skin shows wherever no hair is above it any more.
  const bits = Uint8Array.from(plain(hair.body))
  for (let t = 0; t < skin.triangles.length / 3; t++) {
    const three = [0, 1, 2].map((k) => skin.point[skin.triangles[t * 3 + k]!]! * 3)
    if (three.some((p) => skin.place[p + 1]! > 1.45 && shavedAt(skin.place[p]!, skin.place[p + 1]!, skin.place[p + 2]!) > -0.012)) bits[t >> 3]! |= 128 >> (t & 7)
  }
  return { ...hair, F: { ...hair.F, own: own.map((n) => Math.round(n / step)) }, idx: { ...hair.idx, own: kept }, body: { ...hair.body, own: bits }, from: 'H3', shaved: 1 }
}
