// A small stage for one figure, such as the hero in front of the mirror. It has a picture of its own and draws only while it is shown.
import { RESTING, type Mouth } from '@fukuro/body'
import { ACESFilmicToneMapping, Box3, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, Vector3, WebGPURenderer } from 'three/webgpu'
import type { Catalog, Figure } from './catalog.ts'
import { disposeAll } from './effects.ts'
import { aimAtFace, headOf, holdHead, shine, type FaceCut, type FaceShot, type Head } from './face.ts'
import type { Look } from './view.ts'

/** Pictures per second. The stage behind it needs the graphics chip too. */
const RATE = 30
/** Only the face. */
export interface CloseUp {
  shot: Omit<FaceShot, 'high'>
  /** The part of the photo that is wanted, as for `aimAtFace`. Null: all of it. */
  frame: FaceCut['frame']
  /** What the mouth does right now. Null: they say nothing. */
  mouth: () => Mouth | null
  /** The face is there and can take the place of whatever stood here. */
  onShown?(): void
}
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
  /** Null: all of the figure. */
  #close: CloseUp | null = null
  #speaks = 0
  /** How lively the head is, 0 to 1. */
  #lively = 0
  #lights: ReturnType<typeof lightRoom>
  #plate: Mesh
  #head: Head | null = null
  #ready = true
  #seen = true
  /** Where the middle of the head is while nothing moves. */
  #still = new Vector3()
  /** Somebody has been drawn since `enter`. */
  #drawn = false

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
    renderer.shadowMap.enabled = true
    this.#lights = lightRoom(renderer, this.#scene)
    const plate = new Mesh(new CylinderGeometry(0.52, 0.58, 0.07, 48).translate(0, -0.035, 0), new MeshStandardNodeMaterial({ color: '#4a3336', roughness: 0.6, metalness: 0.2 }))
    this.#plate = plate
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
  /** Shows the picture inside of an element, until `leave`. `close`: only the face. */
  enter(element: HTMLElement, close: CloseUp | null = null): void {
    this.#close = close
    this.#wanted = this.#turn = close ? 0 : 0.35
    this.#speaks = 0
    this.#drawn = false
    this.#ready = true
    this.#plate.visible = !close
    this.canvas.style.pointerEvents = close ? 'none' : ''
    if (!close) { shine(this.#scene, this.#lights, null); this.#camera.clearViewOffset(); this.#camera.fov = 24 }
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
    this.#figure.object.traverse((child) => { child.userData['solid'] = 1; child.castShadow = child.receiveShadow = true })
    this.#head = headOf(this.#figure.object)
    this.#turntable.add(this.#figure.object)
    this.#aim()
    if (!this.#close) return
    // What stands there stays until this one can be drawn without a halt.
    const figure = this.#figure
    this.#ready = false
    const go = () => { if (this.#figure === figure) this.#ready = true }
    this.#renderer.compileAsync(this.#scene, this.#camera).then(go, go)
  }
  /** Small or tall, everybody fills the picture. */
  #aim(): void {
    if (this.#close) {
      if (!this.#figure || !this.#head) return
      const { shot } = this.#close
      this.#figure.pose('idle', 0.3)
      const at = holdHead(this.#turntable, this.#head, shot.turn, 0)
      this.#camera.fov = 18
      this.#still.copy(at.middle)
      const { height } = this.canvas
      const high = this.#look(at.middle, at.size)
      shine(this.#scene, this.#lights, shot.light, at)
      this.#figure.seen?.((height * this.#figure.height) / high)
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
    // Where a page has no room for it nothing is drawn.
    this.#seen = width > 0 && height > 0
    if (!this.#seen) return
    this.#renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    this.#renderer.setSize(width, height, false)
    if (!this.#close) {
      this.#camera.aspect = width / height
      this.#camera.updateProjectionMatrix()
    }
    this.#aim()
  }
  #frame(now: number): void {
    if (!this.#ready || !this.#seen || now - this.#last < 1000 / RATE - 2) return
    const dt = Math.min(0.1, (now - this.#last) / 1000)
    this.#last = now
    if (this.#close) this.#speak(this.#close, now / 1000, dt)
    else {
      this.#turn += (this.#wanted - this.#turn) * (1 - Math.exp(-dt * 10))
      this.#turntable.rotation.y = this.#turn
      this.#figure?.pose('idle', now / 1000)
    }
    this.#renderer.render(this.#scene, this.#camera)
    if (this.#drawn || !this.#figure) return
    this.#drawn = true
    this.#close?.onShown?.()
  }
  /** Gives back how high the picture is there, in meters. */
  #look(middle: Vector3, size: number): number {
    const { shot, frame } = this.#close!
    const { width, height } = this.canvas
    return aimAtFace(this.#camera, { middle, size }, shot, { frame, aspect: width / Math.max(1, height) })
  }
  /** They look at whoever sits in front of the screen, and move the head a little, more so while they speak. */
  #speak({ shot, mouth }: CloseUp, seconds: number, dt: number): void {
    if (!this.#figure || !this.#head) return
    const said = mouth()
    this.#speaks = Math.min(1, Math.max(0, this.#speaks + (said ? dt : -dt) * 9))
    this.#lively += ((said ? 1 : 0) - this.#lively) * (1 - Math.exp(-dt * 2.5))
    this.#figure.pose('idle', seconds)
    const much = 0.5 + this.#lively
    const at = holdHead(this.#turntable, this.#head, shot.turn + swaying(seconds, 0) * 1.6 * much, swaying(seconds, 7) * 1.3 * much)
    // The camera goes along with most of what the body does: the picture is small, and a hat must not leave it.
    this.#look(at.middle.lerp(this.#still, 0.25), at.size)
    this.#figure.speak?.(said ?? RESTING, this.#speaks)
  }
}
/** Slow and never quite the same again, between -1 and 1. */
const swaying = (seconds: number, from: number) => (Math.sin(seconds * 0.9 + from) + Math.sin(seconds * 1.73 + from * 2.1) * 0.7 + Math.sin(seconds * 3.1 + from * 0.6) * 0.3) / 2
