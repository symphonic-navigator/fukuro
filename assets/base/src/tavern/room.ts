// What stands in the tavern: floor, walls, bar, hearth, tables and a hundred small things.
import { Color, Vector3, type Matrix4 } from 'three/webgpu'
import { random } from '@fukuro/render/land'
import { Builder, place, type Paint, type Side } from './geometry.ts'
import { BAR, BARRELS, CELLAR_DOOR, FRONT_DOOR, HEARTH, KEGS, LIGHTS, LONG_TABLE, POSTS, ROUND_TABLES, RUG, SIZE, STAIRS, STRAW, TABLE, WALL, WINDOWS } from './shape.ts'

type Triple = readonly [number, number, number]
const WOOD = { floor: '#6b4a2e', dark: '#3d2818', beam: '#4a3220', table: '#7d5534', pale: '#94693f', bar: '#6e3f24' }
const STONE = '#77706a'
const IRON: Paint = { color: '#24262b', shine: 0.45 }
const BRASS: Paint = { color: '#a5752c', shine: 0.8 }
const PEWTER: Paint = { color: '#8d9096', shine: 0.7 }
const WAX: Paint = { color: '#e8dcb8' }

export interface Room {
  /** Drawn with the map of the floor. */
  floor: Builder
  /** Everything one can walk around. */
  things: Builder
  /** Walls and what hangs on them. */
  walls: Builder
  /** What shines by itself: windows, lanterns, embers. */
  bright: Builder
}

