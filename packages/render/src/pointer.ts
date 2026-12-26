// The pointer of whoever plays without a mouse: a ring on the ground.
import { FOOT } from './actors.ts'
import type { Point2 } from './view.ts'
import { DoubleSide, Group, Mesh, MeshBasicNodeMaterial, RingGeometry } from 'three/webgpu'

export class GroundPointer {
  readonly object = new Group()
  #goal: Point2 | null = null

  constructor() {
    const ring = (inner: number, outer: number, color: string, opacity: number, order: number) => {
      // Above everything, so that no rock and no figure hides it.
      const material = new MeshBasicNodeMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: false, fog: false, side: DoubleSide })
      const mesh = new Mesh(new RingGeometry(inner, outer, 40).rotateX(-Math.PI / 2), material)
      mesh.renderOrder = order
      this.object.add(mesh)
    }
    ring(0.25, 0.41, '#1a0f0e', 0.55, 8)
    ring(0.28, 0.38, '#f3e9d8', 1, 9)
    ring(0, 0.06, '#f3e9d8', 1, 9)
    this.object.visible = false
  }
  set(at: Point2 | null): void {
    if (at && !this.#goal) this.object.position.set(at.x, 0, at.y)
    this.#goal = at && { ...at }
    this.object.visible = at !== null
  }
  update(dt: number, height: (x: number, y: number) => number): void {
    if (!this.#goal) return
    const { position } = this.object
    const f = 1 - Math.exp(-dt * 30)
    position.x += (this.#goal.x - position.x) * f
    position.z += (this.#goal.y - position.z) * f
    position.y = Math.max(0, (this.#goal.height ?? 0) * FOOT, height(position.x, position.z)) + 0.05
  }
}
