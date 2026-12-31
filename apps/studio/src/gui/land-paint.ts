// The land from above, one pixel for each square: what can be told from the rules alone, and the dark where nobody has been. For the large map and the small one.
import type { PlayerMap } from '@fukuro/crpg'

export type Paint = (x: number, y: number, color: string) => void
export const INK = '23, 16, 15'
/** How dark it is where nobody has been, and where nobody knows of anything. */
const [UNSEEN, UNKNOWN] = [0.34, 0.97]

/** Everything that was on the canvas goes. */
export function paintOn(canvas: HTMLCanvasElement, draw: (paint: Paint) => void): void {
  const context = canvas.getContext('2d')!
  context.clearRect(0, 0, canvas.width, canvas.height)
  draw((x, y, color) => { context.clearRect(x, y, 1, 1); context.fillStyle = color; context.fillRect(x, y, 1, 1) })
}
export function paintSquares(map: PlayerMap, floor: number, paint: Paint): void {
  for (const { x, y, kind } of map.floors[floor]!.squares) paint(x, y, kind === 'wall' ? '#4a3730' : '#a08a68')
}
/** `everything`: the lie of the land is known, and only what nobody can know of stays covered. */
export function paintFog({ size: [width, height], floors }: PlayerMap, floor: number, everything: boolean, paint: Paint): void {
  const { squares, hidden } = floors[floor]!
  const dark = new Map<string, number>()
  // A puddle between stones that nobody can get to is no secret.
  const away = new Set(hidden.map(({ x, y }) => `${x},${y}`))
  for (const { x, y } of hidden) if ([-1, 0, 1].reduce((n, dy) => n + [-1, 0, 1].filter((dx) => away.has(`${x + dx},${y + dy}`)).length, 0) > 3) dark.set(`${x},${y}`, UNKNOWN)
  for (const { x, y, seen } of squares) dark.set(`${x},${y}`, seen ? 0 : UNSEEN)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const own = dark.get(`${x},${y}`)
    // Roofs, walls and water have been seen by whoever stood beside them.
    const beside = () => Math.min(...[-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => dark.get(`${x + dx},${y + dy}`) ?? UNSEEN)))
    paint(x, y, `rgba(${INK}, ${own ?? (everything ? beside() : UNKNOWN)})`)
  }
}
