// What lies on the ground: water, oil, fire, ice, webs, steam, and whatever a game paints itself.
// One sheet for each kind, only as large as what lies there. So a room without any costs nothing, and a puddle costs a puddle.
import {
  AdditiveBlending, BufferGeometry, Color, DataTexture, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicNodeMaterial, MeshLambertNodeMaterial,
  MeshStandardNodeMaterial, NormalBlending, PlaneGeometry, RepeatWrapping, RGBAFormat, UnsignedByteType, type Material, type Node,
} from 'three/webgpu'
import { abs, attribute, atan, cameraWorldMatrix, float, fract, length, max, min, mix, positionGeometry, positionWorld, sin, smoothstep, texture, transformNormalToView, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { FOOT } from './actors.ts'
import { cloudy, swirl, tile } from './land/tiles.ts'
import { hash, smooth } from './land/numbers.ts'
import { holeOf, type Hole, type HollowPaint } from './hollows.ts'
import type { Ground } from './overlays.ts'
import type { Quality } from './pace.ts'
import type { GroundView } from './view.ts'

type F = Node<'float'>
/** Where a pixel of the ground is, for whoever paints it. */
export interface GroundSpot {
  /** Its place in the scene, in squares. */
  at: Node<'vec2'>
  /** Its place in its own square, 0 to 1. */
  cell: Node<'vec2'>
  /** How much of the ground lies here: 1 in the middle, frayed towards the edge. */
  cover: F
  /** The `color` of the ground. */
  tint: Node<'vec3'>
  /** Seconds. */
  time: F
  /** A tile of noise that repeats, for a place on it: slope (x, y), height and fine veins, all from 0 to 1. Every call reads a texture. */
  noise(at: Node<'vec2'>): Node<'vec4'>
}
export interface GroundPaint {
  /** What `look: { like: … }` or `sign` of a ground calls it. */
  name: string
  doc: string
  /** What it is painted in if the ground names no color. */
  color?: string
  /** What rises from it, in the same color. */
  rises?: 'flames' | 'steam'
  /** It is a hole: how its walls and its bottom look. `paint` is then what lies around its edge. */
  hollow?: HollowPaint
  /** Nothing: only what rises can be seen. Called once for each kind that lies there, when the shader is built. */
  paint?(spot: GroundSpot): { color: Node<'vec3'>; opacity: F; /** Light of its own. */ glow?: Node<'vec3'>; /** 0 is wet, 1 is dry. */ rough?: F; /** Which way it leans: waves, bumps. */ slope?: Node<'vec2'> }
}

/** For what names no color anywhere. */
const PLAIN = '#6a6256'
const rgb = (hex: string) => { const c = new Color(hex); return vec3(c.r, c.g, c.b) }
const WATER: GroundPaint = {
  name: 'water', doc: 'Shallow water with light moving in it.',
  paint({ at, cover, tint, time, noise }) {
    const [a, b] = [noise(at.mul(0.21).add(vec2(time.mul(0.021), time.mul(0.013)))), noise(at.mul(0.33).sub(vec2(time.mul(0.017), time.mul(0.024))))]
    const light = a.w.add(b.w).mul(0.5).pow(1.4)
    return { color: tint.mul(a.z.add(0.55)).add(light.mul(0.22)), opacity: cover.mul(0.78), rough: float(0.14), slope: a.xy.add(b.xy).sub(1).mul(1.1) }
  },
}
const OIL: GroundPaint = {
  name: 'oil', doc: 'A dark film that shimmers in all colors.',
  paint({ at, cover, tint, time, noise }) {
    const a = noise(at.mul(0.17).add(time.mul(0.006)))
    const phase = a.z.mul(21).add(a.w.mul(1.5))
    const film = vec3(sin(phase), sin(phase.add(2.1)), sin(phase.add(4.2))).mul(0.5).add(0.5)
    return { color: tint.mul(0.7).add(film.mul(a.w.mul(0.05).add(0.024))), opacity: cover.mul(0.88), rough: float(0.2), slope: a.xy.sub(0.5).mul(0.7) }
  },
}
const FILM: GroundPaint = {
  name: 'film', doc: 'A smear in the color of the ground. For whatever says nothing about how it looks.', color: PLAIN,
  paint({ at, cover, tint, noise }) {
    const a = noise(at.mul(0.29))
    return { color: tint.mul(a.z.mul(0.7).add(0.65)), opacity: cover.mul(0.8), rough: float(0.45), slope: a.xy.sub(0.5).mul(1.3) }
  },
}
const ICE: GroundPaint = {
  name: 'ice', doc: 'Pale ice with cracks.',
  paint({ at, cover, tint, noise }) {
    const [a, b] = [noise(at.mul(0.19)), noise(at.mul(0.43).add(0.4))]
    const cracks = max(a.w, b.w.mul(0.5))
    return { color: tint.mul(a.z.mul(0.4).add(0.6)).add(cracks.mul(0.35)), opacity: cover.mul(0.84), rough: float(0.22).add(cracks.mul(0.4)), slope: b.xy.sub(0.5).mul(0.35) }
  },
}
const FIRE: GroundPaint = {
  name: 'fire', doc: 'Charred ground with embers, and flames.', color: '#ff9e30', rises: 'flames',
  paint({ at, cover, tint, time, noise }) {
    const [a, b] = [noise(at.mul(0.23)), noise(at.mul(0.41).add(vec2(time.mul(0.03), time.mul(-0.022))))]
    const ember = smoothstep(0.42, 0.75, b.z).add(a.w.mul(b.z).mul(0.9)).mul(cover)
    return { color: vec3(0.022, 0.016, 0.012), opacity: cover.mul(0.86), rough: float(0.95), glow: mix(tint.pow(1.9).mul(0.95), tint.pow(0.8).mul(1.5), ember.clamp(0, 1)).mul(ember).mul(0.9) }
  },
}
const WEB: GroundPaint = {
  name: 'web', doc: 'Threads between all corners.',
  paint({ at, cell, cover, noise }) {
    const bent = cell.sub(0.5).add(noise(at.mul(0.27)).xy.sub(0.5).mul(0.5))
    const far = length(bent)
    const spokes = abs(fract(atan(bent.y, bent.x).div(Math.PI * 2).mul(9)).sub(0.5)).mul(far).mul(0.7)
    const rings = abs(fract(far.mul(5.5)).sub(0.5)).mul(0.18)
    const thread = float(1).sub(smoothstep(0.006, 0.026, min(spokes, rings)))
    return { color: vec3(0.78, 0.8, 0.82), opacity: thread.mul(0.75).add(0.1).mul(cover), rough: float(0.8) }
  },
}
const TRAP: GroundPaint = {
  name: 'trap', doc: 'A loose plate in each square: a bright rim, and lines across it. For traps the party knows of.', color: '#e0602c',
  paint({ cell, cover, tint, time }) {
    const from = abs(cell.sub(0.5))
    const edge = max(from.x, from.y)
    const rim = smoothstep(0.37, 0.4, edge).mul(float(1).sub(smoothstep(0.44, 0.47, edge)))
    const inside = float(1).sub(smoothstep(0.35, 0.38, edge))
    const lines = smoothstep(0.3, 0.38, abs(fract(cell.x.add(cell.y).mul(3)).sub(0.5))).mul(inside)
    const drawn = max(rim, lines.mul(0.5))
    return { color: mix(vec3(0.02, 0.016, 0.014), tint, drawn), opacity: cover.mul(max(drawn.mul(0.95), inside.mul(0.45))), rough: float(0.8), glow: tint.mul(drawn).mul(sin(time.mul(1.6)).mul(0.12).add(0.3)) }
  },
}
const STEAM: GroundPaint = { name: 'steam', doc: 'Clouds. Nothing on the floor.', color: '#e4ebee', rises: 'steam' }
/** Crumbled earth around the edge of a hole. */
const edge: GroundPaint['paint'] = ({ at, cover, tint, noise }) => {
  const a = noise(at.mul(0.35))
  return { color: tint.mul(a.z.mul(0.5).add(0.3)), opacity: cover.mul(0.92), rough: float(0.95), slope: a.xy.sub(0.5).mul(1.6) }
}
/** Layers of earth with stones in them. */
const earth: HollowPaint['paint'] = ({ at, deep, bottom, tint, noise }) => {
  const [a, b] = [noise(at.mul(0.31)), noise(at.mul(0.83).add(0.3))]
  const layers = sin(deep.mul(17).add(a.z.mul(6))).mul(0.12).mul(float(1).sub(bottom)).add(0.8)
  const stones = smoothstep(0.62, 0.7, b.z)
  return { color: mix(tint.mul(a.z.mul(0.7).add(0.4)).mul(layers), vec3(0.3, 0.29, 0.27).mul(b.x.add(0.5)), stones.mul(0.7)), rough: float(0.95) }
}
const PIT: GroundPaint = { name: 'pit', doc: 'A hole with walls of earth.', color: '#8a6f52', paint: edge, hollow: { paint: earth } }
const SPIKED_PIT: GroundPaint = { name: 'spiked-pit', doc: 'A hole with spikes on its bottom and its walls.', color: '#7d6a58', paint: edge, hollow: { paint: earth, spikes: '#b9b4aa' } }
const ACID_PIT: GroundPaint = {
  name: 'acid-pit', doc: 'A hole with something that glows and seethes at the bottom.', color: '#9adf3a',
  paint: (spot) => ({ ...edge!({ ...spot, tint: vec3(0.2, 0.17, 0.12) as unknown as Node<'vec3'> }) }),
  hollow: {
    pool: true,
    paint(spot) {
      const { at, deep, bottom, tint, time, noise } = spot
      const [a, b] = [noise(at.mul(0.33).add(vec2(time.mul(0.02), time.mul(-0.015)))), noise(at.mul(0.71).sub(vec2(time.mul(0.03), time.mul(0.012))))]
      const wall = earth({ ...spot, tint: vec3(0.24, 0.2, 0.14) as unknown as Node<'vec3'> })
      const foam = smoothstep(0.5, 0.85, b.w.add(a.w.mul(0.4)))
      const pool = tint.mul(a.z.mul(0.5).add(0.25)).add(foam.mul(0.3))
      // The pool lights the walls from below.
      return { color: mix(wall.color, pool, bottom), glow: tint.mul(mix(deep.pow(3).mul(0.3), a.z.mul(0.55).add(foam.mul(0.5)).add(0.2), bottom)), rough: mix(float(0.95), float(0.2), bottom) }
    },
  },
}
const HUNGRY_PIT: GroundPaint = {
  name: 'hungry-pit', doc: 'A hole with walls of flesh that chew.', color: '#b0413a',
  paint: (spot) => ({ ...edge!({ ...spot, tint: spot.tint.mul(0.5) as Node<'vec3'> }) }),
  hollow: {
    breathes: 0.2,
    paint({ at, deep, tint, time, noise }) {
      const [a, b] = [noise(at.mul(0.29)), noise(at.mul(0.6).add(0.2))]
      const folds = sin(deep.mul(26).add(a.z.mul(5)).sub(time.mul(1.7))).mul(0.5).add(0.5)
      return { color: tint.mul(folds.mul(0.6).add(0.45)).add(b.w.mul(0.1)), glow: tint.mul(folds.mul(deep).mul(0.12)), rough: float(0.3) }
    },
  },
}
export const GROUND_PAINTS: readonly GroundPaint[] = [WATER, OIL, FILM, ICE, FIRE, WEB, TRAP, STEAM, PIT, SPIKED_PIT, ACID_PIT, HUNGRY_PIT]

/** How many flames and clouds a square has. */
const THICK = { flames: { low: 1, medium: 2, high: 3 }, steam: { low: 1, medium: 1, high: 2 } } as const
/** However much burns, more than this is not drawn. */
const MOST = 700
const SIDE = 256
let noiseTile: DataTexture | null = null
function noiseMap(): DataTexture {
  if (noiseTile) return noiseTile
  const data = tile((x, y) => [cloudy(x, y, 4) * 0.9 + 0.5, 1 - smooth(0, 0.075, Math.abs(swirl(x + 0.13 * swirl(x, y, 4, 7), y, 5, 3)))], 7, SIDE)
  const map = new DataTexture(data, SIDE, SIDE, RGBAFormat, UnsignedByteType)
  map.wrapS = map.wrapT = RepeatWrapping
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return (noiseTile = map)
}
const noiseAt = (at: Node<'vec2'>) => texture(noiseMap(), at) as unknown as Node<'vec4'>
/** Seconds until ground has come or gone. */
const FADE = 0.45
/** A hole of which nobody says how deep it is, in feet. */
const SOME = 6
/** What is further apart than this is another floor, in squares. */
const STEP = 1.5

/** One kind of ground in one color on one floor. */
interface Sheet {
  paint: GroundPaint
  color: string
  layer: string
  now: Float32Array; goal: Float32Array; cover: DataTexture
  floor: Mesh | null
  risen: { mesh: Mesh; level: InstancedBufferAttribute; square: number[] } | null
  /** For a hole: how deep, in feet. */
  feet: number
  hole: Hole | null; sink: { value: number }
  squares: Set<string>
  moving: boolean
}
export class GroundSheets {
  readonly object = new Group()
  #size: [number, number] = [1, 1]
  #ground: Ground | null = null
  #quality: Quality = 'high'
  #paints = new Map(GROUND_PAINTS.map((it) => [it.name, it]))
  #sheets = new Map<string, Sheet>()
  #time = uniform(0)
  #calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  #shown: readonly GroundView[] = []
  #raised: Readonly<Record<string, number>> = {}
  #key = ''
  /** Something with a shape of its own has come or changed, and throws another shadow. */
  onShape: () => void = () => {}
  /** A paint of a game went wrong. */
  onProblem: (text: string) => void = () => {}
  /** Height of the floor closest to a height, in feet. */
  floorAt: (x: number, y: number, near: number) => number = (_x, _y, near) => near

  setSize(size: [number, number], ground: Ground | null, quality: Quality): void {
    this.#clear()
    ;[this.#size, this.#ground, this.#quality] = [size, ground, quality]
    this.#build(true)
  }
  /** Those of a game come first. The names are what `look` of a ground says. */
  setPaints(own: readonly GroundPaint[]): void {
    this.#paints = new Map([...GROUND_PAINTS, ...[...own].reverse()].map((it) => [it.name, it]))
    this.#clear()
    this.#build(true)
  }
  set(grounds: readonly GroundView[], raised: Readonly<Record<string, number>>): void {
    const key = JSON.stringify(grounds)
    if (key === this.#key) return
    ;[this.#key, this.#shown, this.#raised] = [key, grounds, raised]
    this.#build(false)
  }
  update(dt: number): void {
    if (this.#sheets.size === 0) return
    this.#time.value += dt * (this.#calm ? 0.25 : 1)
    for (const [key, sheet] of this.#sheets) {
      if (!sheet.moving) continue
      sheet.moving = this.#fade(sheet, dt / FADE)
      if (sheet.hole && !sheet.moving) this.onShape()
      if (!sheet.moving && sheet.squares.size === 0) { this.#drop(sheet); this.#sheets.delete(key) }
    }
  }
  dispose(): void { this.#clear() }

  #clear(): void {
    for (const sheet of this.#sheets.values()) this.#drop(sheet)
    this.#sheets.clear()
  }
  #drop(sheet: Sheet): void {
    for (const mesh of [sheet.floor, sheet.risen?.mesh]) if (mesh) { mesh.removeFromParent(); mesh.geometry.dispose(); (mesh.material as Material).dispose() }
    if (sheet.hole) { sheet.hole.dispose(); this.onShape() }
    sheet.cover.dispose()
  }
  #build(atOnce: boolean): void {
    const wanted = new Map<string, { paint: GroundPaint; color: string; layer: string; feet: number; squares: Set<string> }>()
    const add = (name: string, named: string | undefined, squares: readonly string[], feet = 0) => {
      const paint = this.#paints.get(name) ?? FILM
      const color = named ?? paint.color ?? PLAIN
      for (const square of squares) {
        const [, , layer = '0'] = square.split(',')
        // Two holes side by side have a wall between them.
        const key = `${paint.name} ${color} ${layer}${paint.hollow ? ` ${feet} ${squares.join(' ')}` : ''}`
        if (!wanted.has(key)) wanted.set(key, { paint, color, layer, feet, squares: new Set() })
        wanted.get(key)!.squares.add(square)
      }
    }
    for (const { look, color, sign, squares, feet } of this.#shown) {
      add(look, color, squares, feet)
      if (sign) add(sign.look, sign.color, squares)
    }
    for (const [key, sheet] of this.#sheets) if (!wanted.has(key)) this.#change(sheet, new Set(), atOnce)
    // What is painted later lies on top: signs come after what they mark.
    for (const [key, { paint, color, layer, feet, squares }] of wanted) {
      let sheet = this.#sheets.get(key)
      if (!sheet) this.#sheets.set(key, (sheet = this.#sheet(paint, color, layer, feet)))
      this.#change(sheet, squares, atOnce)
    }
  }
  #sheet(paint: GroundPaint, color: string, layer: string, feet: number): Sheet {
    const [w, h] = this.#size
    const cover = new DataTexture(new Uint8Array(w * h * 4), w, h, RGBAFormat, UnsignedByteType)
    cover.minFilter = cover.magFilter = LinearFilter
    const sheet: Sheet = { paint, color, layer, now: new Float32Array(w * h), goal: new Float32Array(w * h), cover, floor: null, risen: null, feet: feet || SOME, hole: null, sink: uniform(0), squares: new Set(), moving: false }
    if (paint.paint) try {
      sheet.floor = new Mesh(new BufferGeometry(), this.#material(paint, color, cover))
      sheet.floor.receiveShadow = true
      sheet.floor.renderOrder = 0.5
      this.object.add(sheet.floor)
    } catch (error) { this.onProblem(`the ground look "${paint.name}": ${(error as Error).message}`) }
    return sheet
  }
  #material(paint: GroundPaint, color: string, map: DataTexture): MeshStandardNodeMaterial | MeshLambertNodeMaterial {
    const lies = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -20 }
    // Weak chips feel every reflection on a wet floor.
    const material = this.#quality === 'low' ? new MeshLambertNodeMaterial(lies) : new MeshStandardNodeMaterial(lies)
    const noise = noiseAt
    const at = positionWorld.xz as unknown as Node<'vec2'>
    // The edges fray, the middles of the squares stay what they are.
    const fray = noise(at.mul(0.37) as Node<'vec2'>)
    const here = texture(map, at.add(fray.xy.sub(0.5).mul(0.5)).div(vec2(...this.#size))).x
    const cover = smoothstep(0.38, 0.56, here.add(fray.z.sub(0.5).mul(0.22).mul(smoothstep(0, 0.2, here)))) as unknown as F
    const { color: tint, opacity, glow, rough, slope } = paint.paint!({ at, cell: fract(at) as Node<'vec2'>, cover, tint: rgb(color) as unknown as Node<'vec3'>, time: this.#time as unknown as F, noise })
    material.colorNode = tint
    material.opacityNode = paint.hollow ? opacity.mul(float(1).sub(this.#open(map, undefined, 0.03))) : opacity
    if (glow) material.emissiveNode = glow
    if (material instanceof MeshStandardNodeMaterial) {
      material.roughnessNode = rough ?? float(0.8)
      material.metalnessNode = float(0)
    }
    if (slope) material.normalNode = transformNormalToView(vec3(slope.x, 1, slope.y).normalize())
    return material
  }
  /** 1 where a hole gapes. Its edge is rough, and always inside its squares: so the ground hangs a little over the walls. */
  #open(map: DataTexture, at = positionWorld.xz as unknown as Node<'vec2'>, less = 0): F {
    const here = texture(map, at.div(vec2(...this.#size))).x
    return smoothstep(0.5 + less, 0.53 + less, here.sub(noiseAt(at.mul(0.55) as Node<'vec2'>).z.mul(0.16))) as unknown as F
  }
  #dig(sheet: Sheet, squares: ReadonlySet<string>): void {
    sheet.hole?.dispose()
    sheet.hole = null
    const { hollow } = sheet.paint
    const inside = [...squares].filter((s) => this.#index(s) !== null)
    if (!hollow || inside.length === 0) return
    try {
      const top = (x: number, y: number) => this.#heightOf(x, y, this.#raised[`${Math.floor(x)},${Math.floor(y)}${sheet.layer === '0' ? '' : `,${sheet.layer}`}`] ?? this.#raised[inside[0]!])
      const spot = { tint: rgb(sheet.color) as unknown as Node<'vec3'>, time: this.#time as unknown as F, noise: noiseAt }
      sheet.hole = holeOf(inside, top, sheet.feet, hollow, this.#floor(squares, sheet.layer), (at, less) => this.#open(sheet.cover, at, less), sheet.sink as unknown as F, spot, this.#quality)
      for (const it of [sheet.hole.inside, sheet.hole.spikes, sheet.hole.lid]) if (it) this.object.add(it)
      this.onShape()
    } catch (error) { this.onProblem(`the ground look "${sheet.paint.name}": ${(error as Error).message}`) }
  }
  #change(sheet: Sheet, squares: Set<string>, atOnce: boolean): void {
    if (!atOnce && squares.size === sheet.squares.size && [...squares].every((s) => sheet.squares.has(s))) return
    const all = new Set([...sheet.squares, ...squares])
    sheet.squares = squares
    sheet.goal.fill(0)
    for (const square of squares) { const i = this.#index(square); if (i !== null) sheet.goal[i] = 1 }
    sheet.floor?.geometry.dispose()
    if (sheet.floor) sheet.floor.geometry = this.#floor(all, sheet.layer)
    // Its squares are part of its name, so it only comes and goes, and keeps its shape while it goes.
    if (sheet.paint.hollow && squares.size > 0) this.#dig(sheet, squares)
    if (sheet.paint.rises) this.#rise(sheet, all, sheet.paint.rises)
    sheet.moving = this.#fade(sheet, atOnce ? 1 : 0)
  }
  #index(square: string): number | null {
    const [x, y] = square.split(',').map(Number) as [number, number]
    const [w, h] = this.#size
    return x < 0 || y < 0 || x >= w || y >= h ? null : y * w + x
  }
  /** Moves on by a share. False: everything is where it should be. */
  #fade({ now, goal, cover, risen, sink }: Sheet, share: number): boolean {
    let moving = false
    let most = 0
    const data = cover.image.data as Uint8Array
    for (let i = 0; i < now.length; i++) {
      most = Math.max(most, now[i]!)
      const far = goal[i]! - now[i]!
      if (far === 0 && data[i * 4] === Math.round(now[i]! * 255)) continue
      now[i] = Math.abs(far) <= share ? goal[i]! : now[i]! + Math.sign(far) * share
      data[i * 4] = Math.round(now[i]! * 255)
      moving ||= now[i] !== goal[i]
    }
    cover.needsUpdate = true
    sink.value = moving ? most : Math.round(most)
    if (risen) {
      risen.square.forEach((at, i) => risen.level.setX(i, now[at]!))
      risen.level.needsUpdate = true
    }
    return moving
  }
  #heightOf(x: number, y: number, raised: number | undefined): number {
    const land = this.#ground ? Math.max(0, this.#ground.height(x, y)) : null
    // The rules know the height of a slope only roughly. What is drawn has to lie on what is drawn.
    if (raised === undefined || (land !== null && Math.abs(raised * FOOT - land) < STEP)) return land ?? 0
    return this.floorAt(x, y, raised) * FOOT
  }
  /** Only the squares where something lies, and a hand around them for the frayed edge. */
  #floor(squares: ReadonlySet<string>, layer: string): BufferGeometry {
    const [w, h] = this.#size
    const above = layer !== '0'
    const cells = new Map<string, number | undefined>()
    for (const square of squares) cells.set(square.split(',').slice(0, 2).join(','), this.#raised[square])
    for (const square of squares) {
      const [x, y] = square.split(',').map(Number) as [number, number]
      // Up there the next square may be air.
      if (!above) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const next = `${x + dx},${y + dy}`; if (!cells.has(next)) cells.set(next, this.#raised[next] ?? this.#raised[square]) }
    }
    const [positions, normals, index]: [number[], number[], number[]] = [[], [], []]
    for (const [key, raised] of cells) {
      const [x, y] = key.split(',').map(Number) as [number, number]
      if (x < 0 || y < 0 || x >= w || y >= h) continue
      // Slopes bend. A flat floor needs no more than its corners.
      const n = raised !== undefined || this.#ground ? 4 : 1
      const first = positions.length / 3
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const inside = (v: number) => Math.min(0.999, Math.max(0.001, v / n))
        positions.push(x + i / n, this.#heightOf(x + inside(i), y + inside(j), raised) + (n > 1 ? 0.03 : 0.012), y + j / n)
        normals.push(0, 1, 0)
      }
      const height = (a: number) => positions[a * 3 + 1]!
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const a = first + j * (n + 1) + i
        const [b, c, d] = [a + n + 1, a + n + 2, a + 1]
        // The same corners as the hills, so that nothing of them looks through.
        index.push(...(Math.abs(height(a) - height(c)) <= Math.abs(height(b) - height(d)) ? [a, b, c, a, c, d] : [a, b, d, b, c, d]))
      }
    }
    return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3)).setAttribute('normal', new Float32BufferAttribute(normals, 3)).setIndex(index)
  }
  /** Flames and clouds: flat pictures that turn towards the camera, all of one kind in one go. */
  #rise(sheet: Sheet, squares: ReadonlySet<string>, what: 'flames' | 'steam'): void {
    const many = Math.max(1, Math.min(THICK[what][this.#quality], Math.floor(MOST / Math.max(1, squares.size))))
    const [spots, seeds, square]: [number[], number[], number[]] = [[], [], []]
    for (const key of [...squares].slice(0, MOST)) {
      const at = this.#index(key)
      if (at === null) continue
      const [x, y] = key.split(',').map(Number) as [number, number]
      for (let i = 0; i < many; i++) {
        const r = (salt: number) => hash(x, y, i * 7 + salt)
        const [px, py] = [x + 0.18 + r(1) * 0.64, y + 0.18 + r(2) * 0.64]
        spots.push(px, this.#heightOf(px, py, this.#raised[key]), py)
        seeds.push(r(3), 0.75 + r(4) * 0.55)
        square.push(at)
      }
    }
    if (!sheet.risen) {
      const mesh = new Mesh(new BufferGeometry(), what === 'flames' ? this.#flames(sheet.color) : this.#steam(sheet.color))
      mesh.frustumCulled = false
      mesh.renderOrder = 5
      this.object.add(mesh)
      sheet.risen = { mesh, level: new InstancedBufferAttribute(new Float32Array(0), 1), square }
    }
    const plane = what === 'flames' ? new PlaneGeometry(1.05, 1.35).translate(0, 0.6, 0) : new PlaneGeometry(1.9, 1.5).translate(0, 0.6, 0)
    const geometry = new InstancedBufferGeometry()
    geometry.index = plane.index
    for (const name of ['position', 'normal', 'uv']) geometry.setAttribute(name, plane.getAttribute(name))
    geometry.setAttribute('spot', new InstancedBufferAttribute(new Float32Array(spots), 3))
    geometry.setAttribute('seed', new InstancedBufferAttribute(new Float32Array(seeds), 2))
    const level = new InstancedBufferAttribute(new Float32Array(square.length), 1).setUsage(DynamicDrawUsage) as InstancedBufferAttribute
    geometry.setAttribute('level', level)
    geometry.instanceCount = square.length
    sheet.risen.mesh.geometry.dispose()
    sheet.risen.mesh.geometry = geometry
    sheet.risen.mesh.visible = square.length > 0
    Object.assign(sheet.risen, { level, square })
  }
  /** Turned to the camera, but upright. `size`: how large, by how much of the ground is there. */
  #upright() {
    const spot = attribute('spot', 'vec3') as unknown as Node<'vec3'>
    const seed = attribute('seed', 'vec2') as unknown as Node<'vec2'>
    const level = attribute('level', 'float') as unknown as F
    const right = (cameraWorldMatrix as unknown as { element(i: number): Node<'vec4'> }).element(0).xz.normalize()
    const size = seed.y.mul(smoothstep(0, 1, level))
    const place = vec3(right.x.mul(positionGeometry.x), positionGeometry.y, right.y.mul(positionGeometry.x)).mul(size).add(spot)
    return { place, seed: varying(seed.x) as unknown as F, level: varying(level) as unknown as F }
  }
  #flames(tint: string): MeshBasicNodeMaterial {
    const it = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false })
    const { place, seed, level } = this.#upright()
    it.positionNode = place
    const time = this.#time.add(seed.mul(20))
    const p = uv()
    const a = texture(noiseMap(), vec2(p.x.mul(0.26).add(seed), p.y.mul(0.22).sub(time.mul(0.3))))
    const b = texture(noiseMap(), vec2(p.x.mul(0.5).add(seed.mul(3)), p.y.mul(0.4).sub(time.mul(0.55))))
    // Broad at the foot, torn at the tip, and it leans to and fro.
    const side = abs(p.x.sub(0.5).add(a.x.sub(0.5).mul(p.y).mul(1.1)).add(sin(time.mul(3.1)).mul(0.05).mul(p.y))).mul(2)
    const body = float(1).sub(side.div(float(0.95).sub(p.y.mul(0.5)))).clamp(0, 1)
    const heat = smoothstep(0.1, 1.15, body.mul(1.05).add(a.z.add(b.z).sub(1).mul(2.1)).sub(p.y.mul(0.5))).mul(smoothstep(0, 0.12, p.y))
    // From the edge to the heart: deeper than the color, the color, and nearly white.
    const hue = rgb(tint)
    const color = mix(mix(hue.pow(2.2).mul(0.7), hue, smoothstep(0.1, 0.6, heat)), hue.pow(0.3), smoothstep(0.6, 1, heat))
    it.colorNode = vec4(color.mul(heat).mul(0.95).mul(level), 1)
    return it
  }
  #steam(tint: string): MeshBasicNodeMaterial {
    const it = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: NormalBlending })
    const { place, seed, level } = this.#upright()
    it.positionNode = place
    const p = uv()
    const n = texture(noiseMap(), vec2(p.x.mul(0.3).add(seed), p.y.mul(0.25).sub(this.#time.mul(0.035)))).z
    it.colorNode = mix(rgb(tint).mul(0.55), rgb(tint), n)
    it.opacityNode = float(1).sub(smoothstep(0.1, 0.5, length(p.sub(0.5)))).mul(smoothstep(0.25, 0.8, n)).mul(level).mul(0.6)
    return it
  }
}
