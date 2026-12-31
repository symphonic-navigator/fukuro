// A small stage for one figure, such as the hero in front of the mirror. It has a picture of its own and draws only while it is shown.
import { RESTING, type Mouth } from '@fukuro/body'
import { ACESFilmicToneMapping, Box3, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, Vector3, WebGPURenderer } from 'three/webgpu'
import type { Catalog, Figure } from './catalog.ts'
import { disposeAll } from './effects.ts'
import type { Look } from './view.ts'

/** Pictures per second. The stage behind it needs the graphics chip too. */
const RATE = 30
/** A room with a warm and a cold light, for a figure or a thing that stands alone, and something for metal to mirror. */
export function lightRoom(renderer: WebGPURenderer, scene: Scene): { key: DirectionalLight; rim: DirectionalLight; sky: HemisphereLight } {
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.25
  renderer.setClearColor(0x000000, 0)
  const key = new DirectionalLight('#ffe2b8', 3.4)
  key.position.set(2.5, 3.5, 4)
  const rim = new DirectionalLight('#8fb4ff', 3.2)
  rim.position.set(-3, 3, -3.5)
  const sky = new HemisphereLight('#a9b8d8', '#4a3428', 1.1)
  scene.add(key, rim, sky)
  const room = new Scene()
  room.background = new Color('#2a2028')
  for (const [color, level, x, y, z, size] of [['#fff0d8', 4, 5, 4, 5, 5], ['#7f9cff', 3, -6, 3, -3, 5], ['#c8d4ff', 2, 0, 8, 0, 8]] as const) {
    const panel = new Mesh(new PlaneGeometry(size, size), new MeshBasicNodeMaterial({ side: 2, color: new Color(color).multiplyScalar(level) }))
    panel.position.set(x, y, z)
    panel.lookAt(0, 0, 0)
    room.add(panel)
  }
  const generator = new PMREMGenerator(renderer)
  scene.environment = generator.fromScene(room, 0.05).texture
  scene.environmentIntensity = 0.7
  generator.dispose()
  return { key, rim, sky }
}
export class Booth {
  readonly canvas: HTMLCanvasElement
  #renderer: WebGPURenderer
  #catalog: Catalog
  #scene = new Scene()
  #camera = new PerspectiveCamera(24, 1, 0.1, 30)
  #turntable = new Group()
  #figure: Figure | null = null
  #key = ''
  #observer: ResizeObserver
  #last = 0
  #turn = 0.35
  /** Where the hand has turned it to. */
  #wanted = 0.35
  #height = 1.6
  /** Shows only the face, and what the mouth does while somebody speaks. Null: all of the figure. */
  #close: (() => Mouth | null) | null = null
  #speaks = 0

