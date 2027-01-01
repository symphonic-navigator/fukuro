// Colored squares on the ground: one texture pixel per square, and a shader that draws fills with soft borders.
import { Vector2, Vector3, BufferGeometry, DataTexture, DoubleSide, Float32BufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicNodeMaterial, NearestFilter, PlaneGeometry, CircleGeometry, RGBAFormat, UnsignedByteType, Color, Group, type Node } from 'three/webgpu'
import { abs, attribute, float, fract, fwidth, max, min, mix, positionWorld, smoothstep, step, texture, uniform, uv, vec2, vec4, length } from 'three/tsl'
import { FOOT } from './actors.ts'
import { RangeSheet, wave } from './range.ts'
import type { Overlays, Point2, SquareKind } from './view.ts'

export const SQUARE_COLORS: Record<Exclude<SquareKind, 'range'>, string> = {
  place: '#8fd6c0', reach: '#4aa8ff', far: '#ffc04a', through: '#ff7f50', zone: '#b9a3ff', area: '#ff7a2f', danger: '#ff3b3b', target: '#ff5a4a', blocked: '#d02040', hover: '#ffffff', found: '#5ce0b8', watched: '#ff6a4a', glimpsed: '#e8c45a', hidden: '#58cfa6',
}
/** `range` has a sheet of its own. */
type Painted = keyof typeof SQUARE_COLORS
const ORDER: Painted[] = ['place', 'hidden', 'glimpsed', 'watched', 'reach', 'far', 'zone', 'through', 'found', 'area', 'danger', 'target', 'blocked', 'hover']
const FAINT: Painted[] = ['place', 'watched', 'glimpsed', 'hidden', 'reach', 'far', 'zone', 'blocked']
/** What sneaking is worth covers half the picture, so it is only a breath of color. */
const SOFT: Painted[] = ['watched', 'glimpsed', 'hidden']
/** Drawn in stripes, so that nobody has to tell them by their color. The alpha says so to the shader. */
const STRIPED: Painted = 'through'
const STRIPES = 200
const STEPS = 200
/** Places where friends help. The dark rim keeps the signs readable on every ground. */
const HELP = { light: '#ffd75e', rim: '#1a1206' }
/** Runs of a charge. */
const RUN = { light: '#9fd8ff', risky: '#ffb05a', shut: '#ff4a3a', rim: '#07121e' }
/** Somebody strikes on the way: the red of the steps where they do. */
const STRIKE = { light: '#ff4a3a', rim: '#1c0503' }
/** Farther than any scene is large, in squares. */
const EVERYWHERE = 1e4
type Flat = [x: number, y: number]
/** A fine stroke of gold with a soft shade around it, so that it can be read on light and on dark ground. `closed`: the last point leads back to the first. */
function stroke(points: Flat[], width: number, closed: boolean, shade = 0.055): { light: Strip; shade: Strip } {
  const n = points.length
  const along = (i: number): Flat => { const [a, b] = [points[i]!, points[(i + 1) % n]!]; const long = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / long, (b[1] - a[1]) / long] }
  // Across the stroke at each point. In a corner it reaches further, so that both arms stay equally wide.
  const sides = points.map((_, i): Flat => {
    const [into, out] = [along(closed ? (i + n - 1) % n : Math.max(0, i - 1)), along(closed ? i : Math.min(n - 2, i))]
    const [x, y] = [into[0] + out[0], into[1] + out[1]]
    const more = 2 / (x * x + y * y)
    return [-y * more, x * more]
  })
  const band = (reach: number, color: string, alphas: [number, number]): Strip => ({
    color, alphas, closed,
    rows: points.map(([x, y], i) => [-1, 0, 1].map((side): Flat => [x + sides[i]![0] * side * reach, y + sides[i]![1] * side * reach])),
  })
  return { light: band(width / 2, HELP.light, [0.95, 0.95]), shade: band(width / 2 + shade, HELP.rim, [0, 0.75]) }
}
interface Strip { rows: Flat[][]; color: string; /** At the edges and in the middle. */ alphas: [edge: number, middle: number]; closed: boolean }
/** First all shades, then all light, so that no shade darkens a neighbour. */
function fine(strokes: { light: Strip; shade: Strip }[]): BufferGeometry {
  const [positions, colors, index]: [number[], number[], number[]] = [[], [], []]
  for (const { rows, color, alphas: [edge, middle], closed } of [...strokes.map((s) => s.shade), ...strokes.map((s) => s.light)]) {
    const first = positions.length / 3
    const { r, g, b } = new Color(color)
    for (const row of rows) row.forEach(([x, y], i) => { positions.push(x, 0, y); colors.push(r, g, b, i === 1 ? middle : edge) })
    for (let i = 0; i < rows.length - (closed ? 0 : 1); i++) for (const side of [0, 1]) {
      const [a, c] = [first + i * 3 + side, first + ((i + 1) % rows.length) * 3 + side]
      index.push(a, c, a + 1, a + 1, c, c + 1)
    }
  }
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3)).setAttribute('color', new Float32BufferAttribute(colors, 4)).setIndex(index)
}
const arc = (x: number, r: number, from: number, to: number, steps: number): Flat[] => Array.from({ length: steps }, (_, i) => { const turn = from + ((to - from) * i) / steps; return [x + Math.cos(turn) * r, Math.sin(turn) * r] })
/** Two slim points that close in on what is between them. */
const pincer = (): BufferGeometry => fine([-1, 1].map((side) => stroke([[side * 0.22, -0.14], [side * 0.09, 0], [side * 0.22, 0.14]], 0.042, false)))
/** Two small links of a chain: together. */
const links = (): BufferGeometry => fine([-1, 1].map((side) => stroke(arc(side * 0.07, 0.105, 0, 2 * Math.PI, 28), 0.032, true)))
type Band = NonNullable<Overlays['pairs']>[number] & { colors?: { light: string; rim: string }; /** How much broader than usual. */ broad?: number }
/** Uneven ground: where the sheets lie, and which squares show the grid. */
export interface Ground { height(x: number, y: number): number; open(x: number, y: number): boolean }
/** The sheets win against ground that is a hand higher than they think. */
const LIFTED = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }

