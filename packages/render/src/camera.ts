// A camera that looks at the table from above: turn it, tilt it, move it, come closer.
import { MathUtils, PerspectiveCamera, Vector2, Vector3 } from 'three/webgpu'

export interface Cover { left: number; right: number; top: number; bottom: number }

/** How close and how far. `pitch` is one fixed angle, or the lowest and the highest, or one that goes along with the zoom: `near` up close, `far` from afar. */
export interface Limits { near: number; far: number; pitch?: number | [number, number] | { near: number; far: number } }
/** Where the camera is. Places in squares: `at` is what it looks at, `eye` is itself, with its height last. Angles in degrees. */
export interface CameraReport { at: [number, number]; eye: [number, number, number]; rotation: number; tilt: number; zoom: number }

/** Where to look, in the numbers of a report. What is left out stays as it is. */
export type Shot = Partial<Pick<CameraReport, 'at' | 'rotation' | 'tilt' | 'zoom'>>
interface Kept { x: number; z: number; yaw: number; pitch: number; distance: number; raise: number; loose: boolean; limits: Limits; hold: boolean }

export class TableCamera {
  readonly camera = new PerspectiveCamera(28, 1, 1, 200)
  readonly target = new Vector3()
  yaw = Math.PI / 4
  pitch = MathUtils.degToRad(48)
  distance = 26
  /** Looks this much higher than usual, in squares. Up close: at a face, or at the whole figure. */
  raise = 0
  #now = { target: new Vector3(), yaw: Math.PI / 4, pitch: MathUtils.degToRad(48), distance: 26, raise: 0 }
  #bounds: [number, number] = [20, 20]
  /** How far the middle of the free part of the picture is from its real middle, in pixels. */
  readonly shift = new Vector2()
  readonly size = new Vector2(1, 1)
  #limits: Limits = { near: 7, far: 80 }
  /** Somebody moved the camera, so it follows nobody for now. */
  loose = false
  /** What pop() goes back to, the latest last. */
  #kept: Kept[] = []
  /** The picture trembles by this much, in pixels. */
  readonly jolt = new Vector2()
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
  /**
   * Puts by where the camera is and what its limits are. The function that comes back restores it, and whatever was put by later is forgotten.
   * `hold`: until then the camera belongs to one who moves it with put(). Everything else that would move it does nothing.
   */
  push(hold = false): () => void {
    const kept: Kept = { x: this.target.x, z: this.target.z, yaw: this.yaw, pitch: this.pitch, distance: this.distance, raise: this.raise, loose: this.loose, limits: this.#limits, hold }
    this.#kept.push(kept)
    return () => this.#restore(kept)
  }
  /** Back to what was put by last. Without anything there it does nothing. */
  pop(): void { this.#restore(this.#kept.at(-1)) }
  #restore(kept: Kept | undefined): void {
    const index = kept ? this.#kept.indexOf(kept) : -1
    if (!kept || index < 0) return
    this.#kept.length = index
    const { x, z, yaw, pitch, distance, raise, loose, limits } = kept
    this.target.set(x, this.target.y, z)
    // The shorter way round.
    this.#now.yaw = yaw + MathUtils.euclideanModulo(this.#now.yaw - yaw + Math.PI, Math.PI * 2) - Math.PI
    Object.assign(this, { yaw, pitch, distance, raise, loose })
    this.#limits = limits
    this.#keepWithin()
  }
  /** Somebody holds the camera, and nobody else moves it. */
  get held(): boolean { return this.#kept.some((kept) => kept.hold) }
  /** At once, and without limits of zoom and tilt. For whoever holds the camera. */
  put({ at, rotation, tilt, zoom }: Shot): void {
    if (at) this.target.set(at[0], this.target.y, at[1])
    if (rotation !== undefined) this.yaw = MathUtils.degToRad(rotation)
    if (tilt !== undefined) this.pitch = MathUtils.degToRad(MathUtils.clamp(tilt, 1, 89))
    if (zoom !== undefined) this.distance = Math.max(1, zoom)
    this.clamp()
    const { target, yaw, pitch, distance } = this
    this.#now.target.set(target.x, this.#now.target.y, target.z)
    Object.assign(this.#now, { yaw, pitch, distance })
  }
  /** What is in the picture at this moment, also while the camera is still on its way. */
  shown(): Required<Shot> {
    const { target, yaw, pitch, distance } = this.#now
    return { at: [target.x, target.z], rotation: MathUtils.radToDeg(yaw), tilt: MathUtils.radToDeg(pitch), zoom: distance }
  }
  /** While somebody holds the camera, new limits wait until it is free again. */
  setLimits(limits: Limits): void {
    const holder = this.#kept.findIndex((kept) => kept.hold)
    if (holder >= 0) for (const kept of this.#kept.slice(holder)) kept.limits = limits
    else this.#limits = limits
    this.#keepWithin()
  }
  #keepWithin(): void {
    this.rotate(0, 0)
    this.zoom(1)
  }
  rotate(dx: number, dy: number): void {
    if (this.held) return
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
    if (this.held) return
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
    if (this.held) return
    this.loose = true
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)]
    this.target.x += right * cos - forward * sin
    this.target.z += -right * sin - forward * cos
    this.clamp()
  }
  look(x: number, z: number): void {
    if (this.held) return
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
    if (this.held) return
    this.look(size[0] / 2, size[1] / 2)
    const tall = Math.tan(MathUtils.degToRad(this.camera.fov / 2))
    this.distance = MathUtils.clamp((Math.hypot(...size) * 0.42) / (tall * Math.min(1.25, this.#free.x / this.#free.y)) * (this.size.y / this.#free.y), this.#limits.near, this.#limits.far)
    this.#tilt()
  }
  jump(): void {
    this.#now = { target: this.target.clone(), yaw: this.yaw, pitch: this.pitch, distance: this.distance, raise: this.raise }
    this.#shifted.copy(this.shift)
    this.#apply()
  }
  /** Still on its way to where it was sent: what lies under a pointer that does not move changes by itself. */
  get moving(): boolean {
    const now = this.#now
    return now.target.distanceToSquared(this.target) > 0.0025 || Math.abs(now.yaw - this.yaw) > 0.01 || Math.abs(now.pitch - this.pitch) > 0.01 || Math.abs(now.distance - this.distance) > 0.05
  }
  update(dt: number): void {
    const f = 1 - Math.exp(-dt * 9)
    const now = this.#now
    now.target.lerp(this.target, f)
    now.yaw += (this.yaw - now.yaw) * f
    now.pitch += (this.pitch - now.pitch) * f
    now.distance += (this.distance - now.distance) * f
    now.raise += (this.raise - now.raise) * f
    this.#shifted.lerp(this.shift, f)
    this.#apply()
  }
  #apply(): void {
    const { target, yaw, pitch, distance, raise } = this.#now
    const flat = Math.cos(pitch) * distance
    this.camera.position.set(target.x + Math.sin(yaw) * flat, target.y + raise + Math.sin(pitch) * distance, target.z + Math.cos(yaw) * flat)
    this.camera.near = Math.max(0.5, distance - 45)
    this.camera.far = distance + 90
    // From afar at the ground, close up at the chest.
    this.camera.lookAt(target.x, target.y + raise + 0.4 + 0.45 * MathUtils.clamp((13 - distance) / 6, 0, 1), target.z)
    this.camera.aspect = this.size.x / this.size.y
    this.camera.setViewOffset(this.size.x, this.size.y, this.jolt.x - this.#shifted.x, this.jolt.y - this.#shifted.y, this.size.x, this.size.y)
    this.camera.updateMatrixWorld()
  }
  private clamp(): void {
    this.target.x = MathUtils.clamp(this.target.x, 0, this.#bounds[0])
    this.target.z = MathUtils.clamp(this.target.z, 0, this.#bounds[1])
  }
}
