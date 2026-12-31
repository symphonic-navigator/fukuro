// The ring around the feet that says what a skill does to somebody. Its shape says how sure it is, so nobody needs the color for it.
import { CircleGeometry, Color, Mesh, MeshBasicNodeMaterial } from 'three/webgpu'
import { abs, atan, cameraWorldMatrix, float, fract, max, min, mix, positionGeometry, select, smoothstep, uniform, vec3, vec4 } from 'three/tsl'
import type { Node } from 'three/webgpu'
import type { Fate, Mark } from './view.ts'

const SHAPES: Record<Fate, number> = { sure: 0, maybe: 1, cold: 2 }
const COLD = '#c2c7d0'
/** How many pieces a broken ring has. */
const PIECES = 8
export class FateRing {
  #shape = uniform(0)
  #color = uniform(new Color())
  readonly mesh: Mesh
  constructor() {
    const { x, z } = positionGeometry
    const far = positionGeometry.xz.length()
    // 1 within `half` of a line, with a soft edge.
    const line = (off: Node<'float'>, half: number) => float(1).sub(smoothstep(half, half + 0.015, abs(off)))
    const share = fract(atan(z, x).div(2 * Math.PI).mul(PIECES).add(0.5))
    const piece = (gap: number) => float(1).sub(smoothstep(0.5 - gap, 0.5 - gap + 0.03, abs(share.sub(0.5))))
    // One stroke from edge to edge, always slanted as one sees it. A cross would look like a crosshair, and say the opposite.
    const right = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xz.normalize()
    const [across, along] = [x.mul(right.x).add(z.mul(right.y)), z.mul(right.x).sub(x.mul(right.y))]
    const stroke = (half: number) => line(across.add(along).mul(Math.SQRT1_2), half).mul(float(1).sub(smoothstep(0.7, 0.72, far)))
    const drawn = (more: number) => {
      const ring = line(far.sub(0.66), 0.065 + more)
      const broken = ring.mul(piece(0.17 - more * 0.6))
      return select(this.#shape.lessThan(0.5), ring, select(this.#shape.lessThan(1.5), broken, max(line(far.sub(0.66), 0.028 + more), stroke(0.028 + more))))
    }
    const [light, dark] = [drawn(0), drawn(0.035)]
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -60 })
    material.colorNode = mix(vec3(0.02, 0.02, 0.03), this.#color, light)
    material.opacityNode = min(max(light, dark.mul(0.8)), 1)
    this.mesh = new Mesh(new CircleGeometry(0.9, 48).rotateX(-Math.PI / 2).translate(0, 0.075, 0), material)
    this.mesh.renderOrder = 4
  }
  show({ fate, bad = false }: Mark, colors: { good: string; bad: string }): void {
    this.mesh.visible = fate !== undefined
    if (!fate) return
    this.#shape.value = SHAPES[fate]
    ;(this.#color.value as Color).set(fate === 'cold' ? COLD : bad ? colors.bad : colors.good)
  }
}
