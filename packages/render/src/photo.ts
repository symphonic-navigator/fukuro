// Small pictures of assets, for lists to choose from. One after the other, with a renderer of its own that goes when there is nothing left to do.
import { Box3, DoubleSide, Group, Mesh, type Object3D, PerspectiveCamera, PlaneGeometry, Scene, Vector3, WebGPURenderer } from 'three/webgpu'
import { lightRoom } from './booth.ts'
import type { Catalog } from './catalog.ts'
import { disposeAll } from './effects.ts'
import type { Look } from './view.ts'

/** An asset by its ID, or a figure by its look. */
export type Wish = { asset: string } | { look: Look }
const SIZE = 144
/** Seconds without work after which the graphics chip gets its memory back. */
const REST = 8

/** The same words for the same picture. If the code that builds an asset changes, so does its key. */
export function wishKey(wish: Wish, catalog: Catalog): string {
  const asset = catalog.assets.get('look' in wish ? wish.look.asset : wish.asset)
  const text = `${'look' in wish ? JSON.stringify(wish.look) : ''}${asset?.build.toString() ?? ''}`
  let sum = 7
  for (let i = 0; i < text.length; i++) sum = (Math.imul(sum, 31) + text.charCodeAt(i)) | 0
  return `${asset?.id ?? '?'}-${(sum >>> 0).toString(36)}`
}

export class Photographer {
  #catalog: Catalog
  #renderer: Promise<WebGPURenderer> | null = null
  #scene = new Scene()
  #camera = new PerspectiveCamera(26, 1, 0.05, 80)
  #line: Promise<unknown> = Promise.resolve()
  #waiting = 0
  #rest: ReturnType<typeof setTimeout> | undefined
  /** Waits until the page has time. */
  #pause: () => Promise<void>
  constructor(catalog: Catalog, pause: () => Promise<void> = () => new Promise((resolve) => setTimeout(resolve, 30))) {
    this.#catalog = catalog
    this.#pause = pause
  }
  /** A picture as a data address, or null if there is nothing to see. `wanted` is asked right before: nobody may be looking any more. */
  take(wish: Wish, wanted: () => boolean = () => true): Promise<string | null> {
    this.#waiting++
    const work = async () => {
      try {
        await this.#pause()
        return wanted() ? await this.#take(wish) : null
      } catch (error) {
        console.warn('No picture of', wish, error)
        return null
      } finally {
        clearTimeout(this.#rest)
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
    this.#scene = new Scene()
  }
  async #open(): Promise<WebGPURenderer> {
    // WebGL is enough here, and its picture can be read right after it was drawn.
    const renderer = new WebGPURenderer({ antialias: true, alpha: true, forceWebGL: true })
    await renderer.init()
    renderer.setPixelRatio(1)
    renderer.setSize(SIZE, SIZE, false)
    lightRoom(renderer, this.#scene)
    return renderer
  }
  async #take(wish: Wish): Promise<string | null> {
    const object = await this.#build(wish)
    if (!object) return null
    const renderer = await (this.#renderer ??= this.#open())
    const holder = new Group()
    holder.add(object)
    object.traverse((child) => { child.userData['solid'] = 1 })
    this.#scene.add(holder)
    try {
      this.#aim(holder, 'look' in wish)
      renderer.render(this.#scene, this.#camera)
      const paper = document.createElement('canvas')
      paper.width = paper.height = SIZE
      paper.getContext('2d')!.drawImage(renderer.domElement, 0, 0, SIZE, SIZE)
      return paper.toDataURL('image/webp', 0.85)
    } finally {
      holder.removeFromParent()
      disposeAll(holder)
    }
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
      case 'prop': case 'light': case 'tree': case 'thing': return asset.build()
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
  /** Whatever it is, it fills the picture, seen from a little above. */
  #aim(object: Object3D, figure: boolean): void {
    const box = new Box3().setFromObject(object)
    const [middle, size] = [box.getCenter(new Vector3()), box.getSize(new Vector3())]
    const from = new Vector3(figure ? 0 : 0.75, figure ? 0.12 : 0.62, 1).normalize()
    const half = figure ? Math.max(size.y, size.x) / 2 : size.length() / 2
    const far = (half * 1.06) / Math.sin((this.#camera.fov * Math.PI) / 360)
    this.#camera.position.copy(middle).addScaledVector(from, far)
    this.#camera.near = Math.max(0.01, far - size.length())
    this.#camera.far = far + size.length() * 2
    this.#camera.lookAt(middle)
    this.#camera.updateProjectionMatrix()
  }
}
