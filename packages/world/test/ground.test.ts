import { describe, expect, it } from 'vitest'
import { along, buildGround, cutSquares, findWay, netOf, placeNear, sees, squareKey, steer, WALKER, type Ground, type Location } from '../src/index.ts'
import { askew, block, bridge, floor, hatch, spiral, wall } from './rooms.ts'

const NOW = { objects: {} }
const at = (g: Ground, x: number, y: number, height = 0): Location => g.locate(x, y, height)!
const heights = (g: Ground, points: Location[]) => points.map((p) => Math.round(g.heightAt(p)))

describe('1. a bridge over a path', () => {
  const g = buildGround(bridge())
  const below = at(g, 10, 6)
  const above = at(g, 10, 6, 10)
  it('has two floors at one place', () => {
    expect(below.layer).not.toBe(above.layer)
    expect([g.heightAt(below), g.heightAt(above)]).toEqual([0, 10])
  })
  it('can be crossed above and below, and nobody confuses the two', () => {
    const under = findWay(g, at(g, 10, 1), at(g, 10, 11), NOW)!
    expect(heights(g, under.points).every((h) => h === 0)).toBe(true)
    expect(under.cost).toBeCloseTo(10, 0)
    const over = findWay(g, at(g, 0.5, 6), above, NOW)!
    expect(heights(g, over.points).at(-1)).toBe(10)
    // From below the bridge to its top it takes the way around over a ramp.
    expect(findWay(g, below, above, NOW)!.cost).toBeGreaterThan(12)
  })
  it('knows on which layer one is halfway', () => {
    const way = findWay(g, at(g, 0.5, 6), at(g, 19.5, 6), NOW)!
    let highest = 0
    for (let spent = 0; spent <= way.cost; spent += 0.25) {
      const here = along(way, spent).at
      expect(g.surfaceAt(here)).toBeGreaterThanOrEqual(0)
      highest = Math.max(highest, g.heightAt(here))
    }
    expect(highest).toBe(10)
  })
  it('gives a fight squares above and below that are no neighbours', () => {
    const { map, squareOf } = cutSquares(g, NOW)
    const [low, high] = [squareOf(below)!, squareOf(above)!]
    expect([low.x, low.y]).toEqual([high.x, high.y])
    expect(map.heights![squareKey(high.x, high.y, high.layer)]).toBe(10)
    expect((map.links ?? []).some((l) => l.kind === 'step')).toBe(true)
  })
  it('does not let anybody look through the floor', () => {
    expect(sees(g, below, above, NOW)).toBe('blocked')
    expect(sees(g, at(g, 10, 1), at(g, 10, 11), NOW)).toBe('clear')
    expect(sees(g, above, at(g, 10, 11), NOW)).not.toBe('blocked')
  })
})

describe('2. a spiral staircase over five floors', () => {
  const g = buildGround(spiral())
  it('is found without a mark', () => {
    const [bottom, top] = [at(g, 1.5, 1, 0), at(g, 4, 1, 82)]
    const way = findWay(g, bottom, top, NOW)!
    expect(way).not.toBeNull()
    expect(g.heightAt(top)).toBeGreaterThan(80)
    // Four full turns of about 16 squares or more.
    expect(way.cost).toBeGreaterThan(60)
  })
  it('never jumps between the floors on the way', () => {
    const way = findWay(g, at(g, 1.5, 1, 0), at(g, 4, 1, 82), NOW)!
    let before = 0
    for (let spent = 0; spent <= way.cost; spent += 0.1) {
      const height = g.heightAt(along(way, spent).at)
      expect(Math.abs(height - before)).toBeLessThan(1.6)
      before = height
    }
  })
})

