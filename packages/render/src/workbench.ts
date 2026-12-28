// The stage of the workshop for movements: one figure on a floor of squares, a pale one behind it that shows how it was, and points to take hold of.
import {
  BufferGeometry, CircleGeometry, Color, Fog, Group, GridHelper, Line, LineBasicNodeMaterial, LineSegments, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, PCFShadowMap, PerspectiveCamera, Plane, Raycaster, Scene, SphereGeometry, Vector2, Vector3, WebGPURenderer, DirectionalLight,
  type Object3D,
} from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Stance } from '@fukuro/movement'
import type { Vec } from '@fukuro/body'
import { lightRoom } from './booth.ts'
import type { Catalog, Figure } from './catalog.ts'
import { disposeAll } from './effects.ts'
import type { Look } from './view.ts'

/** What there is to see now. Places are in meters. */
export interface Bench {
  stance: Stance | null
  /** Seconds since the beginning, for what moves by itself. */
  seconds: number
  before: Stance | null
  /** The way of something through the movement, and points on it. Null: as it was. */
  path: { way: readonly Vec[]; keys: readonly Vec[] } | null
  /** Points to take hold of, by the name of their bone. */
  holds: readonly { bone: string; chosen: boolean }[]
  skeleton: boolean
}
export interface BenchHands {
  /** Called before each picture. */
  frame(dt: number): Bench
  grab(bone: string): void
  /** How far from where it was taken, in meters. */
  pull(by: Vec): void
  letGo(): void
}
export type Side = 'front' | 'side' | 'back' | 'usual'
const EYES: Record<Side, Vec> = { front: [0, 0.12, 1], side: [1, 0.12, 0], back: [-0.45, 0.2, -1], usual: [0.42, 0.14, 1] }
const [GOLD, CHOSEN] = ['#f0c35a', '#ffffff']

export class Workbench {
  readonly canvas: HTMLCanvasElement
  hands: BenchHands | null = null
  #renderer: WebGPURenderer
  #catalog: Catalog
  #scene = new Scene()
  #camera = new PerspectiveCamera(30, 1, 0.05, 60)
  #orbit: OrbitControls
  #sun = new DirectionalLight('#ffe6c8', 1.6)
  #figure: Figure | null = null
  #ghost: Figure | null = null
  #key = ''
  #observer = new ResizeObserver(() => this.#resize())
  #last = 0
  #dots = new Map<string, Mesh<SphereGeometry, MeshBasicNodeMaterial>>()
  #way = new Line(new BufferGeometry(), new LineBasicNodeMaterial({ color: GOLD, transparent: true, opacity: 0.8, depthTest: false }))
  #beads = new Group()
  #bones = new LineSegments(new BufferGeometry(), new LineBasicNodeMaterial({ color: '#7fe0ce', depthTest: false, transparent: true }))
  /** The camera goes along with whoever leaves the middle. */
  #trail = new Vector3()
  #pulling: { bone: string; plane: Plane; from: Vector3 } | null = null
  #sphere = new SphereGeometry(1, 16, 12)

