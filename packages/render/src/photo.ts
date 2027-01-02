// Small pictures of assets, for lists to choose from. One after the other, with a renderer of its own that goes when there is nothing left to do.
import { atRest } from './land/sway.ts'
import { Box3, DoubleSide, Group, Mesh, type Object3D, PerspectiveCamera, PlaneGeometry, Scene, Vector3, WebGPURenderer } from 'three/webgpu'
import { lightRoom } from './booth.ts'
import type { Catalog, Figure } from './catalog.ts'
import { aimAtAll, pointsOf } from './closeup.ts'
import { disposeAll } from './effects.ts'
import { aimAtFace, headOf, holdHead, shine, type FaceShot } from './face.ts'
import type { Look } from './view.ts'

/** An asset by its ID, a figure by its look, or only its face, 5 by 7 and with nothing behind it. `pixels`: how large the whole figure is, 144 without it. `head`: only the head of an animal, for small places. Without a bone "Head" it is all of them. */
export type Wish = { asset: string } | { look: Look; face?: FaceShot; pixels?: number; head?: true }
const SIZE = 144
/** Another number, and faces that browsers have kept are taken anew. */
const FACES = 1
/** The same for figures as a whole, and for the heads of animals. */
const WHOLES = 1
/** How much of a picture somebody fills. A head has room for the neck. */
const FILLS = { whole: 0.92, head: 0.72 }
/** Seconds without work after which the graphics chip gets its memory back. */
const REST = 8
/** Seconds after which a chip that is not ready counts as one that never will be, and after which it is worth a word. */
const [NEVER, SLOW] = [90, 4]
const about = (renderer: WebGPURenderer): string => {
  const { gl } = renderer.backend as unknown as { gl?: WebGL2RenderingContext }
  const chip = gl?.getExtension('WEBGL_debug_renderer_info')
  return gl ? `${String(gl.getParameter(chip?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER))}, ${String(gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS))} pictures, ${String(gl.getParameter(gl.MAX_VARYING_VECTORS))} varyings, ${String(gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS))} uniforms` : 'no WebGL'
}

/** The same words for the same picture. If the code that builds an asset changes, so does its key. */
export function wishKey(wish: Wish, catalog: Catalog): string {
  const asset = catalog.assets.get('look' in wish ? wish.look.asset : wish.asset)
  const text = `${'look' in wish ? JSON.stringify(wish.face ? [FACES, wish.look, wish.face] : [WHOLES, wish.look, wish.pixels, wish.head]) : ''}${asset?.build.toString() ?? ''}${asset && 'from' in asset ? asset.from?.() ?? '' : ''}`
  let sum = 7
  for (let i = 0; i < text.length; i++) sum = (Math.imul(sum, 31) + text.charCodeAt(i)) | 0
  return `${asset?.id ?? '?'}-${(sum >>> 0).toString(36)}`
}