describe('3. a trapdoor', () => {
  const g = buildGround(hatch())
  const [below, above, beside] = [at(g, 8, 8), at(g, 5, 7.5, 10), at(g, 5, 5, 10)]
  it('carries while it is closed', () => {
    const way = findWay(g, above, at(g, 5, 2, 10), { objects: { hatch: 'closed' } })!
    expect(way.cost).toBeCloseTo(5.5, 0)
    expect(g.there(g.surfaceAt(beside), { hatch: 'closed' })).toBe(true)
  })
  it('is walked around while it is open, and nobody falls in by accident', () => {
    const way = findWay(g, above, at(g, 5, 2, 10), { objects: { hatch: 'open' } })!
    expect(way.cost).toBeGreaterThan(5.7)
    expect(way.points.every((p) => !p.by)).toBe(true)
  })
  it('lets somebody jump down, 10 feet deep', () => {
    const way = findWay(g, above, below, { objects: { hatch: 'open' } }, { ...WALKER, drops: true })!
    expect(way.points.some((p) => p.by === 'drop')).toBe(true)
  })
  it('leads up only by the ladder', () => {
    const way = findWay(g, below, above, { objects: { hatch: 'open' } }, { ...WALKER, drops: true })!
    expect(way.points.filter((p) => p.by).map((p) => p.by)).toEqual(['ladder'])
    const bare = buildGround({ ...hatch(), links: [] })
    expect(findWay(bare, at(bare, 8, 8), at(bare, 5, 7.5, 10), { objects: { hatch: 'open' } }, { ...WALKER, drops: true })).toBeNull()
  })
  it('is no way down while it is closed, for looks neither', () => {
    const bare = buildGround({ ...hatch(), links: [] })
    const [up, down] = [at(bare, 5, 5.2, 10), at(bare, 5, 5)]
    expect(findWay(bare, up, down, { objects: { hatch: 'closed' } }, { ...WALKER, drops: true })).toBeNull()
    expect(sees(bare, up, down, { objects: { hatch: 'closed' } })).toBe('blocked')
  })
})

describe('4. a door askew to the squares', () => {
  const g = buildGround(askew())
  const [here, there] = [at(g, 2, 2), at(g, 10, 10)]
  it('can be walked through', () => {
    expect(findWay(g, here, there, { objects: { door: 'open' } })).not.toBeNull()
    // Whoever has hands opens it on the way; whoever has none does not.
    expect(findWay(g, here, there, { objects: { door: 'closed' } })).not.toBeNull()
    expect(findWay(g, here, there, { objects: { door: 'closed' } }, { ...WALKER, opens: false })).toBeNull()
    expect(findWay(g, here, there, { objects: { door: 'locked' } })).toBeNull()
    expect(findWay(g, here, there, { objects: { door: 'locked' } }, { ...WALKER, keys: ['door'] })).not.toBeNull()
  })
  const connected = (objects: Record<string, string>) => {
    const { map } = cutSquares(g, { objects })
    return reach(map, '2,2').has('10,10')
  }
  it('can be fought through', () => {
    expect(connected({ door: 'open' })).toBe(true)
    expect(connected({ door: 'closed' })).toBe(false)
  })
})

describe('the net', () => {
  it('finds two rooms and the door between them', () => {
    const g = buildGround({ size: [12, 8], shapes: [floor([12, 8]), wall([6, 0], [6, 3], 0.5), wall([6, 4.2], [6, 8], 0.5)] })
    const net = netOf(g)
    expect(net.gates).toHaveLength(2)
    expect(net.passages).toHaveLength(1)
  })
  it('knows without looking for it that there is no way', () => {
    const g = buildGround({ size: [40, 40], shapes: [floor([40, 40]), wall([20, 0], [20, 40], 0.5)] })
    netOf(g)
    const before = performance.now()
    for (let i = 0; i < 100; i++) expect(findWay(g, at(g, 5, 5), at(g, 35, 5), NOW)).toBeNull()
    expect(performance.now() - before).toBeLessThan(500)
  })
})

