// Small pictures of assets, for lists to choose from. One after the other, with a renderer of its own that goes when there is nothing left to do.
import { Box3, Color, DoubleSide, Group, Matrix4, Mesh, type Object3D, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, type SkinnedMesh, Vector3, WebGPURenderer } from 'three/webgpu'
import { lightRoom } from './booth.ts'
import type { Catalog, Figure } from './catalog.ts'
import { disposeAll } from './effects.ts'
import type { Look } from './view.ts'

/** How a face is taken. Angles are in degrees. */
export interface FaceShot {
  /** 0 looks straight at you, more than 0 to the right of the picture. */
  turn: number
  /** How high the camera is: more than 0 looks down at the face, less than 0 up. */
  tilt: number
  zoom: number
  /** Where the lamp stands. `around` goes around the face like the hand of a clock, with 0 above. `behind` goes from 0, beside the camera, over 90, beside the face, to 180, behind it. */
  light: { around: number; behind: number; color: string }
  /** Pixels. The picture is 5 by 7. */
  high: number
}
/** An asset by its ID, a figure by its look, or only its face, 5 by 7 and with nothing behind it. `pixels`: how large the whole figure is, 144 without it. */
export type Wish = { asset: string } | { look: Look; face?: FaceShot; pixels?: number }
const SIZE = 144
/** Another number, and faces that browsers have kept are taken anew. */
const FACES = 1
/** From chin to crown, as a share of the picture, and where the middle of that lies. */
const HEAD_HIGH = 0.42
const HEAD_AT = 0.37
/** Shoulders go along with a part of a turn. The rest is up to neck and head. */
const BODY_TURNS = 0.45
/** Seconds without work after which the graphics chip gets its memory back. */
const REST = 8