export function furnish(): Room {
  const next = random(23)
  const between = (a: number, b: number) => a + (b - a) * next()
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!
  /** The same color, a little lighter or darker. */
  const shade = (color: string, by = 0.18): Color => new Color(color).multiplyScalar(1 + between(-by, by))
  const wood = (color: string, more: Partial<Paint> = {}): Paint => ({ color: shade(color), layer: 'wood', shine: 0.12, ...more })
  const stone = (color = STONE, more: Partial<Paint> = {}): Paint => ({ color: shade(color, 0.24), layer: 'stone', grain: 1.1, ...more })
  const room: Room = { floor: new Builder(), things: new Builder(), walls: new Builder(), bright: new Builder() }
  const { floor, things, walls, bright } = room
  const flat = (o: Triple, u: Triple, v: Triple) => [new Vector3(...o), new Vector3(...u), new Vector3(...v)] as const

  // ---- the floor ----
  floor.quad(...flat([0.8, -0.03, 14.2], [18.4, 0, 0], [0, 0, -13.4]), { color: '#0d0806' })
  const flags = (x: number, z: number) => z < 3.55 && x > 15.35
  for (let row = 0; row < 40; row++) {
    const z = 1 + row * 0.33
    if (z > 13.95) break
    let x = 1 - between(0, 2.4)
    while (x < 19) {
      const long = between(1.8, 4.2)
      let [a, b] = [Math.max(1, x), Math.min(19, x + long)]
      if (flags(b, z)) b = Math.min(b, 15.35)
      if (b - a > 0.05) floor.box([(a + b) / 2, -0.02, z + 0.165], [b - a - 0.018, 0.04 + between(-0.006, 0.006), 0.312], wood(WOOD.floor, { color: shade(WOOD.floor, 0.3), shine: 0.3 }), { faces: 'YZxX' })
      x += long
    }
  }
  for (let row = 0; row < 5; row++) for (let x = 15.4 - (row % 2) * 0.3; x < 19; x += 0.62) {
    const [a, b] = [Math.max(15.36, x), Math.min(19, x + 0.6)]
    if (b - a > 0.08) floor.stone([b - a - 0.02, 0.49, 0.035], stone('#6e6a68', { shine: 0.25 }), place([(a + b) / 2, -0.025, 1.25 + row * 0.51], [-Math.PI / 2, 0, 0]))
  }
  // A rug with a border.
  const rug = (inset: number, y: number, color: string) => floor.quad(...flat([RUG.x[0] + inset, y, RUG.z[1] - inset], [RUG.x[1] - RUG.x[0] - inset * 2, 0, 0], [0, 0, RUG.z[0] - RUG.z[1] + inset * 2]), { color, layer: 'cloth', grain: 0.8 })
  ;[['#4c1512', 0], ['#a07a38', 0.14], ['#5d1a16', 0.2], ['#1f2b3d', 0.62], ['#a07a38', 0.7], ['#6b2019', 0.76]].forEach(([color, inset], i) => rug(inset as number, 0.012 + i * 0.002, color as string))
  for (let x = RUG.x[0] + 0.05; x < RUG.x[1]; x += 0.09) for (const [z, way] of [[RUG.z[0], -1], [RUG.z[1], 1]] as const) floor.box([x, 0.008, z + way * 0.06], [0.03, 0.008, between(0.1, 0.15)], { color: '#a89468', layer: 'cloth' }, { faces: 'Y' })
  for (let i = 0; i < 7; i++) floor.box([13, 0.028, 9.95 + i * 0.18], [0.12 + 0.5 * Math.sin(((i + 0.5) / 7) * Math.PI), 0.003, 0.13], { color: i % 2 ? '#a07a38' : '#22324a', layer: 'cloth' }, { faces: 'Y' })

  // ---- the walls ----
  // Each one is drawn as if it ran along x and looked toward +z.
  const wall = (side: Side, at: Matrix4, long: number, holes: { x: [number, number]; y: [number, number] }[], masonry: boolean) => walls.within(at, () => {
    const paint = (p: Paint): Paint => ({ ...p, side })
    const sheet = (x0: number, x1: number, y0: number, y1: number, z: number, p: Paint) => walls.quad(...flat([x0, y0, z], [x1 - x0, 0, 0], [0, y1 - y0, 0]), paint(p))
    const face = (z: number, p: Paint) => {
      let x = 0
      for (const { x: [a, b], y: [low, high] } of [...holes].sort((q, r) => q.x[0] - r.x[0])) {
        sheet(x, a, 0, WALL, z, p)
        if (low > 0) sheet(a, b, 0, low, z, p)
        sheet(a, b, high, WALL, z, p)
        x = b
      }
      sheet(x, long, 0, WALL, z, p)
    }
    face(masonry ? -0.03 : 0, masonry ? { color: '#2b2725', layer: 'stone' } : { color: '#a08a68', layer: 'plaster', grain: 2.4 })
    // Outside, on top, and at the ends.
    walls.quad(...flat([long + 0.4, 0, -0.4], [-long - 0.8, 0, 0], [0, WALL, 0]), paint({ color: '#15100d' }))
    walls.quad(...flat([-0.4, WALL, 0], [long + 0.8, 0, 0], [0, 0, -0.4]), paint({ color: '#1a120c' }))
    walls.quad(...flat([-0.4, 0, -0.4], [0, 0, 0.4], [0, WALL, 0]), paint({ color: '#15100d' })).quad(...flat([long + 0.4, 0, 0], [0, 0, -0.4], [0, WALL, 0]), paint({ color: '#15100d' }))
    for (const { x: [a, b], y: [low, high] } of holes) {
      const deep: Paint = paint({ color: '#6b563c', layer: 'plaster' })
      walls.quad(...flat([a, low, -0.36], [0, 0, 0.36], [0, high - low, 0]), deep).quad(...flat([b, low, 0], [0, 0, -0.36], [0, high - low, 0]), deep)
      if (low > 0) walls.quad(...flat([a, low, 0], [b - a, 0, 0], [0, 0, -0.36]), deep)
    }
    const free = (x: number, y: number) => !holes.some((h) => x > h.x[0] - 0.02 && x < h.x[1] + 0.02 && y > h.y[0] - 0.02 && y < h.y[1] + 0.02)
    if (!masonry) {
      let x = 0
      for (const { x: [a, b] } of [...holes.filter((h) => h.y[0] < 0.8), { x: [long, long] }]) {
        sheet(x, a, 0, 0.84, 0.006, { color: '#140c07' })
        x = b
      }
    }
    if (masonry) {
      let y = 0
      for (let row = 0; y < WALL - 0.12; row++) {
        const tall = Math.min(between(0.2, 0.3), WALL - 0.1 - y)
        let x = -between(0, 0.4)
        while (x < long) {
          const wide = between(0.3, 0.72)
          const [a, b] = [Math.max(0, x), Math.min(long, x + wide)]
          const size: Triple = [b - a - 0.022, tall - 0.022, between(0.03, 0.085)]
          if (b - a > 0.1 && free(a + 0.04, y + tall / 2) && free(b - 0.04, y + tall / 2) && free((a + b) / 2, y + tall / 2)) walls.stone(size, stone(STONE, { side }), place([(a + b) / 2, y + tall / 2, -0.03]))
          x += wide
        }
        y += tall
      }
    } else {
      for (let x = 0; x < long; x += 0.24) if (free(x + 0.12, 0.4)) walls.box([x + 0.12, 0.42, 0.02], [0.228, 0.84, 0.04], wood(WOOD.beam, { side }), { faces: 'ZY' })
      let start = 0
      for (const end of [...holes.filter((h) => h.y[0] < 0.8).flatMap((h) => h.x), long]) {
        if (end - start > 0.1 && free((start + end) / 2, 0.4)) walls.box([(start + end) / 2, 0.88, 0.04], [end - start, 0.08, 0.1], wood(WOOD.dark, { side }))
        start = end
      }
      const count = Math.round(long / 2.6)
      for (let i = 0; i <= count; i++) {
        const x = (i / count) * long
        if (!free(x - 0.1, 1.5) || !free(x + 0.1, 1.5) || !free(x, 0.5)) continue
        walls.box([x, WALL / 2, 0.06], [0.2, WALL, 0.12], wood(WOOD.beam, { side }), { faces: 'xXZ' })
        // Braces lean from post to post.
        if (i < count && i % 2 === 0 && free(x + 0.4, 1.9) && free(x + 0.9, 2)) walls.box([x + 0.42, 1.98, 0.045], [0.09, 0.95, 0.07], wood(WOOD.beam, { side }), { turn: [0, 0, -0.72] })
      }
    }
    walls.box([long / 2, WALL - 0.1, 0.07], [long, 0.2, 0.16], wood(WOOD.dark, { side }))
    // Ends of the beams that once carried the ceiling.
    for (let x = 0.9; x < long; x += 1.8) walls.box([x, WALL - 0.06, 0.24], [0.2, 0.2, 0.5], wood(WOOD.beam, { side }))
  })
  const [wide, deep] = [SIZE[0] - 2, SIZE[1] - 2]
  const NORTH = place([1, 0, 1]), EAST = place([19, 0, 1], [0, -Math.PI / 2, 0]), SOUTH = place([19, 0, 14], [0, Math.PI, 0]), WEST = place([1, 0, 14], [0, Math.PI / 2, 0])
  wall('north', NORTH, wide, WINDOWS.map(({ x, y }) => ({ x: [x[0] - 1, x[1] - 1], y })), false)
  wall('east', EAST, deep, [{ x: [CELLAR_DOOR.z[0] - 1, CELLAR_DOOR.z[1] - 1], y: [0, CELLAR_DOOR.top] }], true)
  wall('south', SOUTH, wide, [{ x: [19 - FRONT_DOOR.x[1], 19 - FRONT_DOOR.x[0]], y: [0, FRONT_DOOR.top] }], false)
  wall('west', WEST, deep, [], false)

  // ---- windows ----
  for (const { x: [a, b], y: [low, high] } of WINDOWS) {
    const [w, h, mx, my] = [b - a, high - low, (a + b) / 2, (low + high) / 2]
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) bright.quad(...flat([a + (i * w) / 3, low + (j * h) / 2, 0.7], [w / 3, 0, 0], [0, h / 2, 0]), { color: new Color(0.28, 0.46, 0.95).multiplyScalar(between(0.55, 1) * (0.8 + j * 0.5)), side: 'north' })
    for (const i of [0, 1, 2, 3]) walls.box([a + (i * w) / 3, my, 0.74], [0.045, h, 0.05], wood(WOOD.dark, { side: 'north' }))
    for (const j of [0, 1, 2]) walls.box([mx, low + (j * h) / 2, 0.74], [w, 0.045, 0.05], wood(WOOD.dark, { side: 'north' }))
    for (const [x, y, sx, sy] of [[mx, low - 0.05, w + 0.3, 0.1], [mx, high + 0.05, w + 0.24, 0.1], [a - 0.05, my, 0.1, h], [b + 0.05, my, 0.1, h]] as const) walls.box([x, y, 1.05], [sx, sy, sy === 0.1 && y < my ? 0.22 : 0.1], wood(WOOD.dark, { side: 'north' }))
    // Something green on the sill.
    things.lathe([[0.05, 0], [0.075, 0.1], [0.085, 0.1], [0.06, 0.1]], { color: '#8a4a30', side: 'north' }, place([a + 0.35, low + 0.01, 1.05]), 10)
    for (let i = 0; i < 16; i++) things.box([a + 0.35 + between(-0.06, 0.06), low + 0.16 + between(0, 0.09), 1.05 + between(-0.05, 0.05)], [0.07, 0.005, 0.03], { color: shade('#3f6b2c', 0.4), side: 'north' }, { turn: [between(-1, 1), between(0, 6), between(-1, 1)] })
  }

  // ---- candles and lanterns ----
  const candle = (x: number, y: number, z: number, tall: number) => things.lathe([[0.028, 0], [0.026, tall], [0, tall + 0.004]], WAX, place([x, y, z]), 8)
  const holder = (x: number, y: number, z: number) => things.lathe([[0.075, 0], [0.08, 0.012], [0.035, 0.018], [0.034, 0.04]], BRASS, place([x, y, z]), 12)
  const lantern = (x: number, y: number, z: number, side: Side = 'none') => {
    const [at, iron] = [side === 'none' ? things : walls, { ...IRON, side }]
    for (const a of [0, 1, 2, 3]) at.box([x + (a % 2 ? 0.075 : -0.075), y, z + (a > 1 ? 0.075 : -0.075)], [0.016, 0.24, 0.016], iron)
    at.lathe([[0.13, 0], [0.12, 0.02], [0.03, 0.1], [0, 0.1]], iron, place([x, y + 0.12, z], [0, Math.PI / 4, 0]), 4).lathe([[0, 0], [0.12, 0], [0.12, 0.02], [0, 0.02]], iron, place([x, y - 0.14, z], [0, Math.PI / 4, 0]), 4)
    at.lathe([[0.012, 0], [0.012, 0.12]], iron, place([x, y + 0.2, z]), 5)
    bright.box([x, y - 0.02, z], [0.13, 0.19, 0.13], { color: new Color(2.4, 1.15, 0.36), side })
  }
  for (const { at: [x, y, z], size, glow } of LIGHTS) {
    if (glow === 'fire') continue
    if (size > 0.1) lantern(x, y, z, x > 18 ? 'east' : x < 2 ? 'west' : z > 13 ? 'south' : 'none')
    else {
      const foot = y < 1 ? TABLE.top : BAR.top
      holder(x, foot, z)
      candle(x, foot + 0.02, z, y - foot - 0.09)
      candle(x + 0.1, foot, z + 0.05, (y - foot) * 0.4)
    }
  }
  for (const [x, z, side] of [[18.9, 11.25, 'east'], [1.1, 9, 'west']] as const) walls.box([x, 1.72, z], [0.42, 0.035, 0.035], { ...IRON, side })
  walls.box([13, 1.72, 13.86], [0.035, 0.035, 0.42], { ...IRON, side: 'south' })
  for (const [x, z] of POSTS) {
    things.box([x, WALL / 2, z], [0.2, WALL, 0.2], wood(WOOD.beam)).box([x, 0.1, z], [0.3, 0.2, 0.3], stone()).box([x, WALL - 0.05, z], [0.26, 0.14, 1.1], wood(WOOD.dark))
    things.box([x, WALL - 0.36, z + 0.26], [0.08, 0.62, 0.08], wood(WOOD.dark), { turn: [0.8, 0, 0] }).box([x, 1.83, z + 0.2], [0.03, 0.03, 0.36], IRON)
  }

  // ---- the bar ----
  const [bw, bx, bz] = [BAR.x[1] - BAR.x[0], (BAR.x[0] + BAR.x[1]) / 2, (BAR.z[0] + BAR.z[1]) / 2]
  for (let x = BAR.x[0]; x < BAR.x[1] - 0.01; x += 0.25) things.box([x + 0.125, 0.35, BAR.z[1] - 0.12], [0.238, 0.66, 0.04], wood(WOOD.bar, { shine: 0.3 }), { faces: 'Z' })
  things.box([bx, 0.35, BAR.z[1] - 0.12], [bw - 0.1, 0.66, 0.02], { color: '#140c07' }, { faces: 'Z' })
  things.box([bx, 0.35, BAR.z[0] + 0.1], [bw, 0.66, 0.04], wood(WOOD.dark), { faces: 'zY' })
  for (const x of BAR.x) things.box([x + (x === BAR.x[0] ? 0.04 : -0.04), 0.35, bz], [0.08, 0.7, 0.7], wood(WOOD.bar))
  for (let i = 0; i <= 4; i++) things.box([BAR.x[0] + 0.06 + (i / 4) * (bw - 0.12), 0.36, BAR.z[1] - 0.08], [0.12, 0.72, 0.08], wood(WOOD.dark, { shine: 0.3 }))
  things.box([bx, 0.045, BAR.z[1] - 0.06], [bw, 0.09, 0.1], wood(WOOD.dark))
  for (const [i, z] of [0.16, 0.44, 0.7].entries()) things.box([bx + (i - 1) * 0.02, BAR.top - 0.035, BAR.z[0] + z - 0.02], [bw + 0.16, 0.07, 0.272], wood(WOOD.table, { shine: 0.65 }))
  things.lathe([[0.022, 0], [0.022, bw]], BRASS, place([BAR.x[0], 0.17, BAR.z[1] + 0.09], [0, 0, -Math.PI / 2]), 8)
  // On it: mugs, a jug, a cloth, a bowl, a loaf.
  const mug = (at: Triple, paint: Paint = PEWTER, side: Side = 'none') => {
    const turn = between(0, 6)
    things.within(place(at, [0, turn, 0]), () => {
      const p = { ...paint, side }
      things.lathe([[0, 0], [0.05, 0], [0.056, 0.02], [0.048, 0.13], [0.04, 0.13], [0.04, 0.09], [0, 0.09]], p, undefined, 12)
      things.box([0.075, 0.1, 0], [0.05, 0.014, 0.014], p).box([0.075, 0.04, 0], [0.05, 0.014, 0.014], p).box([0.1, 0.07, 0], [0.014, 0.07, 0.014], p)
    })
  }
  const clay: Paint = { color: '#7b4a30', shine: 0.25 }
  const wooden = (): Paint => wood(WOOD.pale)
  for (const [x, z] of [[5.5, 3.3], [5.72, 3.42], [7.4, 3.72], [8.9, 3.3], [9.06, 3.44], [8.94, 3.56], [10.6, 3.7]] as const) mug([x, BAR.top, z], pick([PEWTER, clay, wooden()]))
  things.lathe([[0.06, 0], [0.1, 0.06], [0.1, 0.13], [0.05, 0.22], [0.06, 0.26], [0.045, 0.26]], clay, place([8.55, BAR.top, 3.5]), 14)
  things.box([7.75, BAR.top + 0.012, 3.68], [0.34, 0.02, 0.22], { color: '#c9bfa6', layer: 'cloth', grain: 0.6 }, { turn: [0, 0.4, 0] })
  things.lathe([[0.05, 0], [0.13, 0.07], [0.12, 0.07], [0.02, 0.02]], wooden(), place([6.7, BAR.top, 3.4]), 14)
  for (let i = 0; i < 6; i++) things.lathe([[0, -0.03], [0.026, -0.015], [0.03, 0.01], [0, 0.03]], { color: shade(pick(['#8c2a1c', '#7a8a2c']), 0.2), shine: 0.4 }, place([6.7 + between(-0.05, 0.05), BAR.top + 0.075, 3.4 + between(-0.05, 0.05)]), 8)
  things.lathe([[0, 0], [0.09, 0.01], [0.1, 0.05], [0.06, 0.09], [0, 0.1]], { color: '#a8743a', layer: 'cloth' }, place([10.35, BAR.top + 0.02, 3.35], [0, 0, 0], [1.5, 1, 1]), 14).box([10.35, BAR.top + 0.01, 3.35], [0.42, 0.02, 0.26], wooden())

  // Shelves behind it.
  for (const y of [0.5, 0.98, 1.44, 1.86]) walls.box([8, y, 1.17], [5.6, 0.045, 0.3], wood(WOOD.table, { side: 'north', shine: 0.25 }))
  for (const x of [5.2, 8, 10.8]) walls.box([x, 0.98, 1.16], [0.06, 1.9, 0.3], wood(WOOD.dark, { side: 'north' }))
  const GLASS = ['#1d4a2c', '#5c2a12', '#274a5e', '#6e5a1c', '#4a1520']
  for (const y of [0.98, 1.44, 1.86]) for (let x = 5.34; x < 10.7; x += between(0.11, 0.2)) {
    if (Math.abs(x - 8) < 0.1) continue
    // It is a dry cellar: many places are empty.
    const what = next()
    const z = 1.16 + between(-0.05, 0.05)
    const tall = between(0.2, 0.32)
    if (what < 0.5) walls.lathe([[0, 0], [0.046, 0], [0.046, tall * 0.6], [0.016, tall * 0.8], [0.016, tall], [0.022, tall], [0.022, tall + 0.015], [0, tall + 0.015]], { color: shade(pick(GLASS), 0.4), shine: 0.95, side: 'north' }, place([x, y + 0.022, z]), 10)
    else if (what < 0.66) walls.lathe([[0, 0], [0.06, 0], [0.075, 0.08], [0.05, 0.15], [0.055, 0.18], [0, 0.17]], { color: shade('#8a5a3c', 0.3), shine: 0.25, side: 'north' }, place([x, y + 0.022, z]), 10)
    else if (what < 0.8) walls.lathe([[0, 0], [0.05, 0], [0.045, 0.12], [0, 0.11]], { ...PEWTER, side: 'north' }, place([x, y + 0.022, z]), 10)
  }
  for (let x = 5.4; x < 10.7; x += 0.34) if (Math.abs(x - 8) > 0.12) walls.lathe([[0.02, 0], [0.13, 0.02], [0.135, 0.028], [0, 0.028]], { color: shade('#b8aa8c'), shine: 0.35, side: 'north' }, place([x, 0.67, 1.2], [1.3, 0, 0]), 14)
  // Mugs, sausages and garlic hang from a beam above the shelves.
  walls.box([8, 2.18, 1.42], [6, 0.09, 0.09], wood(WOOD.dark, { side: 'north' }))
  for (const x of [5.1, 10.9]) walls.box([x, 2.18, 1.22], [0.07, 0.07, 0.44], wood(WOOD.dark, { side: 'north' }))
  for (let x = 5.3; x < 7.6; x += 0.2) mug([x, 1.99, 1.42], pick([PEWTER, clay]), 'north')
  for (let x = 8.6; x < 10; x += 0.17) for (let i = 0; i < 3; i++) things.lathe([[0, 0], [0.028, 0.02], [0.032, 0.09], [0.028, 0.15], [0, 0.17]], { color: shade('#5c2817', 0.25), shine: 0.4, side: 'north' }, place([x + (i % 2) * 0.02, 1.98 - i * 0.16, 1.42], [0.12 * (i % 2 ? 1 : -1), 0, 0.12]), 8)
  for (let i = 0; i < 9; i++) things.lathe([[0, 0], [0.04, 0.015], [0.04, 0.045], [0, 0.085]], { color: shade('#d8cdb4'), side: 'north' }, place([10.3 + between(-0.04, 0.04), 2.05 - i * 0.055, 1.42 + between(-0.04, 0.04)]), 8)
  for (const x of [7.85, 8.15, 10.62]) for (let i = 0; i < 14; i++) things.box([x + between(-0.05, 0.05), 1.98 + between(-0.08, 0.06), 1.42 + between(-0.05, 0.05)], [0.012, between(0.14, 0.3), 0.012], { color: shade('#5e6e38', 0.35), side: 'north' }, { turn: [between(-0.25, 0.25), 0, between(-0.25, 0.25)] })
  chalkBoard(walls, wood(WOOD.dark, { side: 'north' }))

  // ---- barrels ----
  const barrel = (at: Matrix4, r: number, h: number, tone = '#7a5230') => things.within(at, () => {
    const at = (t: number) => r * (0.82 + 0.18 * Math.sin(Math.PI * t))
    things.lathe([[at(0), 0], [at(0.2), h * 0.2], [at(0.5), h * 0.5], [at(0.8), h * 0.8], [at(1), h], [at(1) - 0.03, h], [at(1) - 0.03, h - 0.03], [0, h - 0.03]], wood(tone, { shine: 0.18 }), undefined, 18)
    for (const t of [0.05, 0.24, 0.76, 0.95]) things.lathe([[at(t) + 0.004, h * t - 0.02], [at(t) + 0.012, h * t - 0.02], [at(t) + 0.012, h * t + 0.02], [at(t) + 0.004, h * t + 0.02]], IRON, undefined, 18)
  })
  for (const [x, z, r, h] of BARRELS) barrel(place([x, 0, z], [0, between(0, 6), 0]), r, h)
  things.box([1.5, 0.8, 5.4], [0.36, 0.02, 0.3], wooden())
  mug([1.4, 0.76, 5.3]); mug([18.4, 0.76, 7.45], clay)
  for (let i = 0; i < 3; i++) {
    const x = KEGS.x[0] + 0.48 + i * 0.93
    barrel(place([x, 0.62, KEGS.z[0] + 0.02], [Math.PI / 2, 0, 0]), KEGS.radius, 0.86, '#865a34')
    things.lathe([[0, 0], [0.02, 0], [0.02, 0.12], [0, 0.12]], BRASS, place([x, 0.4, KEGS.z[1] - 0.06], [Math.PI / 2, 0, 0]), 8).box([x, 0.45, KEGS.z[1] + 0.02], [0.015, 0.09, 0.03], BRASS)
  }
  for (const z of [1.22, 1.7]) things.box([3, 0.13, z], [2.9, 0.12, 0.12], wood(WOOD.dark))
  for (let i = 0; i < 4; i++) things.box([1.62 + i * 0.92, 0.12, 1.46], [0.1, 0.24, 0.8], wood(WOOD.dark))
  // A bucket under the last tap, and it is empty.
  things.lathe([[0.1, 0], [0.14, 0.2], [0.125, 0.2], [0.09, 0.03], [0, 0.03]], wooden(), place([3.94, 0, 2.08]), 14)

  // ---- the hearth ----
  const [hx, hw] = [(HEARTH.x[0] + HEARTH.x[1]) / 2, HEARTH.x[1] - HEARTH.x[0]]
  const course = (x0: number, x1: number, y0: number, y1: number, at: (x: number, y: number) => Matrix4, soot = 0) => {
    for (let y = y0, row = 0; y < y1 - 0.04; row++) {
      const tall = Math.min(between(0.15, 0.22), y1 - y)
      for (let x = x0 - (row % 2) * 0.16; x < x1;) {
        const long = between(0.24, 0.42)
        const [a, b] = [Math.max(x0, x), Math.min(x1, x + long)]
        if (b - a > 0.05) things.stone([b - a - 0.015, tall - 0.015, between(0.04, 0.075)], stone(soot ? '#3a3330' : '#857a70', { side: 'north' }), at((a + b) / 2, y + tall / 2))
        x += long
      }
      y += tall
    }
  }
  const dull: Paint = { color: '#2c2724', layer: 'stone', side: 'north' }
  things.box([hx, HEARTH.bed / 2 - 0.02, 1.5], [hw - 0.1, HEARTH.bed - 0.02, 1], dull)
  course(HEARTH.x[0], HEARTH.x[1], 0, HEARTH.bed, (x, y) => place([x, y, 1.99]))
  for (const [x, turn] of [[HEARTH.x[0] + 0.05, -1], [HEARTH.x[1] - 0.05, 1]] as const) course(-0.5, 0.5, 0, HEARTH.bed, (u, y) => place([x, y, 1.5 + u], [0, (turn * Math.PI) / 2, 0]))
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) things.stone([0.545, 0.5, 0.04], stone('#7c746c', { side: 'north', shine: 0.15 }), place([HEARTH.x[0] + 0.28 + i * 0.56, HEARTH.bed - 0.03, 1.27 + j * 0.52], [-Math.PI / 2, 0, 0]))
  for (const [a, b] of [[HEARTH.x[0] + 0.02, HEARTH.x[0] + 0.34], [HEARTH.x[1] - 0.34, HEARTH.x[1] - 0.02]] as const) {
    things.box([(a + b) / 2, 0.72, 1.4], [b - a - 0.06, 1, 0.7], dull)
    course(a, b, HEARTH.bed, 1.22, (x, y) => place([x, y, 1.74]))
    course(-0.38, 0.38, HEARTH.bed, 1.22, (u, y) => place([b - 0.03, y, 1.4 + u], [0, Math.PI / 2, 0]), b < hx ? 1 : 0)
    course(-0.38, 0.38, HEARTH.bed, 1.22, (u, y) => place([a + 0.03, y, 1.4 + u], [0, -Math.PI / 2, 0]), a > hx ? 1 : 0)
  }
  course(HEARTH.x[0] + 0.3, HEARTH.x[1] - 0.3, HEARTH.bed, 1.3, (x, y) => place([x, y, 1.01]), 1)
  // The hood gets narrower toward the ceiling.
  things.box([hx, 1.3, 1.45], [hw + 0.1, 0.13, 0.96], wood(WOOD.beam, { side: 'north', shine: 0.25 }))
  things.box([hx, 1.93, 1.32], [hw - 0.5, 1.14, 0.64], dull)
  course(HEARTH.x[0] + 0.2, HEARTH.x[1] - 0.2, 1.37, WALL, (x, y) => place([hx + (x - hx) * (1.02 - (y - 1.37) * 0.12), y, 1.72 - (y - 1.37) * 0.1], [-0.1, 0, 0]))
  for (const way of [-1, 1]) course(-0.34, 0.3, 1.37, WALL, (u, y) => place([hx + way * ((hw / 2 - 0.2) * (1.02 - (y - 1.37) * 0.12)), y, 1.36 + u], [0, (way * Math.PI) / 2, 0]))
  // On the mantel.
  things.lathe([[0.07, 0], [0.09, 0.08], [0.05, 0.2], [0.065, 0.24], [0.05, 0.24]], { color: '#2f4a5c', shine: 0.6, side: 'north' }, place([16.35, 1.365, 1.82]), 12)
  things.lathe([[0.14, 0], [0.145, 0.012], [0, 0.02]], { ...PEWTER, side: 'north' }, place([18.35, 1.5, 1.8], [1.35, 0, 0]), 18)
  mug([17.9, 1.365, 1.84], PEWTER, 'north'); mug([16.7, 1.365, 1.86], clay, 'north')
  // Logs, embers, and a kettle on its hook.
  const [fx, fz] = HEARTH.fire
  const log = (at: Triple, turn: Triple, long: number, r: number, burnt = false) => things.lathe([[0, 0], [r, 0], [r, long], [0, long]], burnt ? { color: '#17100c', layer: 'wood' } : { color: shade('#5c4128', 0.25), layer: 'wood', side: 'north' }, place(at, turn), 9)
  log([fx - 0.4, HEARTH.bed + 0.07, fz - 0.12], [0, 0.15, -Math.PI / 2], 0.85, 0.075, true); log([fx - 0.38, HEARTH.bed + 0.07, fz + 0.16], [0, -0.2, -Math.PI / 2], 0.8, 0.07, true); log([fx - 0.32, HEARTH.bed + 0.18, fz + 0.12], [0, 0.55, -1.45], 0.72, 0.06, true)
  for (let i = 0; i < 46; i++) {
    const [a, r] = [next() * 6.28, Math.sqrt(next())]
    bright.lathe([[0, 0], [between(0.02, 0.05), 0.012], [0, between(0.03, 0.06)]], { color: new Color(3.2, between(0.35, 1.1), 0.06).multiplyScalar(between(0.25, 1)), side: 'north' }, place([fx + Math.cos(a) * r * 0.46, HEARTH.bed + 0.005, fz + Math.sin(a) * r * 0.24]), 5)
  }
  things.box([fx, 1.12, fz - 0.05], [hw - 0.7, 0.03, 0.03], { ...IRON, side: 'north' }).box([fx + 0.55, 0.99, fz - 0.05], [0.014, 0.26, 0.014], { ...IRON, side: 'north' })
  things.lathe([[0, 0], [0.12, 0.02], [0.17, 0.1], [0.15, 0.2], [0.165, 0.21], [0.13, 0.21], [0.13, 0.12], [0, 0.11]], { color: '#1a1a1c', shine: 0.5, side: 'north' }, place([fx + 0.55, 0.66, fz - 0.05]), 16)
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) log([15.32 + i * 0.16 + row * 0.08, 0.075 + row * 0.13, 1.08], [Math.PI / 2, 0, 0], 0.5, 0.074)
  things.box([18.6, 0.62, 2.1], [0.02, 0.75, 0.02], IRON, { turn: [-0.18, 0, 0.1] }).box([18.75, 0.62, 2.12], [0.02, 0.72, 0.02], IRON, { turn: [-0.2, 0, 0.02] }).box([18.75, 0.27, 2.2], [0.1, 0.12, 0.02], IRON, { turn: [-0.2, 0, 0.02] })

  // ---- the straw heap ----
  const [sx, sz] = STRAW
  things.lathe([[0.72, 0], [0.62, 0.1], [0.4, 0.22], [0.15, 0.3], [0, 0.31]], { color: '#8a6f35', layer: 'cloth' }, place([sx, 0, sz]), 20)
  for (let i = 0; i < 900; i++) {
    const [a, r] = [next() * 6.283, Math.sqrt(next()) * 0.95]
    const y = Math.max(0.012, 0.31 * (1 - Math.min(1, r / 0.75) ** 1.7)) + between(0, 0.03)
    things.box([sx + Math.cos(a) * r, y, sz + Math.sin(a) * r], [between(0.14, 0.34), 0.008, 0.012], { color: shade('#c09b4c', 0.4) }, { turn: [between(-0.4, 0.4), between(0, 6.28), between(-0.35, 0.35)], faces: 'YZz' })
  }

  // ---- tables, stools, benches ----
  const plate = (x: number, z: number) => things.lathe([[0.05, 0], [0.12, 0.018], [0.115, 0.022], [0, 0.008]], pick([PEWTER, wooden(), { color: '#b8aa8c', shine: 0.3 }]), place([x, TABLE.top, z]), 14)
  const stool = (x: number, z: number, lying = false) => things.within(lying ? place([x, 0.17, z], [Math.PI / 2, 0, 0.7]) : place([x, 0, z], [0, between(0, 6), 0]), () => {
    things.lathe([[0, 0.3], [0.17, 0.3], [0.18, 0.315], [0.175, 0.345], [0, 0.35]], wood(WOOD.table, { shine: 0.25 }), undefined, 14)
    for (const a of [0, 2.09, 4.19]) things.box([Math.cos(a) * 0.12, 0.15, Math.sin(a) * 0.12], [0.036, 0.32, 0.036], wood(WOOD.beam), { turn: [Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18] })
  })
  for (const [x, z] of ROUND_TABLES) {
    const turn = between(0, 3)
    things.lathe([[0, TABLE.top - 0.055], [TABLE.radius - 0.02, TABLE.top - 0.055], [TABLE.radius, TABLE.top - 0.045], [TABLE.radius, TABLE.top - 0.01], [TABLE.radius - 0.012, TABLE.top], [0, TABLE.top]], wood(WOOD.table, { shine: 0.5 }), place([x, 0, z], [0, turn, 0]), 28)
    things.lathe([[0.16, 0.05], [0.08, 0.11], [0.06, 0.25], [0.085, 0.42], [0.2, TABLE.top - 0.05]], wood(WOOD.beam), place([x, 0, z]), 12)
    for (const a of [0, Math.PI / 2]) things.box([x, 0.04, z], [0.8, 0.07, 0.11], wood(WOOD.beam), { turn: [0, turn + a, 0] })
  }
  for (const [x, z] of [[13.6, 6.1], [14.3, 7.45], [4.6, 8.75], [5.75, 7.6], [10.45, 9.9], [9.25, 10.45], [8.65, 9.05], [7.3, 4.45], [9.5, 4.5]] as const) stool(x, z)
  stool(6.55, 9.2, true)
  mug([14.15, TABLE.top, 6.7]); mug([14.8, TABLE.top, 6.75], clay); plate(14.35, 6.2); mug([5.8, TABLE.top, 8.3], wooden()); mug([9.8, TABLE.top, 9.3]); plate(9.75, 9.85); mug([9.2, TABLE.top, 9.15], clay)
  // Cards and dice, left behind.
  for (let i = 0; i < 7; i++) things.box([5.3 + between(-0.25, 0.25), TABLE.top + 0.004 + i * 0.001, 8.25 + between(-0.1, 0.12)], [0.07, 0.003, 0.1], { color: i % 3 ? '#cfc4a4' : '#7a2320' }, { turn: [0, between(0, 6), 0], faces: 'Y' })
  for (const [x, z] of [[9.45, 9.98], [9.55, 9.92]] as const) things.box([x, TABLE.top + 0.016, z], [0.03, 0.03, 0.03], { color: '#e0d6bc', shine: 0.3 }, { turn: [0, x * 9, 0] })
  const [lx, lz, lw] = [(LONG_TABLE.x[0] + LONG_TABLE.x[1]) / 2, (LONG_TABLE.z[0] + LONG_TABLE.z[1]) / 2, LONG_TABLE.x[1] - LONG_TABLE.x[0]]
  for (let i = 0; i < 3; i++) things.box([lx + between(-0.03, 0.03), LONG_TABLE.top - 0.03, lz + (i - 1) * 0.268], [lw, 0.06, 0.258], wood(WOOD.table, { shine: 0.45 }))
  for (const x of [LONG_TABLE.x[0] + 0.5, LONG_TABLE.x[1] - 0.5]) {
    things.box([x, 0.25, lz], [0.1, 0.5, 0.36], wood(WOOD.beam)).box([x, 0.03, lz], [0.14, 0.06, 0.72], wood(WOOD.beam))
    for (const z of [10.6, 12.4]) things.box([x, 0.13, z], [0.07, 0.26, 0.22], wood(WOOD.beam))
  }
  things.box([lx, 0.2, lz], [lw - 1, 0.07, 0.05], wood(WOOD.beam))
  for (const z of [10.6, 12.4]) things.box([lx, 0.29, z], [3.6, 0.055, 0.28], wood(WOOD.table, { shine: 0.35 }))
  mug([2.5, TABLE.top, 11.3], clay); mug([3.9, TABLE.top, 11.72], wooden()); mug([5.5, TABLE.top, 11.6]); plate(3.6, 11.3); plate(2.6, 11.7); plate(5.3, 11.28)
  things.lathe([[0, 0], [0.09, 0.01], [0.1, 0.05], [0.06, 0.09], [0, 0.1]], { color: '#a8743a', layer: 'cloth' }, place([4.3, TABLE.top + 0.005, 11.35], [0, 0.5, 0], [1.5, 1, 1]), 14)

  // ---- stairs to the rooms ----
  const [sw, step] = [STAIRS.x[1] - STAIRS.x[0], (STAIRS.z[1] - STAIRS.z[0]) / STAIRS.steps]
  for (let i = 0; i < STAIRS.steps; i++) {
    const [y, z] = [(i + 1) * STAIRS.rise, STAIRS.z[0] + i * step]
    things.box([STAIRS.x[0] + sw / 2, y - 0.025, z + step / 2 - 0.01], [sw + 0.06, 0.05, step + 0.05], wood(WOOD.table, { shine: 0.25 }))
    things.box([STAIRS.x[0] + sw / 2, (y - 0.05) / 2, z + step / 2 + 0.02], [sw, y - 0.05, step - 0.02], wood(WOOD.beam), { faces: 'xz' })
    if (i % 2 === 0) things.box([STAIRS.x[0] + 0.04, y + 0.3, z + step / 2], [0.045, 0.62, 0.045], wood(WOOD.dark))
  }
  const slope = Math.atan2(STAIRS.rise, step)
  things.box([STAIRS.x[0] + 0.04, STAIRS.rise * (STAIRS.steps / 2 + 0.5) + 0.6, (STAIRS.z[0] + STAIRS.z[1]) / 2], [0.07, 0.06, 2 / Math.cos(slope)], wood(WOOD.table, { shine: 0.4 }), { turn: [-slope, 0, 0] })
  things.box([STAIRS.x[0] + 0.04, 0.48, STAIRS.z[0] - 0.02], [0.12, 0.96, 0.12], wood(WOOD.dark)).lathe([[0, 0], [0.07, 0.05], [0.05, 0.12], [0, 0.14]], wood(WOOD.table, { shine: 0.4 }), place([STAIRS.x[0] + 0.04, 0.96, STAIRS.z[0] - 0.02]), 10)

  // ---- the doors ----
  const middle = (FRONT_DOOR.x[0] + FRONT_DOOR.x[1]) / 2
  for (let i = 0; i < 6; i++) walls.box([FRONT_DOOR.x[0] + 0.133 + i * 0.267, FRONT_DOOR.top / 2, 14.16], [0.255, FRONT_DOOR.top, 0.07], wood('#5a3a22', { side: 'south' }))
  for (const y of [0.35, 1.4]) walls.box([middle, y, 14.11], [1.5, 0.08, 0.02], { ...IRON, side: 'south' })
  for (const x of FRONT_DOOR.x) walls.box([x, FRONT_DOOR.top / 2 + 0.05, 13.96], [0.16, FRONT_DOOR.top + 0.1, 0.16], wood(WOOD.dark, { side: 'south' }))
  walls.box([middle, FRONT_DOOR.top + 0.08, 13.96], [1.9, 0.16, 0.16], wood(WOOD.dark, { side: 'south' }))
  const [cz, cw] = [(CELLAR_DOOR.z[0] + CELLAR_DOOR.z[1]) / 2, CELLAR_DOOR.z[1] - CELLAR_DOOR.z[0]]
  for (const z of CELLAR_DOOR.z) walls.box([18.98, CELLAR_DOOR.top / 2 + 0.04, z], [0.16, CELLAR_DOOR.top + 0.08, 0.16], wood(WOOD.dark, { side: 'east' }))
  walls.box([18.98, CELLAR_DOOR.top + 0.09, cz], [0.2, 0.18, cw + 0.4], wood(WOOD.dark, { side: 'east' }))
  // Behind it steps go down into the dark.
  for (let i = 0; i < 5; i++) things.box([19.55 + i * 0.3, -0.12 - i * 0.2, cz], [0.3, 0.2, cw], { color: new Color('#5b5550').multiplyScalar(0.6 / (1 + i)), layer: 'stone' }, { faces: 'Yx' })
  // A hunting trophy that nobody dusts, a shield, a wreath.
  const boss = (at: Matrix4, side: Side) => walls.within(at, () => {
    walls.lathe([[0.33, -0.01], [0.35, 0], [0.33, 0.02], [0, 0.05]], { color: '#5e1f1a', layer: 'wood', shine: 0.3, side }, undefined, 22).lathe([[0.36, -0.01], [0.36, 0.02], [0.33, 0.03]], { ...IRON, side }, undefined, 22).lathe([[0.09, 0.05], [0.07, 0.1], [0, 0.12]], { ...BRASS, side }, undefined, 14)
    walls.box([0, 0.045, 0], [0.62, 0.02, 0.05], { ...IRON, side }).box([0, 0.045, 0], [0.05, 0.02, 0.62], { ...IRON, side })
  })
  boss(place([18.93, 1.7, 6.9], [0, 0, Math.PI / 2]), 'east')
  for (const turn of [0.7, -0.7]) walls.within(place([18.9 - (turn > 0 ? 0.02 : 0), 1.6, 4.6], [turn, 0, 0]), () => {
    walls.box([0, 0.08, 0], [0.012, 0.95, 0.055], { ...PEWTER, side: 'east' }).box([0, -0.41, 0], [0.035, 0.035, 0.26], { ...BRASS, side: 'east' }).box([0, -0.51, 0], [0.03, 0.18, 0.03], { color: '#3a2416', side: 'east' })
  })
  return room
}