describe('walking', () => {
  const g = buildGround({ size: [12, 12], shapes: [floor([12, 12]), block([6, 6], [4, 4])] })
  it('goes around what is in the way, in straight lines', () => {
    const way = findWay(g, at(g, 6, 2), at(g, 6, 10), NOW)!
    expect(way.points.length).toBeLessThan(8)
    expect(way.cost).toBeLessThan(11)
    expect(way.points[0]).toMatchObject({ x: 6, y: 2 })
    expect(way.points.at(-1)).toMatchObject({ x: 6, y: 10 })
  })
  it('prefers easy ground when it is not much longer', () => {
    const swamp = buildGround({ size: [12, 12], shapes: [floor([12, 12]), { kind: 'rough', area: { at: [6, 6], size: [4, 3] } }] })
    const way = findWay(swamp, at(swamp, 6, 3), at(swamp, 6, 9), NOW)!
    expect(way.points.some((p) => p.x < 4.2 || p.x > 7.8)).toBe(true)
  })
  it('goes around people, and around fire even further', () => {
    const others = [{ at: at(g, 6, 3), radius: 0.4 }]
    const way = findWay(g, at(g, 2, 3), at(g, 10, 3), { objects: {}, others })!
    expect(way.cost).toBeGreaterThan(8)
    const fire = findWay(g, at(g, 2, 3), at(g, 10, 3), { objects: {}, effects: [{ area: { at: [6, 2], size: [2, 4] }, layer: 0, danger: 1 }] })!
    expect(fire.points.some((p) => p.y > 7)).toBe(true)
  })
  it('slides along a wall by hand, and stops in front of it', () => {
    expect(steer(g, at(g, 2, 6), [1, 0], 5, NOW).x).toBeLessThan(4)
    const slid = steer(g, at(g, 3.5, 6), [1, 1], 5, NOW)
    expect(slid.y).toBeGreaterThan(8)
  })
  it('finds a place as close as possible to one that is taken', () => {
    const place = placeNear(g, { x: 6, y: 4.4, layer: 0 }, NOW)!
    expect(place.y).toBeLessThan(4)
    expect(place.y).toBeGreaterThan(3)
  })
  // The ring under a figure has a radius of 0.4. The next cell that is in the way may begin a little before the thing itself.
  const BODY = 0.4
  // Cells are square, so diagonally past a corner it is a little less.
  const ROUND = 0.1
  const off = (p: Location) => Math.hypot(Math.max(0, Math.abs(p.x - 6) - 2), Math.max(0, Math.abs(p.y - 6) - 2))
  it('nobody has a shoulder in the wall on the way', () => {
    for (const [from, to] of [[[6, 2], [6, 10]], [[2, 2], [10, 10]], [[3, 9], [9, 3]]] as const) {
      const way = findWay(g, at(g, from[0], from[1]), at(g, to[0], to[1]), NOW)!
      for (let spent = 0; spent <= way.cost; spent += 0.1) expect(off(along(way, spent).at)).toBeGreaterThanOrEqual(BODY)
    }
  })
  it('nor by hand, whichever way one pushes', () => {
    for (let a = 0; a < 360; a += 5) {
      const push = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)] as const
      for (const from of [[2, 6], [6, 2.5], [9, 9], [3, 3]] as const) {
        let here = at(g, from[0], from[1])
        for (let i = 0; i < 40; i++) { here = steer(g, here, push, 0.2, NOW); expect(off(here), `${a} from ${from}`).toBeGreaterThanOrEqual(BODY - ROUND) }
      }
    }
  })
  it('nor where somebody comes to stand', () => {
    expect(off(placeNear(g, { x: 6, y: 3.9, layer: 0 }, NOW)!)).toBeGreaterThanOrEqual(BODY)
    // The middle of a square next to a wall is far enough on every side.
    for (const [x, y] of [[3.5, 6], [8.5, 6], [6, 3.5], [6, 8.5]] as const) expect(placeNear(g, { x, y, layer: 0 }, NOW)).toMatchObject({ x, y })
  })
  it('a narrow door is still a door, for a way and by hand', () => {
    for (const wide of [0.6, 0.8, 1, 1.4]) {
      const door = buildGround({ size: [12, 8], shapes: [floor([12, 8]), wall([6, 0], [6, 4 - wide / 2], 0.5), wall([6, 4 + wide / 2], [6, 8], 0.5)] })
      expect(findWay(door, at(door, 2, 4), at(door, 10, 4), NOW), `way ${wide}`).not.toBeNull()
      expect(steer(door, at(door, 3, 4.05), [1, 0], 6, NOW).x, `by hand ${wide}`).toBeGreaterThan(8)
      // Not aimed well: a little beside it.
      if (wide >= 1) for (const y of [-0.4, 0.4]) expect(steer(door, at(door, 5, 4 - y), [1, y], 6, NOW).x, `askew ${wide}`).toBeGreaterThan(6.5)
      if (wide >= 1) expect(steer(door, at(door, 3, 4.3), [1, 0], 8, NOW).x, `beside ${wide}`).toBeGreaterThan(7)
    }
  })
  it('who already stands at a wall gets away from it', () => {
    for (const push of [[-1, 0], [0, 1], [0, -1], [-1, 1]] as const) expect(Math.hypot(steer(g, { x: 3.95, y: 6, layer: 0 }, push, 1, NOW).x - 3.95, steer(g, { x: 3.95, y: 6, layer: 0 }, push, 1, NOW).y - 6)).toBeGreaterThan(0.8)
  })
  it('and drifts off while walking along it', () => {
    expect(off(steer(g, { x: 3.95, y: 4.5, layer: 0 }, [0, 1], 2, NOW))).toBeGreaterThanOrEqual(BODY - ROUND)
  })
  it('nobody who makes room locks anybody in, and one still goes around where there is a way', () => {
    // A jetty two squares wide, with somebody in the middle.
    const jetty = buildGround({ size: [4, 14], shapes: [{ kind: 'floor', area: { at: [2, 7], size: [2, 14] }, height: 0 }] })
    const others = [{ at: at(jetty, 2, 7), radius: 0.4, yields: true }]
    for (const x of [1.4, 2, 2.6]) expect(steer(jetty, at(jetty, x, 12), [0, -1], 9, { objects: {}, others }).y, `from ${x}`).toBeLessThan(4)
    expect(findWay(jetty, at(jetty, 2, 12), at(jetty, 2, 2), { objects: {}, others })).not.toBeNull()
    expect(findWay(jetty, at(jetty, 2, 12), at(jetty, 2, 2), { objects: {}, others: [{ at: at(jetty, 2, 7), radius: 0.8 }] })).toBeNull()
    const room = findWay(g, at(g, 2, 3), at(g, 10, 3), { objects: {}, others: [{ at: at(g, 6, 3), radius: 0.4, yields: true }] })!
    expect(Math.min(...Array.from({ length: 80 }, (_, i) => along(room, (room.cost * i) / 80).at).map((p) => Math.hypot(p.x - 6, p.y - 3)))).toBeGreaterThan(0.6)
    const beside = placeNear(g, { x: 6, y: 3, layer: 0 }, { objects: {}, others: [{ at: at(g, 6, 3), radius: 0.4, yields: true }] })!
    expect(Math.hypot(beside.x - 6, beside.y - 3)).toBeGreaterThan(0.6)
  })
  it('gets along beside something that stands half in the way, whichever way one comes', () => {
    // A long lane with a post, where every step straight on would be a little too close to it.
    const lane = buildGround({ size: [16, 6], shapes: [floor([16, 6]), block([8, 2.4], [0.5, 0.5]), block([8, 5.4], [0.5, 0.5])] })
    for (let y = 1; y <= 5; y += 0.125) for (const way of [1, -1]) {
      const to = steer(lane, at(lane, 8 - way * 5, y), [way, 0], 16, NOW).x
      expect((to - 8) * way, `${y} ${way}`).toBeGreaterThan(3)
    }
  })
  it('is too narrow for some', () => {
    const gap = buildGround({ size: [12, 8], shapes: [floor([12, 8]), wall([6, 0], [6, 3], 0.5), wall([6, 4], [6, 8], 0.5)] })
    const ogre = { ...WALKER, wide: 4, tight: 3, apart: 5, tall: 9 }
    expect(findWay(gap, at(gap, 2, 4), at(gap, 10, 4), NOW)).not.toBeNull()
    expect(findWay(gap, at(gap, 2, 4), at(gap, 10, 4), NOW, ogre)).toBeNull()
  })
})