export class SquareOverlay {
  readonly object = new Group()
  #size: [number, number] = [1, 1]
  #ground: Ground | null = null
  #layers: { mesh: Mesh; texture: DataTexture; kinds: Painted[] }[] = []
  #dots: InstancedMesh
  #helps: Record<'flanking' | 'team', InstancedMesh>
  #pairs = new Group()
  #range = new RangeSheet()
  #pairsKey = ''
  /** The grid comes and goes softly. */
  #grid = uniform(0)
  /** The squares spread from here, so far, with a bright edge. */
  #from = uniform(new Vector2())
  #reach = uniform(EVERYWHERE)
  #gridGoal = 0
  #lines: Mesh | null = null
  /** Squares on floors above the ground: colors, and the grid. */
  #raised: { fill: Mesh; grid: Mesh } | null = null
  #raisedKey = ''
  /** Height of the floor closest to a height, in feet. Stairs are not flat. */
  floorAt: (x: number, y: number, near: number) => number = (_x, _y, near) => near

  constructor() {
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
    this.#dots = new InstancedMesh(new CircleGeometry(0.13, 20).rotateX(-Math.PI / 2), material, STEPS)
    this.#dots.count = 0
    this.#dots.position.y = 0.05
    this.#dots.renderOrder = 4
    this.#dots.frustumCulled = false
    this.#dots.setColorAt(0, new Color())
    const sign = (shape: BufferGeometry) => {
      const mesh = new InstancedMesh(shape, new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, vertexColors: true, side: DoubleSide, ...LIFTED }), STEPS)
      mesh.count = 0
      mesh.position.y = 0.055
      mesh.renderOrder = 3
      mesh.frustumCulled = false
      return mesh
    }
    this.#helps = { flanking: sign(pincer()), team: sign(links()) }
  }
  setSize(size: [number, number], ground: Ground | null = null): void {
    this.#size = size
    this.#ground = ground
    for (const layer of this.#layers) {
      layer.mesh.geometry.dispose()
      ;(layer.mesh.material as MeshBasicNodeMaterial).dispose()
      layer.texture.dispose()
    }
    this.object.clear()
    this.#range.drop()
    this.#raised = null
    this.#raisedKey = ''
    this.object.add(this.#dots, this.#helps.flanking, this.#helps.team, this.#pairs, this.#lines = this.#gridMesh())
    // Two layers, so that an area of effect shows above the squares in reach.
    this.#layers = [['place', 'hidden', 'glimpsed', 'watched', 'reach', 'far', 'zone', 'through', 'found'] as Painted[], ['area', 'danger', 'target', 'blocked', 'hover'] as Painted[]].map((kinds, i) => {
      const map = new DataTexture(new Uint8Array(size[0] * size[1] * 4), size[0], size[1], RGBAFormat, UnsignedByteType)
      map.minFilter = map.magFilter = NearestFilter
      map.needsUpdate = true
      const mesh = new Mesh(this.#plane(), squareMaterial(map, size))
      mesh.position.y = 0.02 + i * 0.01 + (ground ? 0.03 : 0)
      mesh.renderOrder = 1 + i
      mesh.visible = false
      this.object.add(mesh)
      return { mesh, texture: map, kinds }
    })
  }
  /** A flat sheet, or one that lies on the ground square by square. */
  #plane(open = false): BufferGeometry {
    const [width, height] = this.#size
    const ground = this.#ground
    if (!ground) return new PlaneGeometry(width, height).rotateX(-Math.PI / 2).translate(width / 2, 0, height / 2)
    const n = 4
    const [positions, index]: [number[], number[]] = [[], []]
    for (let x = 0; x < width; x++) for (let y = 0; y < height; y++) {
      if (open && !ground.open(x, y)) continue
      const first = positions.length / 3
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        // Just inside the square, so that the edge of a jetty stays an edge.
        const [px, py] = [x + Math.min(0.999, Math.max(0.001, i / n)), y + Math.min(0.999, Math.max(0.001, j / n))]
        positions.push(x + i / n, Math.max(0.01, ground.height(px, py)), y + j / n)
        const a = first + j * (n + 1) + i
        if (i < n && j < n) index.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2)
      }
    }
    return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3)).setIndex(index)
  }
  #setRaised(squares: NonNullable<Overlays['squares']>, raised: Record<string, number>): void {
    const kinds = new Map<string, Painted>()
    for (const kind of ORDER) for (const key of squares[kind] ?? []) if (raised[key] !== undefined) kinds.set(key, kind)
    const wanted = JSON.stringify([[...kinds], Object.keys(raised).length])
    if (wanted === this.#raisedKey) return
    this.#raisedKey = wanted
    if (this.#raised) for (const mesh of [this.#raised.fill, this.#raised.grid]) { mesh.removeFromParent(); mesh.geometry.dispose(); (mesh.material as MeshBasicNodeMaterial).dispose() }
    this.#raised = null
    const all = Object.keys(raised)
    if (all.length === 0) return
    const make = (keys: string[], colorOf: (key: string) => [number, number, number, number], node: (inside: Node<'vec4'>) => Node<'vec4'>, lift: number) => {
      const [positions, colors, uvs, index]: [number[], number[], number[], number[]] = [[], [], [], []]
      for (const key of keys) {
        const [x, y] = key.split(',').map(Number) as [number, number]
        const color = colorOf(key)
        const first = positions.length / 3
        for (const v of [0, 0.5, 1]) for (const u of [0, 0.5, 1]) {
          const at = (n: number) => Math.min(0.96, Math.max(0.04, n))
          positions.push(x + u, this.floorAt(x + at(u), y + at(v), raised[key]!) * FOOT + lift, y + v)
          colors.push(...color)
          uvs.push(u, v)
        }
        for (const a of [0, 1, 3, 4]) index.push(first + a, first + a + 3, first + a + 1, first + a + 1, first + a + 3, first + a + 4)
      }
      const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3)).setAttribute('tint', new Float32BufferAttribute(colors, 4)).setAttribute('uv', new Float32BufferAttribute(uvs, 2)).setIndex(index)
      const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, ...LIFTED })
      material.colorNode = node(attribute('tint', 'vec4') as unknown as Node<'vec4'>)
      const mesh = new Mesh(geometry, material)
      mesh.renderOrder = 2
      this.object.add(mesh)
      return mesh
    }
    const near = min(min(uv().x, float(1).sub(uv().x)), min(uv().y, float(1).sub(uv().y)))
    this.#raised = {
      fill: make([...kinds.keys()], (key) => { const c = new Color(SQUARE_COLORS[kinds.get(key)!]); return [c.r, c.g, c.b, kinds.get(key) === STRIPED ? STRIPES / 255 : FAINT.includes(kinds.get(key)!) ? 0.6 : 1] }, (tint) => vec4(tint.rgb, tint.a.mul(mix(float(0.7), float(0.24), smoothstep(0.02, 0.09, near))).mul(stripes(tint.a, uv()))), 0.04),
      grid: make(all, () => [0.75, 0.82, 0.95, 0.14], (tint) => vec4(tint.rgb, tint.a.mul(this.#grid).mul(this.#spread()).mul(float(1).sub(smoothstep(0.01, 0.03, near)))), 0.03),
    }
  }
  #spread() {
    const behind = this.#reach.sub(length(positionWorld.xz.sub(this.#from)))
    return smoothstep(0, 0.7, behind).mul(float(1).sub(smoothstep(0.5, 7, behind)).mul(5).add(1))
  }
  /** How far the grid has spread, in squares from a place. Null: it is everywhere. */
  spread(ring: { at: Point2; reach: number } | null): void {
    this.#reach.value = Math.min(EVERYWHERE, ring?.reach ?? EVERYWHERE)
    if (!ring) return
    this.#from.value.set(ring.at.x, ring.at.y)
    this.#grid.value = this.#gridGoal
  }
  #gridMesh(): Mesh {
    // At least as wide as a pixel, or the lines fall apart into dashes when few pixels are drawn. Wider means fainter.
    const wide = max(fwidth(positionWorld.xz), 0.02)
    const near = abs(fract(positionWorld.xz).sub(0.5)).oneMinus().sub(0.5).div(wide).oneMinus().clamp(0, 1).mul(float(0.02).div(wide))
    const line = max(near.x, near.y)
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
    material.colorNode = vec4(0.75, 0.82, 0.95, line.mul(0.14).mul(this.#grid).mul(this.#spread()))
    if (this.#ground) Object.assign(material, LIFTED)
    const mesh = new Mesh(this.#plane(true), material)
    mesh.position.y = this.#ground ? 0.03 : 0.015
    return mesh
  }
  update(dt: number): void {
    const far = this.#gridGoal - this.#grid.value
    this.#grid.value = Math.abs(far) < 0.01 ? this.#gridGoal : this.#grid.value + far * (1 - Math.exp(-dt * 7))
    if (this.#lines) this.#lines.visible = this.#grid.value > 0
    if (this.#raised) this.#raised.grid.visible = this.#grid.value > 0
  }
  #levels: Readonly<Record<string, number>> = {}
  /** Into so many pieces a side of a square is cut. */
  get #parts(): number { return this.#ground || Object.keys(this.#levels).length > 0 ? 4 : 1 }
  /** The ground has a height everywhere, a floor only where one can stand. */
  #under = (key: string, x: number, y: number): number => (this.#levels[key] === undefined ? Math.max(0, this.#ground?.height(x, y) ?? 0) : this.floorAt(x, y, this.#levels[key]!) * FOOT)
  /** A ring of light over these squares, wherever they lie. */
  wave(what: Parameters<typeof wave>[0]): ReturnType<typeof wave> { return wave(what, this.#parts, this.#under) }
  set({ squares = {}, path = [], risky = [], grid = true, raised = {}, helps = [], pairs = [], runs = [], strikes = [] }: Overlays): void {
    this.#setRaised(squares, raised)
    this.#levels = raised
    const range = this.#range.set(squares.range ?? [], this.#parts, this.#under)
    if (range && !range.parent) this.object.add(range)
    this.#gridGoal = grid ? 1 : 0
    const [width, height] = this.#size
    for (const { mesh, texture: map, kinds } of this.#layers) {
      const data = map.image.data as Uint8Array
      data.fill(0)
      mesh.visible = false
      for (const kind of ORDER) {
        if (!kinds.includes(kind)) continue
        const color = new Color(SQUARE_COLORS[kind])
        const alpha = kind === STRIPED ? STRIPES : SOFT.includes(kind) ? 70 : FAINT.includes(kind) ? 150 : 255
        for (const key of squares[kind] ?? []) {
          if (raised[key] !== undefined) continue
          const [x, y, layer] = key.split(',').map(Number) as [number, number, number?]
          if (layer || x < 0 || y < 0 || x >= width || y >= height) continue
          data.set([color.r * 255, color.g * 255, color.b * 255, alpha], (y * width + x) * 4)
          mesh.visible = true
        }
      }
      map.needsUpdate = true
    }
    const matrix = new Matrix4()
    const plain = new Color('#e8f4ff')
    const danger = new Color('#ff4a3a')
    this.#dots.count = Math.min(STEPS, path.length)
    path.slice(0, STEPS).forEach(({ x, y, height = 0 }, i) => {
      const last = i === path.length - 1
      this.#dots.setMatrixAt(i, matrix.makeScale(last ? 1.8 : 1, 1, last ? 1.8 : 1).setPosition(x, Math.max(0, height * FOOT, this.#ground?.height(x, y) ?? 0), y))
      this.#dots.setColorAt(i, risky.includes(i) ? danger : plain)
    })
    this.#dots.instanceMatrix.needsUpdate = true
    if (this.#dots.instanceColor) this.#dots.instanceColor.needsUpdate = true
    for (const kind of ['flanking', 'team'] as const) {
      const mesh = this.#helps[kind]
      const places = helps.filter((h) => h.kind === kind).slice(0, STEPS)
      mesh.count = places.length
      mesh.visible = places.length > 0
      places.forEach(({ at }, i) => mesh.setMatrixAt(i, matrix.makeTranslation(at.x, this.#lies(at), at.y)))
      mesh.instanceMatrix.needsUpdate = true
    }
    this.#setPairs([...pairs, ...runs.map(({ risky = false, shut = false, ...run }): Band => ({ ...run, head: true, colors: { light: shut ? RUN.shut : risky ? RUN.risky : RUN.light, rim: RUN.rim } })), ...strikes.map(({ from, to }): Band => ({ from, to, head: true, free: 0.12, colors: STRIKE, broad: 1.8 }))])
  }
  /** Halfway between two places, where a band between them lies. */
  middle(from: Point2, to: Point2): Vector3 {
    const at = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, height: ((from.height ?? 0) + (to.height ?? 0)) / 2 }
    return new Vector3(at.x, this.#lies(at) + 0.06, at.y)
  }
  #lies({ x, y, height = 0 }: Point2): number { return Math.max(0, height * FOOT, this.#ground?.height(x, y) ?? 0) }
  /** Bands on the ground: between those who work together, and where somebody could run. */
  #setPairs(pairs: Band[]): void {
    const key = JSON.stringify(pairs)
    if (key === this.#pairsKey) return
    this.#pairsKey = key
    for (const old of [...this.#pairs.children] as Mesh[]) { old.removeFromParent(); old.geometry.dispose(); (old.material as MeshBasicNodeMaterial).dispose() }
    for (const { from, to, free = 0, head = false, faint = false, colors: { light, rim } = HELP, broad = 1 } of pairs) {
      const long = Math.hypot(to.x - from.x, to.y - from.y)
      const [dx, dy] = [(to.x - from.x) / Math.max(0.01, long), (to.y - from.y) / Math.max(0.01, long)]
      const [start, end] = [Math.min(0.32, long / 4), Math.max(long / 3, long - free)]
      const neck = head ? Math.max(start, end - 0.24) : end
      const place = (along: number, aside: number) => {
        const [x, y] = [from.x + dx * along - dy * aside, from.y + dy * along + dx * aside]
        return [x, this.#lies({ x, y, height: (from.height ?? 0) + ((to.height ?? 0) - (from.height ?? 0)) * (along / Math.max(0.01, long)) }) + 0.06, y]
      }
      const [positions, colors, index]: [number[], number[], number[]] = [[], [], []]
      for (const [color, wide, more] of [[rim, 0.075, 0.035], [light, 0.045, 0]] as const) {
        const { r, g, b } = new Color(color)
        const first = positions.length / 3
        const steps = Math.max(1, Math.ceil((neck - start) * 4))
        for (let i = 0; i <= steps; i++) for (const side of [-1, 1]) positions.push(...place(start - more + ((neck - start + more) * i) / steps, side * wide * broad))
        for (let i = 0; i < steps; i++) { const a = first + i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
        if (head) {
          const a = positions.length / 3
          positions.push(...place(neck - more, -0.16 * broad ** 0.5 - more), ...place(neck - more, 0.16 * broad ** 0.5 + more), ...place(end + more * 1.6, 0))
          index.push(a, a + 1, a + 2)
        }
        while (colors.length < positions.length) colors.push(r, g, b)
      }
      const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3)).setAttribute('color', new Float32BufferAttribute(colors, 3)).setIndex(index)
      const mesh = new Mesh(geometry, new MeshBasicNodeMaterial({ transparent: true, opacity: faint ? 0.45 : 0.95, depthWrite: false, vertexColors: true, side: DoubleSide, ...LIFTED }))
      mesh.renderOrder = 3
      this.#pairs.add(mesh)
    }
  }
}

/** Three stripes across a square, for the kind that has them. */
const stripes = (alpha: Node<'float'>, at: Node<'vec2'>) => mix(float(1), step(0.62, fract(at.x.add(at.y).mul(2))).mul(1.1).add(0.15), step(abs(alpha.sub(STRIPES / 255)), 0.02))
function squareMaterial(map: DataTexture, [width, height]: [number, number]): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, ...LIFTED })
  const cell = fract(positionWorld.xz)
  const at = positionWorld.xz.div(vec2(width, height))
  const here = texture(map, at)
  /** 1 where the neighbour looks different. */
  const differs = (dx: number, dy: number) => step(0.02, length(texture(map, at.add(vec2(dx / width, dy / height))).sub(here)))
  const edge = (distance: Node<'float'>, other: Node<'float'>) => float(1).sub(smoothstep(0.03, 0.075, distance)).mul(other)
  const border = max(
    max(edge(cell.x, differs(-1, 0)), edge(float(1).sub(cell.x), differs(1, 0))),
    max(edge(cell.y, differs(0, -1)), edge(float(1).sub(cell.y), differs(0, 1))),
  )
  const middle = min(min(cell.x, float(1).sub(cell.x)), min(cell.y, float(1).sub(cell.y)))
  const fill = mix(float(0.42), float(0.2), smoothstep(0.02, 0.4, middle))
  material.colorNode = vec4(here.rgb, here.a.mul(max(fill.mul(stripes(here.a, cell)), border)))
  return material
}
