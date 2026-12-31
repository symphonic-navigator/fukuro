// A picture with a memory. Every picture is drawn a fraction of a pixel beside the last one, and what the ones before saw is carried along to where
// it is now. So edges hold still, and thin things such as grass and hair are seen in full, also when the scene is drawn small and enlarged.
// The memory itself is the one of three.js (TAAU). Here stands how things say where they were in the picture before.
import { BlendMode, CustomBlending, HalfFloatType, Matrix4, type Material, OneFactor, OneMinusSrcAlphaFactor, type Node, type NodeBuilder, type PerspectiveCamera, type RenderTarget } from 'three/webgpu'
import { Fn, modelWorldMatrix, mrt, output, positionWorld, rtt, step, uniform, vec2, vec4, velocity } from 'three/tsl'
import { BEFORE } from './land/sway.ts'
import TAAUNode from 'three/addons/tsl/display/TAAUNode.js'

type V2 = Node<'vec2'>
type V3 = Node<'vec3'>
type V4 = Node<'vec4'>
interface Memory {
  _reprojection: { velocityNode: V4; getHistoryUV(at: Node, texel: Node): Node; getPreviousDepth(at: Node, range: Node): Node<'float'> }
  setViewOffset(width: number, height: number): void
  clearViewOffset(): void
  getTextureNode(): V4
  dispose(): void
}
const Base = TAAUNode as unknown as new (beauty: Node, depth: Node, velocity: Node, camera: PerspectiveCamera) => Memory

/** The scene of the pass, which has to be told before anything is asked of it. Its colors are mixed in by `shaded`. */
export interface Picture { setMRT(it: unknown): unknown; getTexture(name: string): { type: number; internalFormat: string | null }; getTextureNode(name?: string): Node }

export class Steady {
  readonly #camera: PerspectiveCamera
  readonly #memory: Memory
  readonly #small: { renderTarget: RenderTarget; setSize(width: number, height: number): void; dispose(): void }
  readonly #now = uniform(new Matrix4())
  readonly #before = uniform(new Matrix4())
  #seen = false
  #on = false
  /** `shade` is what becomes of the colors before they are remembered. */
  constructor(picture: Picture, camera: PerspectiveCamera, shade: () => V3) {
    this.#camera = camera
    // What is solid takes the place of what lies behind it. What one looks through only adds to it.
    const over = Object.assign(new BlendMode(CustomBlending), { blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor })
    picture.setMRT((mrt({ output, velocity: this.#motion() }) as unknown as { setBlendMode(name: string, mode: BlendMode): unknown }).setBlendMode('velocity', over))
    const way = picture.getTexture('velocity')
    way.type = HalfFloatType
    way.internalFormat = null
    this.#small = rtt(vec4(shade(), 1) as never, 1, 1, { type: HalfFloatType, depthBuffer: false } as never) as never
    this.#memory = new Base(this.#small as never, picture.getTextureNode('depth'), picture.getTextureNode('velocity'), camera)
    // Thin bright things are held fast by the memory of three.js, so that they do not flicker. That is right for a rope, and wrong for what moves by
    // itself: grass, figures and flames would leave dots behind. An old depth out of reach says: do not hold it, but do remember it.
    const back = this.#memory._reprojection
    const { getHistoryUV, getPreviousDepth } = back
    let alive: Node<'float'> | undefined
    back.getHistoryUV = (at, texel) => {
      alive = (back.velocityNode as unknown as { load(texel: Node): V4 }).load(texel).z
      return getHistoryUV.call(back, at, texel)
    }
    back.getPreviousDepth = (at, range) => getPreviousDepth.call(back, at, range).add(step(0.01, alive as Node<'float'>).mul(4)) as unknown as Node<'float'>
    // The scene is drawn by hand, before the pipeline begins. So the pipeline must not move the camera, `begin` does.
    this.#memory.setViewOffset = this.#memory.clearViewOffset = () => {}
  }
  get picture(): V4 { return this.#memory as unknown as V4 }
  get texture(): V4 { return this.#memory.getTextureNode() }
  /** How far each point has come since the last picture, on the screen. The third number: it moves by itself. */
  #motion(): Node {
    return Fn((_: unknown, builder: NodeBuilder) => {
      const material = builder.material as Material & { positionNode?: Node | null }
      // What one looks through has no depth, so what lies behind it keeps its own way.
      if (material.transparent) return vec4(0, 0, 1, 0)
      const old = material.userData[BEFORE] as V3 | undefined
      let way: V2
      const alive = old !== undefined || (builder.object as { isSkinnedMesh?: boolean } | null)?.isSkinnedMesh === true
      if (material.positionNode) {
        // three.js does not know what a shader does with the corners. Without a word about it they stand still.
        const was = old ? (modelWorldMatrix.mul(vec4(old, 1)) as V4).xyz : positionWorld
        const [a, b] = [this.#now.mul(vec4(positionWorld, 1)), this.#before.mul(vec4(was as never, 1))].map((it) => (it as unknown as { toVarying(): V4 }).toVarying()) as [V4, V4]
        way = a.xy.div(a.w).sub(b.xy.div(b.w)) as V2
      } else way = vec2(velocity as never) as unknown as V2
      return vec4(way, alive ? 1 : 0, 1)
    })() as unknown as Node
  }
  /** Before the scene is drawn. `width` and `height`: how large it is drawn. */
  begin(width: number, height: number): void {
    const camera = this.#camera
    // A picture that was given up halfway has left the camera beside its place.
    if (this.#on) camera.updateProjectionMatrix()
    this.#on = true
    camera.updateMatrixWorld()
    this.#before.value.copy(this.#now.value)
    this.#now.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (!this.#seen) this.#before.value.copy(this.#now.value)
    this.#seen = true
    this.#small.setSize(width, height)
    TAAUNode.prototype.setViewOffset.call(this.#memory as never, width, height)
  }
  /** After the picture is finished. */
  end(): void {
    if (!this.#on) return
    this.#on = false
    TAAUNode.prototype.clearViewOffset.call(this.#memory as never)
  }
  dispose(): void {
    this.end()
    this.#memory.dispose()
    this.#small.dispose()
  }
}
