// A camera that looks at the table from above: turn it, tilt it, move it, come closer.
import { MathUtils, PerspectiveCamera, Vector3 } from 'three/webgpu'

export class TableCamera {
  readonly camera = new PerspectiveCamera(28, 1, 1, 200)
  readonly target = new Vector3()
  yaw = Math.PI / 4
  pitch = MathUtils.degToRad(48)
  distance = 26
  #now = { target: new Vector3(), yaw: Math.PI / 4, pitch: MathUtils.degToRad(48), distance: 26 }
  #bounds: [number, number] = [20, 20]

  setBounds(size: [number, number]): void {
    this.#bounds = size
    this.clamp()
  }
  rotate(dx: number, dy: number): void {
    this.yaw -= dx
    this.pitch = MathUtils.clamp(this.pitch + dy, 0.35, 1.45)
  }
  zoom(factor: number): void {
    this.distance = MathUtils.clamp(this.distance * factor, 7, 80)
  }
  /** Moves along the ground as seen on the screen, in squares. */
  pan(right: number, forward: number): void {
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)]
    this.target.x += right * cos - forward * sin
    this.target.z += -right * sin - forward * cos
    this.clamp()
  }
  look(x: number, z: number): void {
    this.target.set(x, 0, z)
    this.clamp()
  }
  /** Everything in view. */
  frame(size: [number, number], aspect: number): void {
    this.look(size[0] / 2, size[1] / 2)
    const tall = Math.tan(MathUtils.degToRad(this.camera.fov / 2))
    this.distance = MathUtils.clamp((Math.hypot(...size) * 0.42) / (tall * Math.min(1.25, aspect)), 7, 80)
  }
  jump(): void {
    this.#now = { target: this.target.clone(), yaw: this.yaw, pitch: this.pitch, distance: this.distance }
    this.#apply()
  }
  update(dt: number): void {
    const f = 1 - Math.exp(-dt * 9)
    const now = this.#now
    now.target.lerp(this.target, f)
    now.yaw += (this.yaw - now.yaw) * f
    now.pitch += (this.pitch - now.pitch) * f
    now.distance += (this.distance - now.distance) * f
    this.#apply()
  }
  #apply(): void {
    const { target, yaw, pitch, distance } = this.#now
    const flat = Math.cos(pitch) * distance
    this.camera.position.set(target.x + Math.sin(yaw) * flat, target.y + Math.sin(pitch) * distance, target.z + Math.cos(yaw) * flat)
    this.camera.near = Math.max(0.5, distance - 45)
    this.camera.far = distance + 90
    this.camera.lookAt(target.x, target.y + 0.4, target.z)
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()
  }
  private clamp(): void {
    this.target.x = MathUtils.clamp(this.target.x, 0, this.#bounds[0])
    this.target.z = MathUtils.clamp(this.target.z, 0, this.#bounds[1])
  }
}