describe('squares', () => {
  it('stay as they are for plain rooms', () => {
    const g = buildGround({ size: [6, 5], shapes: [floor([6, 5]), wall([0.5, 0.5], [5.5, 0.5]), block([3.5, 2.5], [0.9, 0.9])] })
    const { map } = cutSquares(g, NOW)
    expect(map).toEqual({ width: 6, height: 5, walls: ['0,0', '1,0', '2,0', '3,0', '4,0', '5,0'], obstacles: ['3,2'], difficult: [] })
  })
  it('know thin walls between two free squares', () => {
    const g = buildGround({ size: [6, 4], shapes: [floor([6, 4]), wall([3, 0], [3, 4], 0.1)] })
    const { map } = cutSquares(g, NOW)
    expect(map.walls).toEqual([])
    expect(map.edges).toEqual(['2,0|3,0', '2,1|3,1', '2,2|3,2', '2,3|3,3'])
  })
  it('keep their numbers in a window', () => {
    const g = buildGround({ size: [20, 20], shapes: [floor([20, 20]), block([10.5, 10.5], [1, 1])] })
    const { map } = cutSquares(g, NOW, { at: [8, 8], size: [5, 5] })
    expect(map).toMatchObject({ width: 5, height: 5, origin: [8, 8], obstacles: ['10,10'] })
  })
})

