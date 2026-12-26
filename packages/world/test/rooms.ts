// Small places to walk through in tests.
import type { GroundPlan, Shape } from '../src/index.ts'

export const floor = (size: [number, number], height = 0): Shape => ({ kind: 'floor', area: { at: [size[0] / 2, size[1] / 2], size }, height })
export const wall = (from: [number, number], to: [number, number], thickness = 1, bottom = 0): Shape => {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
  return { kind: 'solid', area: { at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], size: [Math.hypot(dx, dy), thickness], turn: (Math.atan2(dy, dx) * 180) / Math.PI }, bottom, top: bottom + 10, blocks: 'sight' }
}
export const block = (at: [number, number], size: [number, number], top = 3): Shape => ({ kind: 'solid', area: { at, size }, bottom: 0, top, blocks: 'movement' })

/** A bridge from west to east, 10 feet up, with a ramp at each end and a path from north to south below. */
export const bridge = (): GroundPlan => ({
  size: [20, 12],
  shapes: [
    floor([20, 12]),
    { kind: 'slope', area: { at: [3, 6], size: [4, 2] }, from: 0, to: 10 },
    { kind: 'floor', area: { at: [10, 6], size: [10, 2] }, height: 10 },
    { kind: 'slope', area: { at: [17, 6], size: [4, 2], turn: 180 }, from: 0, to: 10 },
  ],
})
/** Five floors around one pillar: each quarter turn rises 5 feet. */
export const spiral = (): GroundPlan => {
  const shapes: Shape[] = [floor([8, 8])]
  // Four flights around the middle, a full turn is 20 feet.
  const flights: [number, number, number][] = [[4, 1, 0], [7, 4, 90], [4, 7, 180], [1, 4, 270]]
  for (let turn = 0; turn < 5; turn++) flights.forEach(([x, y, angle], i) => {
    const from = turn * 20 + i * 5
    shapes.push({ kind: 'slope', area: { at: [x, y], size: [4, 2], turn: angle }, from, to: from + 5 })
    const corner = ([[7, 1], [7, 7], [1, 7], [1, 1]] as [number, number][])[i]!
    shapes.push({ kind: 'floor', area: { at: corner, size: [2, 2] }, height: from + 5 })
  })
  return { size: [8, 8], shapes }
}
/** Two floors with a hatch between them, and a ladder beside it. */
export const hatch = (): GroundPlan => ({
  size: [10, 10],
  shapes: [floor([10, 10]), { kind: 'floor', area: { at: [5, 5], size: [10, 10] }, height: 10 }, { kind: 'hole', area: { at: [5, 5], size: [2, 2] }, height: 10 }],
  gates: [{ object: 'hatch', shape: { kind: 'floor', area: { at: [5, 5], size: [2, 2] }, height: 10 }, when: ['closed', 'locked'] }],
  links: [{ kind: 'ladder', from: [5, 5, 0], to: [5, 3.5, 10] }],
})
/** Two rooms, and a door in a wall that stands at 45 degrees to the squares. */
export const askew = (): GroundPlan => ({
  size: [12, 12],
  shapes: [floor([12, 12]), wall([-1, 13], [5.3, 6.7], 0.4), wall([6.2, 5.8], [13, -1], 0.4)],
  gates: [{ object: 'door', shape: { kind: 'solid', area: { at: [5.75, 6.25], size: [1.3, 0.4], turn: -45 }, bottom: 0, top: 10, blocks: 'sight' }, when: ['closed', 'locked'], opens: ['closed'] }],
})