  static async create(catalog: Catalog, options: { forceWebGL?: boolean; onLost?(why: string): void } = {}): Promise<Booth> {
    const renderer = new WebGPURenderer({ antialias: true, alpha: true, forceWebGL: options.forceWebGL ?? false })
    await renderer.init()
    const usual = renderer.onDeviceLost.bind(renderer)
    renderer.onDeviceLost = (info) => {
      usual(info)
      options.onLost?.(info.message)
    }
    return new Booth(catalog, renderer)
  }
  private constructor(catalog: Catalog, renderer: WebGPURenderer) {
    this.#catalog = catalog
    this.#renderer = renderer
    this.canvas = renderer.domElement
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:pan-y;cursor:grab'
    lightRoom(renderer, this.#scene)
    const plate = new Mesh(new CylinderGeometry(0.52, 0.58, 0.07, 48).translate(0, -0.035, 0), new MeshStandardNodeMaterial({ color: '#4a3336', roughness: 0.6, metalness: 0.2 }))
    this.#scene.add(plate, this.#turntable)
    this.#observer = new ResizeObserver(() => this.#resize())
    this.canvas.addEventListener('pointerdown', (e) => {
      let x = e.clientX
      this.canvas.setPointerCapture(e.pointerId)
      const move = (m: PointerEvent) => { this.#wanted += (m.clientX - x) * 0.012; x = m.clientX }
      const up = () => { this.canvas.removeEventListener('pointermove', move); this.canvas.removeEventListener('pointerup', up); this.canvas.removeEventListener('pointercancel', up) }
      this.canvas.addEventListener('pointermove', move)
      this.canvas.addEventListener('pointerup', up)
      this.canvas.addEventListener('pointercancel', up)
    })
  }
  /** Shows the picture inside of an element, until `leave`. `close`: only the face, whose mouth does what this says. */
  enter(element: HTMLElement, close: (() => Mouth | null) | null = null): void {
    this.#close = close
    this.#wanted = this.#turn = close ? 0.15 : 0.35
    element.prepend(this.canvas)
    this.#observer.disconnect()
    this.#observer.observe(element)
    this.#resize()
    this.#last = 0
    void this.#renderer.setAnimationLoop((now) => this.#frame(now))
  }
  leave(element: HTMLElement): void {
    if (this.canvas.parentElement !== element) return
    this.#observer.disconnect()
    void this.#renderer.setAnimationLoop(null)
    this.canvas.remove()
  }
  dispose(): void {
    this.#observer.disconnect()
    void this.#renderer.setAnimationLoop(null)
    this.canvas.remove()
    try {
      this.#renderer.dispose()
    } catch { /* What was on a lost chip is gone already. */ }
  }
  turn(by: number): void { this.#wanted += by }
  show(look: Look): void {
    const key = JSON.stringify(look)
    if (key === this.#key) return
    this.#key = key
    this.#build(look)
    this.#catalog.get(look.asset, 'figure')?.loading?.(look)?.then(() => { if (this.#key === key) this.#build(look) }, () => {})
  }
  #build(look: Look): void {
    const asset = this.#catalog.get(look.asset, 'figure')
    if (!asset) return
    if (this.#figure) disposeAll(this.#figure.object)
    this.#figure = asset.build(look)
    // Hats and tall staffs reach above the head.
    this.#height = Math.max(this.#figure.height, Math.min(this.#figure.height * 1.3, new Box3().setFromObject(this.#figure.object).max.y))
    this.#figure.object.traverse((child) => { child.userData['solid'] = 1 })
    this.#turntable.add(this.#figure.object)
    this.#aim()
  }
  /** Small or tall, everybody fills the picture. */
  #aim(): void {
    const head = this.#close ? this.#figure?.object.getObjectByName('Head') : undefined
    if (head) {
      this.#figure!.pose('idle', 0)
      this.#turntable.updateMatrixWorld(true)
      // The bone sits as high as the chin.
      const nose = head.getWorldPosition(new Vector3()).add(new Vector3(0, 0.05 * this.#figure!.height, 0))
      const far = (0.21 * this.#figure!.height) / 2 / Math.tan((this.#camera.fov * Math.PI) / 360) / Math.min(1, this.#camera.aspect)
      this.#camera.position.set(nose.x, nose.y, nose.z + far)
      this.#camera.lookAt(nose)
      this.#figure!.seen?.(this.canvas.height / 0.21)
      return
    }
    const tall = this.#height * 1.14
    const wide = Math.max(1.1, this.#height * 0.78)
    const share = Math.tan((this.#camera.fov * Math.PI) / 360)
    const far = Math.max(tall / 2 / share, wide / 2 / share / this.#camera.aspect)
    this.#camera.position.set(0, this.#height * 0.62, far)
    this.#camera.lookAt(0, this.#height * 0.5, 0)
    this.#figure?.seen?.((this.canvas.height * this.#figure.height) / (2 * share * far))
  }
  #resize(): void {
    // As it is on the screen: the page around it may be zoomed.
    const { width, height } = (this.canvas.parentElement ?? this.canvas).getBoundingClientRect()
    if (width === 0 || height === 0) return
    this.#renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    this.#renderer.setSize(width, height, false)
    this.#camera.aspect = width / height
    this.#camera.updateProjectionMatrix()
    this.#aim()
  }
  #frame(now: number): void {
    if (now - this.#last < 1000 / RATE - 2) return
    const dt = Math.min(0.1, (now - this.#last) / 1000)
    this.#last = now
    this.#turn += (this.#wanted - this.#turn) * (1 - Math.exp(-dt * 10))
    this.#turntable.rotation.y = this.#turn
    const mouth = this.#close?.() ?? null
    this.#figure?.pose('idle', now / 1000)
    if (this.#close) {
      this.#speaks = Math.min(1, Math.max(0, this.#speaks + (mouth ? dt : -dt) * 9))
      this.#figure?.speak?.(mouth ?? RESTING, this.#speaks)
    }
    this.#renderer.render(this.#scene, this.#camera)
  }
}