describe('one truth', () => {
  it('whatever can be walked can also be fought through', () => {
    let s = 7
    const next = () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) / 2 ** 24 }
    let tight = 0
    for (let room = 0; room < 40; room++) {
      const shapes = [floor([14, 14])]
      for (let i = 0; i < 9; i++) {
        const [x, y, a, l] = [next() * 14, next() * 14, next() * Math.PI, 2 + next() * 5]
        shapes.push(wall([x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l], 0.1 + next() * 0.9))
      }
      const g = buildGround({ size: [14, 14], shapes })
      const { map, squareOf, spots } = cutSquares(g, NOW)
      tight += map.tight?.length ?? 0
      const from = placeNear(g, { x: 7, y: 7, layer: 0 }, NOW)!
      const reached = reach(map, keyOf(squareOf(from)!))
      for (const [key, spot] of spots) {
        const way = findWay(g, from, spot, NOW)
        if (way) expect(reached.has(key), `room ${room}, ${key}`).toBe(true)
      }
    }
    expect(tight).toBeGreaterThan(0)
    // Forty rooms take their time on a busy machine.
  }, 20_000)
})

const keyOf = (p: { x: number; y: number; layer: number }) => squareKey(p.x, p.y, p.layer)
/** Orthogonal steps are enough to know what is connected. */
function reach(map: ReturnType<typeof cutSquares>['map'], start: string): Set<string> {
  const closed = new Set([...map.walls, ...map.obstacles, ...(map.holes ?? [])])
  const cut = new Set([...(map.edges ?? []), ...(map.ledges ?? [])])
  const reached = new Set([start])
  const [ox, oy] = map.origin ?? [0, 0]
  for (const key of reached) {
    const [x, y, layer = 0] = key.split(',').map(Number) as [number, number, number?]
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [nx, ny] = [x + dx, y + dy]
      const other = squareKey(nx, ny, layer)
      if (nx < ox || ny < oy || nx >= ox + map.width || ny >= oy + map.height || closed.has(other) || (layer > 0 && map.heights?.[other] === undefined)) continue
      if (!cut.has(`${key}|${other}`) && !cut.has(`${other}|${key}`)) reached.add(other)
    }
    for (const l of map.links ?? []) { if (l.from === key) reached.add(l.to); if (l.to === key) reached.add(l.from) }
  }
  return reached
}