/** The same words for the same picture. If the code that builds an asset changes, so does its key. */
export function wishKey(wish: Wish, catalog: Catalog): string {
  const asset = catalog.assets.get('look' in wish ? wish.look.asset : wish.asset)
  const text = `${'look' in wish ? JSON.stringify(wish.face ? [FACES, wish.look, wish.face] : wish.pixels ? [wish.look, wish.pixels] : wish.look) : ''}${asset?.build.toString() ?? ''}`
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
  /** The one whose face was taken last. Turning them once more costs only the drawing. */
  #sitter: { key: string; figure: Figure } | null = null
  #lights: ReturnType<typeof lightRoom> | null = null
  #rest: ReturnType<typeof setTimeout> | undefined
  /** Waits until the page has time. */
  #pause: () => Promise<void>
  constructor(catalog: Catalog, pause: () => Promise<void> = () => new Promise((resolve) => setTimeout(resolve, 30))) {
    this.#catalog = catalog
    this.#pause = pause
  }
  /** A picture as a data address, or null if there is nothing to see. `wanted` is asked right before: nobody may be looking any more. `soon`: somebody has their hand on it, so it does not wait until the page has time. */
  take(wish: Wish, wanted: () => boolean = () => true, soon = false): Promise<string | null> {
    this.#waiting++
    const work = async () => {
      try {
        if (!soon) await this.#pause()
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
    if (this.#sitter) disposeAll(this.#sitter.figure.object)
    this.#sitter = null
    this.#scene = new Scene()
  }
  async #open(): Promise<WebGPURenderer> {
    // WebGL is enough here, and its picture can be read right after it was drawn.
    const renderer = new WebGPURenderer({ antialias: true, alpha: true, forceWebGL: true })
    await renderer.init()
    renderer.setPixelRatio(1)
    renderer.shadowMap.enabled = true
    this.#lights = lightRoom(renderer, this.#scene)
    return renderer
  }
  async #take(wish: Wish): Promise<string | null> {
    if ('look' in wish && wish.face) return this.#face(wish.look, wish.face)
    const object = await this.#build(wish)
    if (!object) return null
    const renderer = await (this.#renderer ??= this.#open())
    const holder = new Group()
    holder.add(object)
    object.traverse((child) => { child.userData['solid'] = 1 })
    this.#scene.add(holder)
    try {
      this.#aim(holder, 'look' in wish)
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
  /** Puts the lamp where somebody wants it. The other lights are weaker then than for things, or it would hardly matter where it stands. Null: as for things. */
  #shine(light: FaceShot['light'] | null, at = new Vector3(), size = 1): void {
    const { key, rim, sky } = this.#lights!
    key.castShadow = light !== null
    key.color.set(light?.color ?? '#ffe2b8')
    key.position.set(2.5, 3.5, 4)
    key.target.position.set(0, 0, 0)
    key.intensity = 3.4
    rim.intensity = light ? 1.5 : 3.2
    sky.intensity = light ? 0.45 : 1.1
    this.#scene.environmentIntensity = light ? 0.32 : 0.7
    if (!light) return
    const [around, behind] = [(light.around * Math.PI) / 180, (light.behind * Math.PI) / 180]
    key.position.set(Math.sin(behind) * Math.sin(around), Math.sin(behind) * Math.cos(around), Math.cos(behind)).multiplyScalar(size * 6).add(at)
    key.target.position.copy(at)
    key.target.updateMatrixWorld()
    // A dark color would only make the picture darker.
    const { r, g, b } = new Color(light.color)
    key.intensity = 4.2 / Math.max(0.35, Math.sqrt(0.3 * r + 0.59 * g + 0.11 * b))
    const { shadow } = key
    shadow.mapSize.set(1024, 1024)
    Object.assign(shadow.camera, { left: -size * 2, right: size * 2, top: size * 2, bottom: -size * 2, near: size, far: size * 11 })
    shadow.camera.updateProjectionMatrix()
    shadow.bias = -0.0008
    shadow.normalBias = size * 0.015
    shadow.radius = 4
  }
  /** Null for whoever has no bone "Head": then nobody knows where the face is. */
  async #face(look: Look, { turn, tilt, zoom, light, high }: FaceShot): Promise<string | null> {
    const key = JSON.stringify(look)
    if (this.#sitter?.key !== key) {
      const asset = this.#catalog.get(look.asset, 'figure')
      if (!asset) return null
      await asset.loading?.(look)?.catch(() => {})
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
      const all = (turn * Math.PI) / 180
      stand.rotation.y = all * BODY_TURNS
      stand.updateMatrixWorld(true)
      const neck = head.bone.parent!
      if (/neck/i.test(neck.name)) turnBy(neck, all * (1 - BODY_TURNS) * 0.4)
      // Whatever the pose does with the head: at 0 the eyes look into the camera, and they are level.
      const wanted = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), all).multiply(head.rest)
      head.bone.quaternion.copy(neck.getWorldQuaternion(new Quaternion()).invert().multiply(wanted))
      head.bone.updateWorldMatrix(true, true)
      const size = head.high * head.bone.getWorldScale(new Vector3()).y
      const middle = head.bone.getWorldPosition(new Vector3()).add(new Vector3(0, size / 2, 0))
      const tall = size / HEAD_HIGH / zoom
      const camera = new PerspectiveCamera(18, 5 / 7, 0.05, 60)
      const far = tall / 2 / Math.tan((camera.fov * Math.PI) / 360)
      const up = (tilt * Math.PI) / 180
      camera.position.set(middle.x, middle.y + Math.sin(up) * far, middle.z + Math.cos(up) * far)
      camera.lookAt(middle)
      // The picture is cut out lower than the camera looks, so that shoulders are on it.
      camera.setViewOffset(5, 7, 0, 7 * (0.5 - HEAD_AT), 5, 7)
      this.#shine(light, middle, size)
      // Drawn twice as large, so that single hairs stay smooth.
      renderer.setSize(wide * 2, high * 2, false)
      figure.seen?.((high * 2 * figure.height) / tall)
      await renderer.compileAsync(this.#scene, camera)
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
      this.#shine(null)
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

/** `high`: from the bone to the crown, in the measure of the bone. `rest`: how the bone is turned while the face looks straight ahead. */
interface Head { bone: Object3D; high: number; rest: Quaternion }
/** Null if there is no bone of that name, or nobody whom it moves. */
function headOf(figure: Object3D): Head | null {
  let found: Head | null = null
  figure.traverse((child) => {
    const { skeleton, geometry, name } = child as SkinnedMesh
    const at = skeleton?.bones.findIndex((it) => it.name === 'Head') ?? -1
    // Whoever is made of several meshes has one that is the body. Hair would make the head too high.
    if (at < 0 || (found && name !== 'body')) return
    geometry.computeBoundingBox()
    const { bindMatrix } = child as SkinnedMesh
    const top = geometry.boundingBox!.max.clone().setX(0).applyMatrix4(bindMatrix)
    const inverse = skeleton.boneInverses[at]!
    const [root, rest, large] = [new Vector3(), new Quaternion(), new Vector3()]
    new Matrix4().copy(inverse).invert().decompose(root, rest, large)
    found = { bone: skeleton.bones[at]!, high: (top.y - root.y) / large.y, rest }
  })
  return found
}
/** Turns a bone to the side, as seen from the ground, whatever its own axes are. */
function turnBy(bone: Object3D, angle: number): void {
  const above = bone.parent!.getWorldQuaternion(new Quaternion())
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), angle)
  bone.quaternion.premultiply(above.clone().invert().multiply(turn).multiply(above))
  bone.updateWorldMatrix(true, true)
}
