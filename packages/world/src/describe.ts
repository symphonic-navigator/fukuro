// The ground as text, so that somebody without eyes can check a room.
import type { Ground } from './grid.ts'
import { netOf } from './net.ts'
import { CELLS } from './shapes.ts'
import { cutSquares, squareKey } from './squares.ts'
import type { Now } from './ways.ts'

/** Two letters for each square: what it is, and its height divided by 5. One picture for each layer that has something on it. */
export function describeSquares(ground: Ground, now: Now): string {
  const { map } = cutSquares(ground, now)
  const sets = { walls: new Set(map.walls), low: new Set(map.obstacles), rough: new Set(map.difficult), holes: new Set(map.holes ?? []), tight: new Set(map.tight ?? []) }
  const pictures: string[] = []
  for (let layer = 0; layer < Math.max(1, ground.layerCount); layer++) {
    const rows: string[] = []
    let something = false
    for (let y = 0; y < map.height; y++) {
      let row = String(y).padStart(3) + ' '
      for (let x = 0; x < map.width; x++) {
        const key = squareKey(x, y, layer)
        const height = map.heights?.[key]
        const sign = sets.walls.has(key) ? '#' : sets.low.has(key) ? 'o' : sets.holes.has(key) || (layer > 0 && height === undefined) ? ' ' : sets.tight.has(key) ? '%' : sets.rough.has(key) ? '~' : '.'
        something ||= sign !== ' '
        row += sign + (height === undefined || sign === ' ' ? ' ' : Math.abs(Math.round(height / 5)) % 10)
      }
      rows.push(row.trimEnd())
    }
    if (something) pictures.push(`Layer ${layer}\n${rows.join('\n')}`)
  }
  return `# wall, o low obstacle, ~ rough, % squeeze through, . free; the digit is the height in steps of 5 feet\n\n${pictures.join('\n\n')}\n`
}
/** Rooms and passages, as the net knows them. */
export function describeNet(ground: Ground): string {
  const net = netOf(ground)
  const size = new Array<number>(net.gates.length).fill(0)
  for (const room of net.roomOf) if (room >= 0) size[room] = size[room]! + 1
  const at = (id: number) => { const s = ground.spot(id); return `${s.x.toFixed(1)},${s.y.toFixed(1)} at ${ground.heights[id]!.toFixed(0)} ft` }
  const rooms = net.gates.map(({ wall, floor }, i) => `room ${i}: ${Math.round(size[i]! / CELLS ** 2)} squares${wall ? `, doorway of ${ground.gates[wall - 1]!.object}` : ''}${floor ? `, floor of ${ground.gates[floor - 1]!.object}` : ''}`)
  const passages = net.passages.map((p) => `${p.rooms[0]} ${p.link?.oneWay ? '->' : '<->'} ${p.rooms[1]}${p.link ? ` by ${p.link.kind}` : ''}: ${at(p.from)}${p.link ? `, ${at(p.to)}` : ''}`)
  return [...rooms, ...passages].join('\n') + '\n'
}
