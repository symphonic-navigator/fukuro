// Dice with twenty and with ten sides, without any library: their shape, how it falls, and how it is drawn on a canvas.
export type V = readonly [number, number, number]
export type M = readonly [V, V, V]
const G = (1 + Math.sqrt(5)) / 2
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (v: V): V => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l] }
export const turned = (m: M, v: V): V => [dot(m[0], v), dot(m[1], v), dot(m[2], v)]
const times = (a: M, b: M): M => {
  const column = (k: 0 | 1 | 2): V => turned(a, [b[0][k], b[1][k], b[2][k]])
  const [x, y, z] = [column(0), column(1), column(2)]
  return [[x[0], y[0], z[0]], [x[1], y[1], z[1]], [x[2], y[2], z[2]]]
}
/** A turn around an axis. */
function around(axis: V, angle: number): M {
  const [x, y, z] = unit(axis)
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  const d = 1 - c
  return [[c + x * x * d, x * y * d - z * s, x * z * d + y * s], [y * x * d + z * s, c + y * y * d, y * z * d - x * s], [z * x * d - y * s, z * y * d + x * s, c + z * z * d]]
}

const CORNERS: V[] = ([[-1, G, 0], [1, G, 0], [-1, -G, 0], [1, -G, 0], [0, -1, G], [0, 1, G], [0, -1, -G], [0, 1, -G], [G, 0, -1], [G, 0, 1], [-G, 0, -1], [-G, 0, 1]] satisfies V[]).map(unit)
const SIDES = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]] as const
export interface Side { number: number; corners: readonly V[]; out: V; right: V; up: V }
/** Numbers lie as on a real die: opposite sides add up to 21. */
export const DIE: Side[] = (() => {
  const plain = SIDES.map((side) => {
    const corners = side.map((i) => CORNERS[i]!) as [V, V, V]
    const [a, b, c] = corners
    const out = unit([a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]])
    const lean = dot(a, out)
    const up = unit([a[0] - out[0] * lean, a[1] - out[1] * lean, a[2] - out[2] * lean])
    return { number: 0, corners, out, up, right: cross(up, out) }
  })
  let next = 1
  for (const i of [0, 12, 5, 7, 16, 9, 2, 14, 4, 18, 6, 10, 1, 8, 3, 11, 13, 15, 17, 19]) {
    const side = plain[i]!
    if (side.number > 0) continue
    side.number = next % 2 ? next : 21 - next
    plain.find((other) => dot(other.out, side.out) < -0.99)!.number = 21 - side.number
    next++
  }
  return plain
})()
/** A ten-sided die: two crowns of five kites. Numbers from 0 to 9, opposite sides add up to 9. */
export const TEN: Side[] = (() => {
  // The rim goes up and down by just so much that the four corners of a kite lie in one plane.
  const lean = Math.cos(Math.PI / 5)
  const rim = (i: number): V => [Math.cos((i * Math.PI) / 5), Math.sin((i * Math.PI) / 5), ((i % 2 ? 1 : -1) * (1 - lean)) / (1 + lean)]
  return [1, 7, 5, 9, 3].flatMap((number, k) => {
    const tip: V = [0, 0, 1]
    const corners = [tip, rim(2 * k - 1), rim(2 * k), rim(2 * k + 1)] as const
    const [a, b, c, d] = corners
    const across = cross([c[0] - a[0], c[1] - a[1], c[2] - a[2]], [d[0] - b[0], d[1] - b[1], d[2] - b[2]])
    const out = unit(dot(across, c) < 0 ? [-across[0], -across[1], -across[2]] : across)
    const up = unit([a[0] - c[0], a[1] - c[1], a[2] - c[2]])
    const away = (v: V): V => [-v[0], -v[1], -v[2]]
    const side = { number, corners, out, up, right: cross(up, out) }
    // The opposite side: everything seen through the middle.
    return [side, { number: 9 - number, corners: corners.map(away), out: away(out), up: away(up), right: cross(away(up), away(out)) }]
  })
})()
/** Any even body: `outs` says where its sides look, and the corners that lie farthest that way belong to the side. */
function body(corners: readonly V[], outs: readonly V[], numbers: (side: number) => number, square = false): Side[] {
  return outs.map((to, i) => {
    const out = unit(to)
    const far = Math.max(...corners.map((c) => dot(c, out)))
    const own = corners.filter((c) => dot(c, out) > far - 1e-6)
    const middle = own.reduce<V>((sum, c) => [sum[0] + c[0] / own.length, sum[1] + c[1] / own.length, sum[2] + c[2] / own.length], [0, 0, 0])
    const [x0, y0, z0] = [own[0]![0] - middle[0], own[0]![1] - middle[1], own[0]![2] - middle[2]]
    const first = unit([x0, y0, z0])
    const beside = cross(out, first)
    const angle = (c: V) => { const a = Math.atan2(dot(c, beside), dot(c, first)); return a < -1e-6 ? a + 2 * Math.PI : a }
    const round = own.toSorted((a, b) => angle(a) - angle(b))
    // A number stands under a corner, but in a square it stands along the edge.
    const up = square ? unit([first[0] + beside[0], first[1] + beside[1], first[2] + beside[2]]) : first
    return { number: numbers(i), corners: round, out, up, right: cross(up, out) }
  })
}
const AXES: V[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
const EIGHT: V[] = [[1, 1, 1], [-1, -1, -1], [-1, 1, 1], [1, -1, -1], [1, -1, 1], [-1, 1, -1], [1, 1, -1], [-1, -1, 1]]
const FOUR: V[] = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]
/** Sides in pairs that lie opposite each other: together they are one more than there are numbers. */
const paired = (most: number) => (i: number): number => { const low = (i >> 1) + 1; return i % 2 ? most + 1 - low : low }
const cube = (numbers: (side: number) => number): Side[] => body(EIGHT.map(unit), AXES, numbers, true)
const SOLIDS: Record<number, Side[]> = {
  // There is no body with two or three sides: a cube has each number several times.
  2: cube((i) => (i % 2) + 1), 3: cube((i) => { const n = paired(6)(i); return n > 3 ? 7 - n : n }),
  4: body(FOUR.map(unit), FOUR.map(([x, y, z]): V => [-x, -y, -z]), (i) => i + 1),
  6: cube(paired(6)), 8: body(AXES, EIGHT, paired(8)), 10: TEN,
  // Its corners lie where the twenty-sided die has its sides.
  12: body(DIE.map((s) => s.out), CORNERS.flatMap((c, i) => (CORNERS.findIndex((o) => dot(o, c) < -0.99) > i ? [c, [-c[0], -c[1], -c[2]] satisfies V] : [])), paired(12)),
  20: DIE,
}
/** The die with so many sides, or null if there is none. A ten-sided one has 0 where the ten is. */
export const solid = (sides: number): Side[] | null => SOLIDS[sides] ?? null
/** What two ten-sided dice show for a number from 1 to 100: "00" and "0" are the hundred. */
export const tenths = (number: number): { tens: number; ones: number } => ({ tens: Math.floor(number / 10) % 10, ones: number % 10 })
/** The paint for both of them, one letter for each side from 0 to 9, if `goal` or more is needed. A ten is painted by most of its numbers; the side that ends on top says what came of it. */
export function tenthFaces(number: number, goal: number): { tens: string; ones: string } {
  const top = tenths(number)
  const letter = (good: boolean) => (good ? 'h' : 'm')
  const sides = Array.from({ length: 10 }, (_, i) => i)
  return {
    tens: sides.map((i) => letter(i === top.tens ? number >= goal : i * 10 + 5 >= goal)).join(''),
    ones: sides.map((i) => (i === top.ones ? letter(number >= goal) : ' ')).join(''),
  }
}
/** The die with a number towards the viewer, upright. One with few sides leans a little: straight from above it would be a flat square. */
export function showing(number: number, sides: Side[] = DIE): M {
  const side = sides.find((s) => s.number === number)!
  const upright: M = [side.right, side.up, side.out]
  return sides.length > 6 ? upright : times(around([-1, 0.7, 0], sides.length === 4 ? 0.42 : 0.38), upright)
}

