// Shapes of the tavern, collected into few large meshes. Every corner knows its material, its color and its light.
import { BufferAttribute, BufferGeometry, Color, Euler, Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import { litAt } from './light.ts'

type Triple = readonly [number, number, number]
/** Layers of the textures in `textures.ts`. */
export const LAYER = { wood: 0, stone: 1, plaster: 2, cloth: 3, plain: 4 } as const
export type Layer = keyof typeof LAYER
/** Walls that get cut when the camera looks over them. */
export const SIDES = { none: 0, north: 1, east: 2, south: 3, west: 4 } as const
export type Side = keyof typeof SIDES
export interface Paint { color: Color | string; layer?: Layer; /** 0 is dull, 1 is a mirror. */ shine?: number; side?: Side; /** Squares per tile of the texture. */ grain?: number }

export const place = (at: Triple, turn: Triple = [0, 0, 0], size: Triple = [1, 1, 1]): Matrix4 => new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(...size))
/** Corners no further apart than this, so that light can change along a plank. */
const STEP = 0.55

export class Builder {
  #position: number[] = []
  #normal: number[] = []
  #uv: number[] = []
  #color: number[] = []
  #kind: number[] = []
  #index: number[] = []
  #base = new Matrix4()
  #count = 0
  /** Everything added inside `draw` is moved by `at`. */
  within(at: Matrix4, draw: () => void): this {
    const before = this.#base
    this.#base = before.clone().multiply(at)
    draw()
    this.#base = before
    return this
  }
  get corners(): number { return this.#position.length / 3 }
  /** A flat piece: a corner and two edges. Its front is where `u` × `v` points. */
  quad(o: Vector3, u: Vector3, v: Vector3, paint: Paint, uv: { at: [number, number]; turned?: boolean } = { at: [0, 0] }): this {
    const [a, b] = [Math.max(1, Math.ceil(u.length() / STEP)), Math.max(1, Math.ceil(v.length() / STEP))]
    const normal = u.clone().cross(v).normalize()
    const [first, p, grain] = [this.corners, new Vector3(), paint.grain ?? 1.6]
    const { r, g, b: blue } = paint.color instanceof Color ? paint.color : new Color(paint.color)
    const [lu, lv] = [u.length() / grain, v.length() / grain]
    normal.transformDirection(this.#base)
    for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) {
      p.copy(o).addScaledVector(u, i / a).addScaledVector(v, j / b).applyMatrix4(this.#base)
      this.#position.push(p.x, p.y, p.z)
      this.#normal.push(normal.x, normal.y, normal.z)
      const [s, t] = [(i / a) * lu, (j / b) * lv]
      this.#uv.push(uv.at[0] + (uv.turned ? t : s), uv.at[1] + (uv.turned ? s : t))
      this.#color.push(r, g, blue)
      this.#kind.push(LAYER[paint.layer ?? 'plain'], paint.shine ?? 0, SIDES[paint.side ?? 'none'])
      if (i < a && j < b) {
        const k = first + j * (a + 1) + i
        this.#index.push(k, k + 1, k + a + 1, k + 1, k + a + 2, k + a + 1)
      }
    }
    return this
  }
  /** A box around `at`. The grain runs along its longest side. `faces` leaves out what nobody sees. */
  box(at: Triple, size: Triple, paint: Paint, options: { turn?: Triple; faces?: string } = {}): this {
    const shift = this.#count++
    const [x, y, z] = [size[0] / 2, size[1] / 2, size[2] / 2]
    const long = size[0] >= size[1] && size[0] >= size[2] ? 0 : size[1] >= size[2] ? 1 : 2
    const uv: [number, number] = [(shift * 0.377) % 1, (shift * 0.619) % 1]
    const face = (name: string, o: Triple, u: Triple, v: Triple, axes: [number, number]) => {
      if (!(options.faces ?? 'xXyYzZ').includes(name)) return
      this.quad(new Vector3(...o), new Vector3(...u), new Vector3(...v), paint, { at: uv, turned: axes[1] === long || (axes[0] !== long && size[axes[1]]! > size[axes[0]]!) })
    }
    return this.within(place(at, options.turn), () => {
      face('Y', [-x, y, z], [2 * x, 0, 0], [0, 0, -2 * z], [0, 2])
      face('y', [-x, -y, -z], [2 * x, 0, 0], [0, 0, 2 * z], [0, 2])
      face('Z', [-x, -y, z], [2 * x, 0, 0], [0, 2 * y, 0], [0, 1])
      face('z', [x, -y, -z], [-2 * x, 0, 0], [0, 2 * y, 0], [0, 1])
      face('X', [x, -y, z], [0, 0, -2 * z], [0, 2 * y, 0], [2, 1])
      face('x', [-x, -y, -z], [0, 0, 2 * z], [0, 2 * y, 0], [2, 1])
    })
  }
  /** Something round: a line of [radius, height] turned around the upright axis. Sharp bends stay sharp. */
  lathe(line: readonly (readonly [number, number])[], paint: Paint, at: Matrix4 = new Matrix4(), segments = 16): this {
    const shift = (this.#count++ * 0.377) % 1
    const { r, g, b } = paint.color instanceof Color ? paint.color : new Color(paint.color)
    const [grain, p, n] = [paint.grain ?? 1.6, new Vector3(), new Vector3()]
    return this.within(at, () => {
      const turned = this.#base.clone().invert().transpose()
      for (let j = 0; j < line.length - 1; j++) {
        const [[r0, y0], [r1, y1]] = [line[j]!, line[j + 1]!]
        const long = Math.hypot(r1 - r0, y1 - y0)
        if (long < 1e-6) continue
        const [nr, ny] = [(y1 - y0) / long, -(r1 - r0) / long]
        const first = this.corners
        for (const [radius, y] of [[r0, y0], [r1, y1]] as const) for (let i = 0; i <= segments; i++) {
          const angle = (i / segments) * Math.PI * 2
          const [c, s] = [Math.cos(angle), Math.sin(angle)]
          p.set(c * radius, y, s * radius).applyMatrix4(this.#base)
          n.set(c * nr, ny, s * nr).transformDirection(turned)
          this.#position.push(p.x, p.y, p.z)
          this.#normal.push(n.x, n.y, n.z)
          // Flat ends are cut from a board, sides run up like staves.
          if (Math.abs(ny) > 0.9) this.#uv.push((c * radius) / grain + shift, (s * radius) / grain + 0.5)
          else this.#uv.push(y / grain + shift, (i / segments) * Math.max(1, Math.round((r0 * 6.28) / grain)))
          this.#color.push(r, g, b)
          this.#kind.push(LAYER[paint.layer ?? 'plain'], paint.shine ?? 0, SIDES[paint.side ?? 'none'])
        }
        for (let i = 0; i < segments; i++) {
          const k = first + i
          this.#index.push(k, k + segments + 1, k + 1, k + 1, k + segments + 1, k + segments + 2)
        }
      }
    })
  }
  /** A stone with worn edges. It lies on the plane z = 0 of `at` and comes out toward +z. */
  stone(size: Triple, paint: Paint, at: Matrix4): this {
    const [x, y, z] = [size[0] / 2, size[1] / 2, size[2]]
    const e = Math.min(0.05, x * 0.4, y * 0.4)
    const uv: { at: [number, number] } = { at: [(this.#count * 0.377) % 1, (this.#count++ * 0.619) % 1] }
    const v = (a: number, b: number, c: number) => new Vector3(a, b, c)
    const [low, high] = [[v(-x, -y, 0), v(x, -y, 0), v(x, y, 0), v(-x, y, 0)], [v(-x + e, -y + e, z), v(x - e, -y + e, z), v(x - e, y - e, z), v(-x + e, y - e, z)]]
    return this.within(at, () => {
      this.quad(high[0]!, high[1]!.clone().sub(high[0]!), high[3]!.clone().sub(high[0]!), paint, uv)
      for (let i = 0; i < 4; i++) {
        const [a, b, c, d] = [low[i]!, low[(i + 1) % 4]!, high[i]!, high[(i + 1) % 4]!]
        this.#ribbon(a, b, c, d, paint, uv.at)
      }
    })
  }
  #ribbon(a: Vector3, b: Vector3, c: Vector3, d: Vector3, paint: Paint, uv: [number, number]): void {
    const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize().transformDirection(this.#base)
    const { r, g, b: blue } = paint.color instanceof Color ? paint.color : new Color(paint.color)
    const [first, long] = [this.corners, a.distanceTo(b) / 1.6]
    for (const [corner, s, t] of [[a, 0, 0], [b, long, 0], [c, 0, 0.05], [d, long, 0.05]] as const) {
      const p = corner.clone().applyMatrix4(this.#base)
      this.#position.push(p.x, p.y, p.z)
      this.#normal.push(normal.x, normal.y, normal.z)
      this.#uv.push(uv[0] + s, uv[1] + t)
      this.#color.push(r, g, blue)
      this.#kind.push(LAYER[paint.layer ?? 'plain'], paint.shine ?? 0, SIDES[paint.side ?? 'none'])
    }
    this.#index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2)
  }
  /** The finished mesh, with the steady light on every corner. The floor has a map of its own and needs none. */
  build(lit = true): BufferGeometry {
    const floats = (list: number[], size: number) => new BufferAttribute(new Float32Array(list), size)
    const geometry = new BufferGeometry().setAttribute('position', floats(this.#position, 3)).setAttribute('normal', floats(this.#normal, 3)).setAttribute('uv', floats(this.#uv, 2))
      .setAttribute('color', floats(this.#color, 3)).setAttribute('kind', floats(this.#kind, 3)).setIndex(this.#index)
    if (!lit) return geometry
    const [p, n, light] = [this.#position, this.#normal, new Float32Array(this.corners * 4)]
    for (let i = 0; i < this.corners; i++) {
      const [a, b, c] = [n[i * 3]!, n[i * 3 + 1]!, n[i * 3 + 2]!]
      // A little in front of the surface, so that it does not lie in its own shadow.
      light.set(litAt(p[i * 3]! + a * 0.04, p[i * 3 + 1]! + b * 0.04, p[i * 3 + 2]! + c * 0.04, [a, b, c]), i * 4)
    }
    return geometry.setAttribute('light', new BufferAttribute(light, 4))
  }
}
