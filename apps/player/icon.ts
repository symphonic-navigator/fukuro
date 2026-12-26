// The icon of a game that has none: a twenty-sided die, in a colour that comes from the ID of the game.
import { createHash } from 'node:crypto'
import { deflateSync } from 'node:zlib'

type Point = [number, number]
type Color = [number, number, number]
/** A round fraction of a circle around the middle, with 0 at the top. */
const at = (sixth: number, radius: number): Point => [0.5 + Math.sin((sixth * Math.PI) / 3) * radius, 0.5 - Math.cos((sixth * Math.PI) / 3) * radius]
const [OUTER, INNER] = [[0, 1, 2, 3, 4, 5].map((n) => at(n, 0.36)), [0, 2, 4].map((n) => at(n, 0.21))] as [Point[], Point[]]
const [a, b, c] = INNER as [Point, Point, Point]
const [p, q, r, s, t, u] = OUTER as [Point, Point, Point, Point, Point, Point]
/** The visible faces, each with how much light it gets. */
const FACES: [Point, Point, Point, number][] = [[a, b, c, 1], [p, q, a, 0.8], [p, u, a, 0.88], [q, b, a, 0.66], [u, c, a, 0.74], [q, r, b, 0.52], [u, t, c, 0.6], [r, s, b, 0.4], [t, s, c, 0.46], [b, c, s, 0.56]]
const side = ([x, y]: Point, [x1, y1]: Point, [x2, y2]: Point): number => (x - x2) * (y1 - y2) - (x1 - x2) * (y - y2)
function inside(at: Point, a: Point, b: Point, c: Point): boolean {
  const [d, e, f] = [side(at, a, b), side(at, b, c), side(at, c, a)]
  return !((d < 0 || e < 0 || f < 0) && (d > 0 || e > 0 || f > 0))
}
function hue(degrees: number): Color {
  const part = (n: number) => { const k = (n + degrees / 30) % 12; return 0.56 - 0.34 * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }
  return [part(0) * 255, part(8) * 255, part(4) * 255]
}
export function drawIcon(id: string, size: number): Buffer {
  const color = hue((createHash('sha256').update(id).digest().readUInt16BE(0) / 65536) * 360)
  const ground: Color = [23, 16, 15]
  const pixel = (x: number, y: number): Color => { const face = FACES.find(([a, b, c]) => inside([x, y], a, b, c)); return face ? (color.map((n) => n * face[3]) as Color) : ground }
  const rows = Buffer.alloc(size * (size * 3 + 1))
  const STEPS = [0.25, 0.75]
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const seen = STEPS.flatMap((dy) => STEPS.map((dx) => pixel((x + dx) / size, (y + dy) / size)))
    for (let i = 0; i < 3; i++) rows[y * (size * 3 + 1) + 1 + x * 3 + i] = Math.round(seen.reduce((sum, it) => sum + it[i]!, 0) / seen.length)
  }
  return png(size, size, rows)
}
const TABLE = Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 })
const crc = (data: Buffer): number => { let sum = 0xffffffff; for (const byte of data) sum = TABLE[(sum ^ byte) & 255]! ^ (sum >>> 8); return (sum ^ 0xffffffff) >>> 0 }
function png(width: number, height: number, rows: Buffer): Buffer {
  const chunk = (name: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(name, 'latin1'), data])
    const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)]
    length.writeUInt32BE(data.length)
    sum.writeUInt32BE(crc(body))
    return Buffer.concat([length, body, sum])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width)
  head.writeUInt32BE(height, 4)
  head.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}
/** Width and height of a PNG, or null if it is none. */
export const sizeOf = (data: Buffer): [number, number] | null => (data.length > 24 && data.toString('latin1', 1, 4) === 'PNG' ? [data.readUInt32BE(16), data.readUInt32BE(20)] : null)