/** When it touches the table, as shares of the whole fall. */
export const BOUNCES = [0.42, 0.7, 0.88, 1]
export interface Fall { matrix: M; /** Share of the way that is done. */ way: number; /** 0 on the table, 1 at the highest point. */ height: number }
/** A fall that ends on a number. The result is known before; the tumbling is worked out backwards from it. `t` runs from 0 to 1. */
export function falling(number: number, t: number, direction: { x: number; y: number }, sides: Side[] = DIE): Fall {
  const rest = 1 - Math.max(0, Math.min(1, t))
  const last = BOUNCES.findIndex((b) => t < b)
  const [from, to] = [last <= 0 ? 0 : BOUNCES[last - 1]!, last < 0 ? 1 : BOUNCES[last]!]
  const u = last < 0 ? 1 : (t - from) / (to - from)
  // It comes in from above and jumps lower each time.
  const height = last < 0 ? 0 : last === 0 ? 1 - u * u : 4 * u * (1 - u) * [0, 0.42, 0.16, 0.04][last]!
  // Rolling forward, with a twist that dies away.
  const length = Math.hypot(direction.x, direction.y) || 1
  const roll = around([-direction.y / length, direction.x / length, 0.18], rest ** 1.7 * 15)
  return { matrix: times(roll, showing(number, sides)), way: 1 - rest ** 2.1, height }
}
export const idle = (seconds: number): M => times(around([1, 0.35, 0], 0.55 + Math.sin(seconds * 0.5) * 0.5), around([0.15, 1, 0.1], seconds * 0.55))