/** Chalk on slate, written with straight lines. */
function chalkBoard(walls: Builder, frame: Paint): void {
  const LETTERS: Record<string, [number, number, number, number][]> = {
    N: [[0, 0, 0, 1], [0, 1, 0.7, 0], [0.7, 0, 0.7, 1]], O: [[0, 0.2, 0, 0.8], [0, 0.8, 0.35, 1], [0.35, 1, 0.7, 0.8], [0.7, 0.8, 0.7, 0.2], [0.7, 0.2, 0.35, 0], [0.35, 0, 0, 0.2]],
    B: [[0, 0, 0, 1], [0, 1, 0.55, 0.9], [0.55, 0.9, 0.5, 0.55], [0, 0.52, 0.5, 0.55], [0.5, 0.52, 0.65, 0.2], [0.65, 0.2, 0, 0]], E: [[0, 0, 0, 1], [0, 1, 0.6, 1], [0, 0.5, 0.5, 0.5], [0, 0, 0.62, 0]],
    R: [[0, 0, 0, 1], [0, 1, 0.6, 0.85], [0.6, 0.85, 0.5, 0.5], [0.5, 0.5, 0, 0.48], [0.2, 0.48, 0.68, 0]],
  }
  walls.within(place([15.25, 1.62, 1.13], [0, 0, -0.03]), () => {
    walls.box([0, 0, 0], [0.9, 0.66, 0.03], { color: '#1a201e', side: 'north' })
    for (const [x, y, w, h] of [[0, 0.34, 0.98, 0.06], [0, -0.34, 0.98, 0.06], [-0.46, 0, 0.06, 0.7], [0.46, 0, 0.06, 0.7]] as const) walls.box([x, y, 0.01], [w, h, 0.05], frame)
    ;['NO', 'BEER'].forEach((word, row) => [...word].forEach((letter, i) => {
      const [size, left] = [0.2, -(word.length * 0.19) / 2 + i * 0.19 + 0.02]
      for (const [x0, y0, x1, y1] of LETTERS[letter]!) {
        const [dx, dy] = [(x1 - x0) * size, (y1 - y0) * size]
        walls.box([left + ((x0 + x1) / 2) * size, 0.05 - row * 0.27 + ((y0 + y1) / 2) * size, 0.018], [Math.hypot(dx, dy) + 0.012, 0.022, 0.004], { color: '#cfd2c8', side: 'north' }, { turn: [0, 0, Math.atan2(dy, dx)], faces: 'Z' })
      }
    }))
  })
}

