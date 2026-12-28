// A shirt below a vest, or the inner side of the vest, comes through it on somebody broad, because each of them follows other places of the skin. So whatever lies below other cloth goes a little deeper in the file. Nobody sees that: the skin below it is not drawn.
type Numbers = ArrayLike<number>
const CELL = 0.012
/** How far below another layer something still belongs to it, how far beside, and how deep it goes, in meters. */
const [LEAST, MOST, BESIDE, DEEP] = [-0.004, 0.03, 0.008, 0.012]

/** `shown`: triangles that one sees. They stay where they are, and cover what lies below them. */
export function tuckIn(from: Numbers, point: Numbers, triangles: Numbers, shown: Uint8Array): { place: Float32Array; tucked: number } {
  const place = Float32Array.from(from)
  const many = place.length / 3
  const cells = new Map<string, number[]>()
  const [middle, looks] = [new Float32Array(triangles.length), new Float32Array(triangles.length)]
  const beside: Set<number>[] = Array.from({ length: many }, () => new Set())
  const open = new Uint8Array(many)
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => point[triangles[t + k]!]!) as [number, number, number]
    for (const [i, j] of [[a, b], [b, c], [c, a]] as const) { beside[i]!.add(j); beside[j]!.add(i) }
    if (!shown[t / 3]) continue
    const at = (p: number, k: number) => place[p * 3 + k]!
    const [u, v] = [[0, 1, 2].map((k) => at(b, k) - at(a, k)), [0, 1, 2].map((k) => at(c, k) - at(a, k))] as [number[], number[]]
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!]
    const long = Math.hypot(...n) || 1
    for (let k = 0; k < 3; k++) { middle[t + k] = (at(a, k) + at(b, k) + at(c, k)) / 3; looks[t + k] = n[k]! / long }
    for (const p of [a, b, c]) open[p] = 1
    const key = [0, 1, 2].map((k) => Math.floor(middle[t + k]! / CELL)).join()
    const list = cells.get(key)
    if (list) list.push(t); else cells.set(key, [t])
  }
  /** Where each point goes, as a part of `DEEP`. */
  let way = new Float32Array(many * 3)
  let tucked = 0
  const reach = Math.ceil(MOST / CELL)
  for (let p = 0; p < many; p++) {
    if (open[p]) continue
    const [x, y, z] = [place[p * 3]!, place[p * 3 + 1]!, place[p * 3 + 2]!]
    const [cx, cy, cz] = [x, y, z].map((n) => Math.floor(n / CELL)) as [number, number, number]
    let [best, nearest] = [-1, Infinity]
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) for (let k = -reach; k <= reach; k++) for (const t of cells.get(`${cx + i},${cy + j},${cz + k}`) ?? []) {
      const [dx, dy, dz] = [middle[t]! - x, middle[t + 1]! - y, middle[t + 2]! - z]
      const over = dx * looks[t]! + dy * looks[t + 1]! + dz * looks[t + 2]!
      const far = dx * dx + dy * dy + dz * dz
      if (over < LEAST || over > MOST || far - over * over > BESIDE * BESIDE || far >= nearest) continue
      nearest = far
      best = t
    }
    if (best < 0) continue
    tucked++
    for (let k = 0; k < 3; k++) way[p * 3 + k] = -looks[best + k]!
  }
  // It goes down softly, and an edge that one sees stays where it is.
  for (let round = 0; round < 3; round++) way = way.map((it, at) => {
    const p = Math.floor(at / 3)
    if (open[p]) return 0
    let sum = it
    for (const q of beside[p]!) sum += way[q * 3 + (at % 3)]!
    return sum / (beside[p]!.size + 1)
  })
  for (let i = 0; i < place.length; i++) place[i]! += way[i]! * DEEP
  return { place, tucked: tucked / many }
}
