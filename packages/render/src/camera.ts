// A camera that looks at the table from above: turn it, tilt it, move it, come closer.
import { MathUtils, PerspectiveCamera, Vector2, Vector3 } from 'three/webgpu'

export interface Cover { left: number; right: number; top: number; bottom: number }

/** How close and how far. `pitch` is one fixed angle, or the lowest and the highest, or one that goes along with the zoom: `near` up close, `far` from afar. */
export interface Limits { near: number; far: number; pitch?: number | [number, number] | { near: number; far: number } }
/** Where the camera is. Places in squares: `at` is what it looks at, `eye` is itself, with its height last. Angles in degrees. */
export interface CameraReport { at: [number, number]; eye: [number, number, number]; rotation: number; tilt: number; zoom: number }

export class TableCamera {
  readonly camera = new PerspectiveCamera(28, 1, 1, 200)
  readonly target = new Vector3()
  yaw = Math.PI / 4
  pitch = MathUtils.degToRad(48)
  distance = 26
  #now = { target: new Vector3(), yaw: Math.PI / 4, pitch: MathUtils.degToRad(48), distance: 26 }
  #bounds: [number, number] = [20, 20]
  /** How far the middle of the free part of the picture is from its real middle, in pixels. */
  readonly shift = new Vector2()
  readonly size = new Vector2(1, 1)
  #limits: Limits = { near: 7, far: 80 }
  /** Somebody moved the camera, so it follows nobody for now. */
  loose = false
  #free = new Vector2(1, 1)
  #shifted = new Vector2()

  /** The picture, and how much of it is covered by panels on each side. */
  setPicture(width: number, height: number, cover: Cover): void {
    this.size.set(width, height)
    this.#free.set(Math.max(100, width - cover.left - cover.right), Math.max(100, height - cover.top - cover.bottom))
    this.shift.set((cover.left - cover.right) / 2, (cover.top - cover.bottom) / 2)
  }

  setBounds(size: [number, number]): void {
    this.#bounds = size
    this.clamp()
  }
  setLimits(limits: Limits): void {
    this.#limits = limits
    this.rotate(0, 0)
    this.zoom(1)
  }
  rotate(dx: number, dy: number): void {
    this.yaw -= dx
    this.#tilt(dy)
  }
  #tilt(by = 0): void {
    const { near, far, pitch = [0.35, 1.45] } = this.#limits
    if (typeof pitch === 'number') this.pitch = pitch
    else if (Array.isArray(pitch)) this.pitch = MathUtils.clamp(this.pitch + by, ...pitch)
    else this.pitch = MathUtils.mapLinear(this.distance, near, far, pitch.near, pitch.far)
  }
  /** Closer or farther. Whoever comes closer also comes closer to `about`, and is there when no closer is possible. */
  zoom(factor: number, about?: { x: number; y: number }): void {
    const { near, far } = this.#limits
    const before = this.distance
    this.distance = MathUtils.clamp(before * factor, near, far)
    this.#tilt()
    if (!about || factor >= 1) return
    const share = before > near ? (before - this.distance) / (before - near) : 1
    this.look(MathUtils.lerp(this.target.x, about.x, share), MathUtils.lerp(this.target.z, about.y, share))
    if (share === 1) this.loose = false
  }
  /** Moves along the ground as seen on the screen, in squares. */
  pan(right: number, forward: number): void {
    this.loose = true
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)]
    this.target.x += right * cos - forward * sin
    this.target.z += -right * sin - forward * cos
    this.clamp()
  }
  look(x: number, z: number): void {
    this.target.set(x, this.target.y, z)
    this.clamp()
  }
  /** Looks at whoever acts, unless somebody has moved the camera. */
  follow(x: number, z: number): void {
    if (!this.loose) this.look(x, z)
  }
  report(): CameraReport {
    const { target, yaw, pitch, distance } = this
    const flat = Math.cos(pitch) * distance
    return {
      at: [target.x, target.z], eye: [target.x + Math.sin(yaw) * flat, target.z + Math.cos(yaw) * flat, target.y + Math.sin(pitch) * distance],
      rotation: MathUtils.euclideanModulo(MathUtils.radToDeg(yaw), 360), tilt: MathUtils.radToDeg(pitch), zoom: distance,
    }
  }
  /** Everything in view, in the part of the picture that no panel covers. */
  frame(size: [number, number]): void {
    this.look(size[0] / 2, size[1] / 2)
    const tall = Math.tan(MathUtils.degToRad(this.camera.fov / 2))
    this.distance = MathUtils.clamp((Math.hypot(...size) * 0.42) / (tall * Math.min(1.25, this.#free.x / this.#free.y)) * (this.size.y / this.#free.y), this.#limits.near, this.#limits.far)
    this.#tilt()
  }
  jump(): void {
    this.#now = { target: this.target.clone(), yaw: this.yaw, pitch: this.pitch, distance: this.distance }
    this.#shifted.copy(this.shift)
    this.#apply()
  }
  update(dt: number): void {
    const f = 1 - Math.exp(-dt * 9)
    const now = this.#now
    now.target.lerp(this.target, f)
    now.yaw += (this.yaw - now.yaw) * f
    now.pitch += (this.pitch - now.pitch) * f
    now.distance += (this.distance - now.distance) * f
    this.#shifted.lerp(this.shift, f)
    this.#apply()
  }
  #apply(): void {
    const { target, yaw, pitch, distance } = this.#now
    const flat = Math.cos(pitch) * distance
    this.camera.position.set(target.x + Math.sin(yaw) * flat, target.y + Math.sin(pitch) * distance, target.z + Math.cos(yaw) * flat)
    this.camera.near = Math.max(0.5, distance - 45)
    this.camera.far = distance + 90
    // From afar at the ground, close up at the chest.
    this.camera.lookAt(target.x, target.y + 0.4 + 0.45 * MathUtils.clamp((13 - distance) / 6, 0, 1), target.z)
    this.camera.aspect = this.size.x / this.size.y
    this.camera.setViewOffset(this.size.x, this.size.y, -this.#shifted.x, -this.#shifted.y, this.size.x, this.size.y)
    this.camera.updateMatrixWorld()
  }
  private clamp(): void {
    this.target.x = MathUtils.clamp(this.target.x, 0, this.#bounds[0])
    this.target.z = MathUtils.clamp(this.target.z, 0, this.#bounds[1])
  }
}