  static async create(catalog: Catalog, options: { forceWebGL?: boolean; onLost?(why: string): void } = {}): Promise<Workbench> {
    const renderer = new WebGPURenderer({ antialias: true, forceWebGL: options.forceWebGL ?? false })
    await renderer.init()
    const usual = renderer.onDeviceLost.bind(renderer)
    renderer.onDeviceLost = (info) => { usual(info); options.onLost?.(info.message) }
    return new Workbench(catalog, renderer)
  }
  private constructor(catalog: Catalog, renderer: WebGPURenderer) {
    this.#catalog = catalog
    this.#renderer = renderer
    this.canvas = renderer.domElement
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none'
    lightRoom(renderer, this.#scene)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = PCFShadowMap
    this.#scene.background = new Color('#241a1c')
    this.#scene.fog = new Fog('#241a1c', 5, 11)
    const floor = new Mesh(new CircleGeometry(12, 48).rotateX(-Math.PI / 2), new MeshStandardNodeMaterial({ color: '#241b1e', roughness: 1 }))
    floor.receiveShadow = true
    // The squares are those of a fight. One stands in the middle of one.
    const squares = new GridHelper(16, 16, '#5d454b', '#46353a')
    squares.position.set(0.5, 0.002, 0.5)
    this.#sun.castShadow = true
    this.#sun.shadow.mapSize.set(1024, 1024)
    this.#sun.shadow.normalBias = 0.015
    Object.assign(this.#sun.shadow.camera, { left: -1.4, right: 1.4, top: 1.6, bottom: -0.8, near: 0.5, far: 9 })
    this.#way.renderOrder = 25
    this.#bones.renderOrder = 24
    this.#way.frustumCulled = this.#bones.frustumCulled = this.#way.visible = this.#bones.visible = false
    this.#scene.add(floor, squares, this.#sun, this.#sun.target, this.#way, this.#beads, this.#bones)
    // Pulling at a point comes before turning the camera.
    this.canvas.addEventListener('pointerdown', this.#down, true)
    this.canvas.addEventListener('pointermove', this.#move)
    this.canvas.addEventListener('pointerup', this.#up)
    this.canvas.addEventListener('pointercancel', this.#up)
    this.#orbit = new OrbitControls(this.#camera, this.canvas)
    Object.assign(this.#orbit, { enableDamping: true, dampingFactor: 0.12, minDistance: 0.7, maxDistance: 9, maxPolarAngle: 1.62 })
  }
  enter(element: HTMLElement): void {
    element.prepend(this.canvas)
    this.#observer.observe(element)
    this.#resize()
    this.look('usual')
    this.#last = 0
    void this.#renderer.setAnimationLoop((now) => {
      const dt = Math.min(0.05, (now - this.#last) / 1000)
      this.#last = now
      this.frame(dt)
    })
  }
  dispose(): void {
    this.#observer.disconnect()
    void this.#renderer.setAnimationLoop(null)
    this.#orbit.dispose()
    this.canvas.remove()
    try {
      this.#clear()
      this.#renderer.dispose()
    } catch { /* What was on a lost chip is gone already. */ }
  }
  /** The figure that moves, if it is one that takes movements. */
  get figure(): Figure | null { return this.#figure }
  show(look: Look): void {
    const key = JSON.stringify(look)
    if (key === this.#key) return
    this.#key = key
    this.#build(look)
    this.#catalog.get(look.asset, 'figure')?.loading?.(look)?.then(() => { if (this.#key === key) this.#build(look) }, () => {})
  }
  #clear(): void {
    for (const it of [this.#figure, this.#ghost]) if (it) disposeAll(it.object)
    this.#figure = this.#ghost = null
  }
  #look: Look | null = null
  /** Goes up with every new figure. */
  built = 0
  #build(look: Look): void {
    const asset = this.#catalog.get(look.asset, 'figure')
    if (!asset) return
    this.#clear()
    this.#look = look
    this.built++
    this.#figure = asset.build(look)
    this.#figure.object.traverse((child) => { child.userData['solid'] = 1; if (child instanceof Mesh) child.castShadow = true })
    this.#figure.seen?.(700)
    this.#scene.add(this.#figure.object)
  }
  /** The pale one is only made when somebody wants to see it. */
  #pale(): Figure | null {
    if (!this.#ghost && this.#look) {
      this.#ghost = this.#catalog.get(this.#look.asset, 'figure')!.build(this.#look)
      const pale = new MeshBasicNodeMaterial({ color: '#7fe0ce', transparent: true, opacity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 6, polygonOffsetUnits: 6 })
      this.#ghost.object.traverse((child) => { if (child instanceof Mesh) child.material = pale })
      this.#ghost.seen?.(250)
      this.#scene.add(this.#ghost.object)
    }
    return this.#ghost
  }
  look(from: Side): void {
    const tall = this.#figure?.height ?? 1.1
    const target = this.#trail.clone().setY(this.#trail.y + tall * 0.52)
    const far = (tall * 0.74) / Math.tan((this.#camera.fov * Math.PI) / 360) / Math.min(1, this.#camera.aspect * 1.15)
    this.#orbit.target.copy(target)
    this.#camera.position.copy(target).addScaledVector(new Vector3(...EYES[from]).normalize(), far)
    this.#orbit.update()
  }
  #resize(): void {
    const { width, height } = (this.canvas.parentElement ?? this.canvas).getBoundingClientRect()
    if (width === 0 || height === 0) return
    this.#renderer.setPixelRatio(Math.min(1.75, devicePixelRatio))
    this.#renderer.setSize(width, height, false)
    this.#camera.aspect = width / height
    this.#camera.updateProjectionMatrix()
  }
  /** Draws one picture, `dt` seconds after the last one. */
  frame(dt: number): void {
    const bench = this.hands?.frame(dt)
    const [figure, mover] = [this.#figure, this.#figure?.mover]
    if (bench && figure?.take && mover) {
      const { scale } = mover
      if (bench.stance) figure.take(bench.stance, bench.seconds)
      const pale = bench.before ? this.#pale() : null
      if (this.#ghost) this.#ghost.object.visible = Boolean(pale)
      if (pale?.take) pale.take(bench.before!, bench.seconds)
      figure.object.updateMatrixWorld(true)
      if (bench.path) this.#drawPath(bench.path, scale)
      this.#drawHolds(bench.holds)
      this.#drawBones(bench.skeleton)
      const [x, y, z] = bench.stance?.hips ?? mover.joints['Hips']!
      this.#goAlong(new Vector3(x, y - mover.joints['Hips']![1], z).multiplyScalar(scale), dt)
    } else figure?.pose('idle', bench?.seconds ?? 0)
    this.#orbit.update()
    this.#renderer.render(this.#scene, this.#camera)
  }
  #goAlong(to: Vector3, dt: number): void {
    const by = to.clone().multiply(new Vector3(0.7, 0.8, 0.7)).sub(this.#trail).multiplyScalar(this.#pulling ? 0 : 1 - Math.exp(-dt * 6))
    this.#trail.add(by)
    this.#camera.position.add(by)
    this.#orbit.target.add(by)
    this.#sun.target.position.copy(to).setY(to.y + 0.5)
    this.#sun.position.copy(to).add(new Vector3(1.4, 2.6, 2.2))
  }
  #drawPath({ way, keys }: { way: readonly Vec[]; keys: readonly Vec[] }, scale: number): void {
    const points = (list: readonly Vec[]) => list.map((it) => new Vector3(...it).multiplyScalar(scale))
    this.#way.visible = way.length > 1
    this.#way.geometry.dispose()
    if (way.length > 1) this.#way.geometry = new BufferGeometry().setFromPoints(points(way))
    this.#beads.clear()
    for (const at of points(keys)) {
      const bead = new Mesh(this.#sphere, BEAD)
      bead.position.copy(at)
      bead.scale.setScalar(0.007)
      bead.renderOrder = 26
      this.#beads.add(bead)
    }
  }
  #where = (bone: string): Vector3 | null => { const found = this.#figure?.object.getObjectByName(bone); return found ? found.getWorldPosition(new Vector3()) : null }
  #drawHolds(holds: Bench['holds']): void {
    for (const dot of this.#dots.values()) dot.visible = false
    for (const { bone, chosen } of holds) {
      const at = this.#where(bone)
      if (!at) continue
      let dot = this.#dots.get(bone)
      if (!dot) {
        dot = new Mesh(this.#sphere, new MeshBasicNodeMaterial({ depthTest: false, transparent: true, opacity: 1, toneMapped: false }))
        dot.renderOrder = 30
        this.#dots.set(bone, dot)
        this.#scene.add(dot)
      }
      dot.visible = true
      dot.position.copy(at)
      dot.scale.setScalar(this.#camera.position.distanceTo(at) * (chosen ? 0.0085 : 0.006))
      dot.material.color.set(chosen ? CHOSEN : GOLD)
    }
  }
  #drawBones(on: boolean): void {
    this.#bones.visible = on
    if (!on) return
    const points: Vector3[] = []
    const walk = (it: Object3D, from: Vector3 | null) => {
      const at = it.getWorldPosition(new Vector3())
      if (from) points.push(from, at)
      for (const child of it.children) if ('isBone' in child && !/^(Skirt|Hair)/.test(child.name)) walk(child, at)
    }
    const hips = this.#figure?.object.getObjectByName('Hips')
    if (hips) walk(hips, null)
    this.#bones.geometry.dispose()
    this.#bones.geometry = new BufferGeometry().setFromPoints(points)
  }

  // ---- pulling ----

  #pointer(e: PointerEvent): Vector2 {
    const box = this.canvas.getBoundingClientRect()
    return new Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2)
  }
  #nearest(e: PointerEvent): string | null {
    const box = this.canvas.getBoundingClientRect()
    let best: { bone: string; far: number } | null = null
    for (const [bone, dot] of this.#dots) {
      if (!dot.visible) continue
      const at = dot.position.clone().project(this.#camera)
      const far = Math.hypot(((at.x + 1) / 2) * box.width + box.left - e.clientX, ((1 - at.y) / 2) * box.height + box.top - e.clientY)
      if (far < (best?.far ?? (e.pointerType === 'touch' ? 32 : 18))) best = { bone, far }
    }
    return best?.bone ?? null
  }
  #hit(e: PointerEvent, plane: Plane): Vector3 | null {
    const ray = new Raycaster()
    ray.setFromCamera(this.#pointer(e), this.#camera)
    return ray.ray.intersectPlane(plane, new Vector3())
  }
  #down = (e: PointerEvent): void => {
    const bone = e.button === 0 ? this.#nearest(e) : null
    if (!bone) return
    e.stopImmediatePropagation()
    this.canvas.setPointerCapture(e.pointerId)
    this.hands?.grab(bone)
    // It moves in the plane that looks into the camera.
    const plane = new Plane().setFromNormalAndCoplanarPoint(this.#camera.getWorldDirection(new Vector3()), this.#where(bone)!)
    const from = this.#hit(e, plane)
    if (from) this.#pulling = { bone, plane, from }
  }
  #move = (e: PointerEvent): void => {
    if (!this.#pulling) { this.canvas.style.cursor = this.#nearest(e) ? 'grab' : ''; return }
    const [at, scale] = [this.#hit(e, this.#pulling.plane), this.#figure?.mover?.scale]
    if (!at || !scale) return
    const by = at.sub(this.#pulling.from).divideScalar(scale)
    if (by.length() > 0.004) this.hands?.pull(by.toArray())
  }
  #up = (): void => {
    if (!this.#pulling) return
    this.#pulling = null
    this.hands?.letGo()
  }
}
const BEAD = new MeshBasicNodeMaterial({ color: '#fff0c8', depthTest: false, transparent: true })
