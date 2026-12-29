// In a large scene only what lies around the picture gets a shadow of the sun, and only the nearest lamps shine.

/** x and depth on the ground, and the height, in squares. */
export type Spot3 = [x: number, height: number, depth: number]
/** The corners of the picture as rays: where each begins, and which way it goes. */
export interface Ray { from: Spot3; along: Spot3 }
export interface Round { x: number; y: number; reach: number }

/** How far away the fog has swallowed everything. */
const FOG = 150

/** The part of a scene that is in the picture, between the ground and `top`, as corners seen from above. Empty if it looks past the scene. */
export function groundSeen(rays: readonly Ray[], size: readonly [number, number], top: number): [number, number][] {
  const spots = rays.flatMap(({ from, along }) => [0, top].map((height): [number, number] => {
    const flat = Math.hypot(along[0], along[2])
    // A ray to the horizon ends in the fog.
    const far = flat < 1e-6 ? Infinity : FOG / flat
    const share = along[1] < -1e-6 ? Math.max(0, Math.min(far, (height - from[1]) / along[1])) : far
    return Number.isFinite(share) ? [from[0] + along[0] * share, from[2] + along[2] * share] : [from[0], from[2]]
  }))
  return clip(hull(spots), size)
}
function hull(spots: [number, number][]): [number, number][] {
  const sorted = [...spots].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (from: [number, number][]) => {
    const line: [number, number][] = []
    for (const p of from) {
      while (line.length > 1) {
        const [a, b] = [line.at(-2)!, line.at(-1)!]
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break
        line.pop()
      }
      line.push(p)
    }
    return line.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}
/** Cuts a shape off at the edges of the scene. */
function clip(shape: [number, number][], size: readonly [number, number]): [number, number][] {
  for (const axis of [0, 1] as const) for (const sign of [1, -1]) {
    const limit = sign > 0 ? size[axis] : 0
    const over = (p: [number, number]) => (p[axis] - limit) * sign
    shape = shape.flatMap((p, i) => {
      const last = shape.at(i - 1)!
      const [a, b] = [over(last), over(p)]
      const cut: [number, number][] = a > 0 !== b > 0 ? [[last[0] + ((p[0] - last[0]) * a) / (a - b), last[1] + ((p[1] - last[1]) * a) / (a - b)]] : []
      return b > 0 ? cut : [...cut, p]
    })
  }
  return shape
}

/** Steps in which the round grows, so that the shadows don't swim while somebody zooms. */
const STEP = 1.25
/**
 * The round piece of ground the sun throws shadows on. The old one stays as long as it covers the picture and is not far too large.
 * `whole`: all of the scene. What is hardly smaller is not worth it: then everything stays as it is.
 */
export function sunRound(seen: readonly (readonly [number, number])[], old: Round | null, whole: Round): Round {
  if (seen.length === 0) return old ?? whole
  const [xs, ys] = [seen.map((p) => p[0]), seen.map((p) => p[1])]
  const [x, y] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
  // Soft edges need a little more than what is seen.
  const need = Math.max(...seen.map((p) => Math.hypot(p[0] - x, p[1] - y))) + 1
  const covers = (round: Round) => seen.every((p) => Math.hypot(p[0] - round.x, p[1] - round.y) + 0.5 <= round.reach)
  if (old && covers(old) && old.reach <= need * STEP ** 3) return old
  // Some room, so that a small move needs no new one.
  const reach = STEP ** Math.ceil(Math.log(need * 1.15) / Math.log(STEP))
  return reach >= whole.reach * 0.85 ? whole : { x, y, reach }
}

/** Whoever shines already stays until another one is nearer by this much, in squares. */
const LOYAL = 3
/**
 * Which lamps shine: the nearest ones. `now` says who sits in which light, by its number; the answer has the same order.
 * With enough lights for all of them, each has its own from the beginning. Whoever stays keeps their light, because a light that changes places has to go out first.
 */
export function nearestLamps(lamps: readonly { x: number; y: number }[], now: readonly (number | null)[], at: { x: number; y: number }, places: number): (number | null)[] {
  if (lamps.length <= places) return Array.from({ length: places }, (_, i) => (i < lamps.length ? i : null))
  const far = (i: number) => Math.hypot(lamps[i]!.x - at.x, lamps[i]!.y - at.y) - (now.includes(i) ? LOYAL : 0)
  const wanted = lamps.map((_, i) => i).sort((a, b) => far(a) - far(b) || a - b).slice(0, places)
  const free = wanted.filter((i) => !now.includes(i))
  return Array.from({ length: places }, (_, place) => {
    const old = now[place] ?? null
    return old !== null && wanted.includes(old) ? old : (free.shift() ?? null)
  })
}

export interface LampTurns { /** Whose light reaches into the picture. */ inside: readonly boolean[]; /** Who had the last turn. */ last: number }
/**
 * Which lamps draw their shadows anew. Each needs six pictures for it, so they take turns, one whenever it is `due`. Nobody sees the
 * shadows of a lamp whose light does not reach into the picture. It gets no turn, and new ones as soon as it does.
 */
export function lampTurns(inside: readonly boolean[], old: LampTurns, due: boolean): LampTurns & { draw: number[] } {
  const came = inside.flatMap((it, i) => (it && !old.inside[i] ? [i] : []))
  if (came.length > 0) return { inside, last: came.at(-1)!, draw: came }
  const next = inside.map((_, i) => (old.last + 1 + i) % inside.length).find((i) => inside[i])
  return due && next !== undefined ? { inside, last: next, draw: [next] } : { inside, last: old.last, draw: [] }
}
