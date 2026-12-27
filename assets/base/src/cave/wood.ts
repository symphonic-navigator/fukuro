// The jetty and the boat, from planks, in meters.
import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, PlaneGeometry } from 'three/webgpu'
import { matrix, Pile, warp } from './geometry.ts'
import { random } from '@fukuro/render/land'
import { DECK, ground, METERS, onDeck, PLANKS, toMeters } from './shape.ts'

const WOOD = ['#7a5a3c', '#6a4c32', '#866646', '#5d4530'].map((c) => new Color(c))
const DARK = new Color('#4a3626')
export function jettyGeometry(): BufferGeometry {
  const next = random(5)
  const between = (a: number, b: number) => a + (b - a) * next()
  const pile = new Pile()
  const plank = new BoxGeometry(0.27, 0.07, 1)
  for (const [x, y] of PLANKS) {
    const [mx, mz] = toMeters(x + 0.5, y + 0.5)
    // Planks lie across the way.
    const across = onDeck(x - 1, y) || onDeck(x + 1, y)
    for (let i = 0; i < 5; i++) {
      const along = (i - 2) * 0.3 + between(-0.01, 0.01)
      pile.add(plank, matrix([mx + (across ? along : 0), DECK - 0.035 + between(-0.012, 0.012), mz + (across ? 0 : along)], [1, 1, METERS + between(-0.1, 0.12)], [0, (across ? 0 : Math.PI / 2) + between(-0.03, 0.03), 0]), WOOD[Math.floor(next() * 4)]!)
    }
    for (const side of [-0.6, 0.6]) pile.add(new BoxGeometry(1.52, 0.13, 0.13), matrix([mx + (across ? 0 : side), DECK - 0.13, mz + (across ? side : 0)], 1, [0, across ? 0 : Math.PI / 2, 0]), DARK)
    if ((x + y) % 2 === 0) for (const side of [-0.84, 0.84]) {
      const [px, pz] = [mx + (across ? 0 : side), mz + (across ? side : 0)]
      const [low, high] = [Math.min(-0.3, ground(px, pz)), DECK + between(0.2, 0.45)]
      if (!onDeck(px / METERS + 19, pz / METERS + 15)) pile.add(new CylinderGeometry(0.085, 0.105, high - low, 8), matrix([px, (low + high) / 2, pz], 1, [between(-0.03, 0.03), 0, between(-0.03, 0.03)]), WOOD[3]!)
    }
  }
  return pile.build()
}
export function boatGeometry(): BufferGeometry {
  const hull = warp(new PlaneGeometry(1, 1, 28, 14), (v) => {
    const [u, a] = [v.x * 2, (v.y + 0.5) * Math.PI]
    const [wide, side] = [0.62 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.4)), 0.7), 0.36 + 0.24 * u * u]
    v.set(u * 1.85, side - (side + 0.26 * (1 - u ** 4)) * Math.pow(Math.sin(a), 0.55), Math.cos(a) * wide)
  })
  const pile = new Pile().add(hull, undefined, WOOD[1]).add(hull, matrix([0, 0.035, 0], [0.965, 1, 0.93]), WOOD[2])
  for (const x of [-0.75, 0.1, 0.9]) pile.add(new BoxGeometry(0.24, 0.04, 1.02), matrix([x, 0.27, 0]), WOOD[2])
  return pile.add(new BoxGeometry(2.5, 0.03, 0.72), matrix([0, 0.1, 0]), WOOD[3]).add(new CylinderGeometry(0.022, 0.022, 2.2, 6), matrix([0.1, 0.36, 0.2], 1, [0, 0.2, 1.5]), WOOD[2]).build()
}
