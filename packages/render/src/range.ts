// How far something goes: a breath of light on every square, and one clear line around them all, over hills, stairs and floors.
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial } from 'three/webgpu'
import { attribute, float, max, mix, smoothstep, uv, vec4 } from 'three/tsl'
import type { Node } from 'three/webgpu'

/** Which sides of each square lie at the rim: left, right, near and far. What lies above or below counts as beside it, so that stairs and slopes tear no gap into the line. */
export function rimOf(squares: readonly string[]): Map<string, [number, number, number, number]> {
  const parts = squares.map((key) => key.split(',').map(Number) as [number, number])
  const within = new Set(parts.map(([x, y]) => `${x},${y}`))
  const out = (x: number, y: number) => (within.has(`${x},${y}`) ? 0 : 1)
  return new Map(parts.map(([x, y], i) => [squares[i]!, [out(x - 1, y), out(x + 1, y), out(x, y - 1), out(x, y + 1)]]))
}

const COLOR = [0.81, 0.9, 1] as const
export class RangeSheet {
  #key = ''
  #asked: Iterable<string> | null = null
  #parts = 0
  mesh: Mesh | null = null
  /** `heightOf`: where the ground lies under a point of this square, in units of the scene. `parts`: into so many pieces a side of a square is cut, 1 on flat ground. */
  set(wanted: Iterable<string>, parts: number, heightOf: (key: string, x: number, y: number) => number): Mesh | null {
    // Asked for every picture, mostly with the same list.
    if (wanted === this.#asked && parts === this.#parts) return this.mesh
    const squares = [...wanted]
    ;[this.#asked, this.#parts] = [wanted, parts]
    const key = `${parts} ${squares.join(' ')}`
    if (key === this.#key) return this.mesh
    this.drop()
    ;[this.#key, this.#asked] = [key, wanted]
    if (squares.length === 0) return null
    const [positions, rims, uvs, index]: [number[], number[], number[], number[]] = [[], [], [], []]
    for (const [square, rim] of rimOf(squares)) {
      const [x, y] = square.split(',').map(Number) as [number, number]
      const first = positions.length / 3
      for (let j = 0; j <= parts; j++) for (let i = 0; i <= parts; i++) {
        const [u, v] = [i / parts, j / parts]
        // Just inside the square, so that the edge of a jetty stays an edge.
        const inside = (n: number) => Math.min(0.96, Math.max(0.04, n))
        positions.push(x + u, heightOf(square, x + inside(u), y + inside(v)) + 0.035, y + v)
        rims.push(...rim)
        uvs.push(u, v)
        const a = first + j * (parts + 1) + i
        if (i < parts && j < parts) index.push(a, a + parts + 1, a + 1, a + 1, a + parts + 1, a + parts + 2)
      }
    }
    const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3)).setAttribute('rim', new Float32BufferAttribute(rims, 4)).setAttribute('uv', new Float32BufferAttribute(uvs, 2)).setIndex(index)
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 })
    const rim = attribute('rim', 'vec4') as unknown as Node<'vec4'>
    const line = (far: Node<'float'>, there: Node<'float'>) => float(1).sub(smoothstep(0.04, 0.09, far)).mul(there)
    const edge = max(max(line(uv().x, rim.x), line(float(1).sub(uv().x), rim.y)), max(line(uv().y, rim.z), line(float(1).sub(uv().y), rim.w)))
    material.colorNode = vec4(...COLOR, mix(float(0.06), float(0.75), edge))
    this.mesh = new Mesh(geometry, material)
    this.mesh.renderOrder = 1
    return this.mesh
  }
  drop(): void {
    ;[this.#key, this.#asked] = ['', null]
    if (!this.mesh) return
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as MeshBasicNodeMaterial).dispose()
    this.mesh = null
  }
}
