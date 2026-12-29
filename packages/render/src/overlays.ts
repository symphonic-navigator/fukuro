// Colored squares on the ground: one texture pixel per square, and a shader that draws fills with soft borders.
import { BufferGeometry, DataTexture, Float32BufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicNodeMaterial, NearestFilter, PlaneGeometry, CircleGeometry, RGBAFormat, UnsignedByteType, Color, Group, type Node } from 'three/webgpu'
import { abs, attribute, float, fract, fwidth, max, min, mix, positionWorld, smoothstep, step, texture, uniform, uv, vec2, vec4, length } from 'three/tsl'
import { FOOT } from './actors.ts'
import type { Overlays, SquareKind } from './view.ts'

export const SQUARE_COLORS: Record<SquareKind, string> = {
  place: '#8fd6c0', reach: '#4aa8ff', far: '#ffc04a', through: '#ff7f50', zone: '#b9a3ff', area: '#ff7a2f', danger: '#ff3b3b', target: '#ff5a4a', blocked: '#d02040', hover: '#ffffff', found: '#5ce0b8', watched: '#ff6a4a', glimpsed: '#e8c45a',
}
const ORDER: SquareKind[] = ['place', 'glimpsed', 'watched', 'reach', 'far', 'zone', 'through', 'found', 'area', 'danger', 'target', 'blocked', 'hover']
const FAINT: SquareKind[] = ['place', 'watched', 'glimpsed', 'reach', 'far', 'zone', 'blocked']
/** Drawn in stripes, so that nobody has to tell them by their color. The alpha says so to the shader. */
const STRIPED: SquareKind = 'through'
const STRIPES = 200
const STEPS = 200
/** Uneven ground: where the sheets lie, and which squares show the grid. */
export interface Ground { height(x: number, y: number): number; open(x: number, y: number): boolean }
/** The sheets win against ground that is a hand higher than they think. */
const LIFTED = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }

export class SquareOverlay {
  readonly object = new Group()
  #size: [number, number] = [1, 1]
  #ground: Ground | null = null
  #layers: { mesh: Mesh; texture: DataTexture; kinds: SquareKind[] }[] = []
  #dots: InstancedMesh
  /** The grid comes and goes softly. */
  #grid = uniform(0)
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
    this.#raised = null
    this.#raisedKey = ''
    this.object.add(this.#dots, this.#lines = this.#gridMesh())
    // Two layers, so that an area of effect shows above the squares in reach.
    this.#layers = [['place', 'glimpsed', 'watched', 'reach', 'far', 'zone', 'through', 'found'] as SquareKind[], ['area', 'danger', 'target', 'blocked', 'hover'] as SquareKind[]].map((kinds, i) => {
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
    const kinds = new Map<string, SquareKind>()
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
      grid: make(all, () => [0.75, 0.82, 0.95, 0.14], (tint) => vec4(tint.rgb, tint.a.mul(this.#grid).mul(float(1).sub(smoothstep(0.01, 0.03, near)))), 0.03),
    }
  }
  #gridMesh(): Mesh {
    // At least as wide as a pixel, or the lines fall apart into dashes when few pixels are drawn. Wider means fainter.
    const wide = max(fwidth(positionWorld.xz), 0.02)
    const near = abs(fract(positionWorld.xz).sub(0.5)).oneMinus().sub(0.5).div(wide).oneMinus().clamp(0, 1).mul(float(0.02).div(wide))
    const line = max(near.x, near.y)
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
    material.colorNode = vec4(0.75, 0.82, 0.95, line.mul(0.14).mul(this.#grid))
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
  set({ squares = {}, path = [], risky = [], grid = true, raised = {} }: Overlays): void {
    this.#setRaised(squares, raised)
    this.#gridGoal = grid ? 1 : 0
    const [width, height] = this.#size
    for (const { mesh, texture: map, kinds } of this.#layers) {
      const data = map.image.data as Uint8Array
      data.fill(0)
      mesh.visible = false
      for (const kind of ORDER) {
        if (!kinds.includes(kind)) continue
        const color = new Color(SQUARE_COLORS[kind])
        const alpha = kind === STRIPED ? STRIPES : FAINT.includes(kind) ? 150 : 255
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