/** The file of a figure did not come. Without it somebody else would sit there. */
class Missing extends Error {}
export class Photographer {
  #catalog: Catalog
  #renderer: Promise<WebGPURenderer> | null = null
  #scene = new Scene()
  #camera = new PerspectiveCamera(26, 1, 0.05, 80)
  #line: Promise<unknown> = Promise.resolve()
  #waiting = 0
  /** The one whose face was taken last. Turning them once more costs only the drawing. */
  #sitter: { key: string; figure: Figure } | null = null
  #lights: ReturnType<typeof lightRoom> | null = null
  /** Fails when the graphics chip is lost. */
  #lost: Promise<never> | null = null
  #rest: ReturnType<typeof setTimeout> | undefined
  /** Waited for in vain. Nobody waits again, unless the chip comes to an end after all. */
  #never: Error | null = null
  /** Why the last picture did not come to be: a file is missing, or the graphics chip could not do it. Null: it did. */
  trouble: 'files' | 'chip' | null = null
  /** Waits until the page has time. */
  #pause: () => Promise<void>
  constructor(catalog: Catalog, pause: () => Promise<void> = () => new Promise((resolve) => setTimeout(resolve, 30))) {
    this.#catalog = catalog
    this.#pause = pause
  }
  /** A picture as a data address, or null if there is nothing to see. `wanted` is asked right before: nobody may be looking any more. `soon`: somebody has their hand on it, so it does not wait until the page has time. */
  take(wish: Wish, wanted: () => boolean = () => true, soon = false): Promise<string | null> {
    this.#waiting++
    // Whoever puts the camera away while a picture is being taken stops the whole line: what the graphics chip is preparing then never gets ready.
    clearTimeout(this.#rest)
    const work = async () => {
      try {
        if (!soon) await this.#pause()
        if (!wanted()) return null
        const picture = await this.#take(wish)
        this.trouble = null
        return picture
      } catch (error) {
        this.trouble = error instanceof Missing ? 'files' : 'chip'
        console.warn('No picture:', error, wish)
        return null
      } finally {
        if (--this.#waiting === 0) this.#rest = setTimeout(() => this.close(), REST * 1000)
      }
    }
    const mine = this.#line.then(work)
    this.#line = mine
    return mine
  }
  close(): void {
    const old = this.#renderer
    this.#renderer = null
    void old?.then((renderer) => { try { renderer.dispose() } catch { /* The chip may be gone already. */ } }, () => {})
    if (this.#sitter) disposeAll(this.#sitter.figure.object)
    this.#sitter = null
    this.#scene = new Scene()
  }
  async #open(): Promise<WebGPURenderer> {
    // WebGL is enough here, and its picture can be read right after it was drawn.
    const renderer = new WebGPURenderer({ antialias: true, alpha: true, forceWebGL: true })
    await renderer.init()
    const usual = renderer.onDeviceLost.bind(renderer)
    this.#lost = new Promise((_, reject) => {
      renderer.onDeviceLost = (info) => {
        usual(info)
        reject(new Error(`The graphics chip was lost: ${info.message}`))
        // The next picture gets a camera of its own.
        if (this.#lights === lights) this.close()
      }
    })
    this.#lost.catch(() => {})
    renderer.setPixelRatio(1)
    renderer.shadowMap.enabled = true
    const lights = this.#lights = lightRoom(renderer, this.#scene)
    return renderer
  }
  async #take(wish: Wish): Promise<string | null> {
    if ('look' in wish && wish.face) return this.#face(wish.look, wish.face)
    const object = await this.#build(wish)
    if (!object) return null
    const renderer = await (this.#renderer ??= this.#open())
    const holder = new Group()
    holder.add(object)
    object.traverse((child) => {
      child.userData['solid'] = 1
      if (child instanceof Mesh) child.material = Array.isArray(child.material) ? child.material.map(atRest) : atRest(child.material)
    })
    this.#scene.add(holder)
    try {
      if ('look' in wish) this.#aimAtFigure(holder, wish.head === true)
      else this.#aim(holder)
      const size = ('look' in wish ? wish.pixels : undefined) ?? SIZE
      renderer.setSize(size, size, false)
      renderer.render(this.#scene, this.#camera)
      const paper = document.createElement('canvas')
      paper.width = paper.height = size
      paper.getContext('2d')!.drawImage(renderer.domElement, 0, 0, size, size)
      return paper.toDataURL('image/webp', 0.85)
    } finally {
      holder.removeFromParent()
      disposeAll(holder)
    }
  }
  /** Null for whoever has no bone "Head": then nobody knows where the face is. */
  async #face(look: Look, { turn, tilt, zoom, light, high }: FaceShot): Promise<string | null> {
    const key = JSON.stringify(look)
    if (this.#sitter?.key !== key) {
      const asset = this.#catalog.get(look.asset, 'figure')
      if (!asset) return null
      await asset.loading?.(look)?.catch((error: unknown) => { throw new Missing(error instanceof Error ? error.message : String(error)) })
      if (this.#sitter) disposeAll(this.#sitter.figure.object)
      this.#sitter = { key, figure: asset.build(look) }
      this.#sitter.figure.object.traverse((child) => { child.userData['solid'] = 1; child.castShadow = child.receiveShadow = true })
    }
    const { figure } = this.#sitter
    const head = headOf(figure.object)
    if (!head) return null
    const renderer = await (this.#renderer ??= this.#open())
    const wide = Math.round((high * 5) / 7)
    const stand = new Group()
    stand.add(figure.object)
    this.#scene.add(stand)
    try {
      // The eyes are open at this moment.
      figure.pose('idle', 0.3)
      const at = holdHead(stand, head, turn, 0)
      const camera = new PerspectiveCamera(18, 5 / 7, 0.05, 60)
      const tall = aimAtFace(camera, at, { tilt, zoom })
      shine(this.#scene, this.#lights!, light, at)
      // Drawn twice as large, so that single hairs stay smooth.
      renderer.setSize(wide * 2, high * 2, false)
      figure.seen?.((high * 2 * figure.height) / tall)
      await this.#ready(renderer, camera)
      // Otherwise bones and lights are taken over only once in every picture of the screen, and nobody waits for one here.
      renderer.updateFrame()
      renderer.render(this.#scene, camera)
      const paper = document.createElement('canvas')
      Object.assign(paper, { width: wide, height: high })
      const pen = paper.getContext('2d')!
      pen.imageSmoothingQuality = 'high'
      pen.drawImage(renderer.domElement, 0, 0, wide, high)
      return paper.toDataURL('image/webp', 0.9)
    } finally {
      stand.removeFromParent()
      figure.object.removeFromParent()
      shine(this.#scene, this.#lights!, null)
    }
  }
  /** Waits until the chip knows how to draw them. On a lost one nothing ever gets ready, and a weak one may never come to an end. */
  async #ready(renderer: WebGPURenderer, camera: PerspectiveCamera): Promise<void> {
    if (this.#never) throw this.#never
    const begun = performance.now()
    let timer: ReturnType<typeof setTimeout> | undefined
    const never = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(this.#never = new Error(`The graphics chip was not ready after ${NEVER} seconds: ${about(renderer)}`)), NEVER * 1000) })
    try {
      await Promise.race([renderer.compileAsync(this.#scene, camera).then(() => { this.#never = null }), this.#lost, never])
    } finally { clearTimeout(timer) }
    const seconds = (performance.now() - begun) / 1000
    if (seconds > SLOW) console.warn(`The graphics chip needed ${seconds.toFixed(1)} s for one face: ${about(renderer)}`)
  }
  async #build(wish: Wish): Promise<Object3D | null> {
    if ('look' in wish) {
      const asset = this.#catalog.get(wish.look.asset, 'figure')
      if (!asset) return null
      await asset.loading?.(wish.look)?.catch(() => {})
      const figure = asset.build(wish.look)
      figure.pose('idle', 0.6)
      figure.object.rotation.y = 0.4
      return figure.object
    }
    const asset = this.#catalog.assets.get(wish.asset)
    switch (asset?.group) {
      case 'wall': case 'door': return asset.build(asset.group === 'door' ? 1.4 : 2.6, 0.4)
      case 'prop': case 'light': case 'tree': case 'thing': await asset.loading?.()?.catch(() => {}); return asset.build()
      case 'deck': return asset.build([2.4, 1.8], 0.2, 1)
      case 'stairs': return asset.build(2.4, 1, 2)
      case 'floor': {
        const material = asset.build()
        material.side = DoubleSide
        return new Mesh(new PlaneGeometry(3, 3).rotateX(-Math.PI / 2), material)
      }
      // A whole landscape is too much for a small picture.
      default: return null
    }
  }
  /** Seen from a little above, and nothing is cut off: not the nose of a dog that comes towards the camera either. */
  #aimAtFigure(holder: Object3D, head: boolean): void {
    const near = head ? pointsOf(holder, true) : []
    aimAtAll(this.#camera, near.length > 0 ? near : pointsOf(holder), new Vector3(0, 0.12, 1), near.length > 0 ? FILLS.head : FILLS.whole)
  }
  /** Whatever it is, it fills the picture, seen from a little above. */
  #aim(object: Object3D): void {
    const box = new Box3().setFromObject(object)
    const [middle, size] = [box.getCenter(new Vector3()), box.getSize(new Vector3())]
    const from = new Vector3(0.75, 0.62, 1).normalize()
    const far = ((size.length() / 2) * 1.06) / Math.sin((this.#camera.fov * Math.PI) / 360)
    this.#camera.position.copy(middle).addScaledVector(from, far)
    this.#camera.near = Math.max(0.01, far - size.length())
    this.#camera.far = far + size.length() * 2
    this.#camera.lookAt(middle)
    this.#camera.updateProjectionMatrix()
  }
}