/** What the door to the cellar can look like. It stands at the origin of its hinge and runs along +z. */
export type DoorState = 'closed' | 'open' | 'broken'
export function cellarDoor(state: DoorState): Builder {
  const [door, long] = [new Builder(), CELLAR_DOOR.z[1] - CELLAR_DOOR.z[0]]
  const planks = (at: Matrix4, keep: (i: number) => boolean = () => true) => door.within(at, () => {
    for (let i = 0; i < 6; i++) if (keep(i)) door.box([0, CELLAR_DOOR.top / 2, (i + 0.5) * (long / 6)], [0.07, CELLAR_DOOR.top - 0.02, long / 6 - 0.012], { color: new Color('#6a4426').multiplyScalar(0.85 + ((i * 7) % 5) * 0.08), layer: 'wood', shine: 0.15 })
    for (const y of [0.32, 1.38]) door.box([-0.045, y, long * 0.46], [0.02, 0.09, long * 0.86], IRON).box([-0.04, y, long / 2], [0.03, 0.14, long * 0.94], { color: '#4a2f1b', layer: 'wood' })
    door.lathe([[0.05, 0], [0.065, 0.01], [0.065, 0.02], [0.05, 0.03]], IRON, place([-0.08, 0.85, long * 0.87], [0, 0, Math.PI / 2]), 12)
  })
  const [x, z] = [19.05, CELLAR_DOOR.z[0]]
  if (state === 'closed') planks(place([x, 0, z]))
  // Swung into the room, against the wall.
  if (state === 'open') planks(place([x - 0.12, 0, z + 0.02], [0, -2.65, 0]))
  if (state === 'broken') {
    // It lies on the steps to the cellar.
    planks(place([19.3, 0.1, z + 0.04], [0, 0.05, -2.15]), (i) => i !== 3)
    const splinter = (at: Triple, turn: Triple, size: number) => door.box(at, [0.05, 0.03, size], { color: '#8d6238', layer: 'wood' }, { turn })
    ;[[18.1, 9.2], [18.5, 10.9], [18.9, 10.2], [17.6, 10.2], [18.7, 9.5], [18.3, 9.8], [18.85, 10.6]].forEach(([a, b], i) => splinter([a!, 0.03, b!], [0, i * 1.7, 0], 0.16 + (i % 3) * 0.13))
    door.box([x, 1.35, z + 0.08], [0.06, 0.5, 0.14], { color: '#6a4426', layer: 'wood' }, { turn: [0.2, 0, 0] })
  }
  return door
}