export type Rgb = readonly [number, number, number]
export interface Paint { side: Rgb; ink: string }
const LIGHT = unit([-0.45, 0.75, 0.8])
const GLINT = unit([-0.25, 0.42, 1.35])
/** Draws the die around 0,0 with a radius of 1; y points up. */
export function drawDie(g: CanvasRenderingContext2D, matrix: M, paint: (number: number) => Paint, options: { font: string; /** Only this side stays bright. */ lit?: { number: number; amount: number } | undefined; sides?: Side[]; /** What stands on a side, if not its number. */ write?: (number: number) => string }): void {
  const { sides = DIE } = options
  for (const { number, corners, out, right, up } of sides) {
    const n = turned(matrix, out)
    if (n[2] <= 0.02) continue
    const points = corners.map((v) => turned(matrix, v))
    const a = points[0]!
    const mean = (of: V[], k: 0 | 1) => of.reduce((sum, p) => sum + p[k], 0) / of.length
    const rest = points.slice(1)
    const middle: V = [mean(points, 0), mean(points, 1), 0]
    const { side, ink } = paint(number)
    const dark = options.lit && options.lit.number !== number ? 1 - 0.5 * options.lit.amount : 1
    const light = (0.34 + 0.74 * Math.max(0, dot(n, LIGHT))) * dark
    const shine = Math.max(0, dot(n, GLINT)) ** 26 * 110 * dark
    const tone = (k: number) => `rgb(${side.map((v) => Math.round(Math.min(255, v * light * k + shine))).join()})`
    const path = (inset: number) => {
      g.beginPath()
      points.forEach((p, i) => { const [x, y] = [p[0] + (middle[0] - p[0]) * inset, p[1] + (middle[1] - p[1]) * inset]; if (i) g.lineTo(x, y); else g.moveTo(x, y) })
      g.closePath()
    }
    // The edge catches more light than the side: it looks ground, not cut from paper.
    path(0)
    g.fillStyle = g.strokeStyle = tone(1.42)
    g.lineWidth = 0.02
    g.lineJoin = 'round'
    g.fill()
    g.stroke()
    path(0.085)
    const fade = g.createLinearGradient(a[0], a[1], mean(rest, 0), mean(rest, 1))
    fade.addColorStop(0, tone(1.1))
    fade.addColorStop(1, tone(0.82))
    g.fillStyle = fade
    g.fill()
    const [x, y] = [turned(matrix, right), turned(matrix, up)]
    g.save()
    g.transform(x[0], x[1], y[0], y[1], middle[0], middle[1])
    g.scale(0.01, -0.01)
    g.globalAlpha = Math.min(1, n[2] * 1.7) * (0.45 + 0.55 * dark)
    const text = options.write?.(number) ?? (number === 6 || number === 9 ? `${number}.` : String(number))
    // A kite has more room than a triangle.
    g.font = `700 ${(text.length > 1 && !text.endsWith('.') ? 33 : 37) * (sides === DIE ? 1 : sides.length === 6 ? 2 : 1.45)}px ${options.font}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = ink
    g.fillText(text, 0, 3)
    g.restore()
  }
}
