// FSR 1 in two passes instead of three. The one in three.js sharpens into a picture of its own and copies that to the screen; here the
// sharpening is the last step itself. And the pictures between hold finished colors, for which 8 bits a channel are enough.
import { QuadMesh, RendererUtils, RenderTarget, UnsignedByteType, Vector2, type Node, type NodeMaterial, type Renderer } from 'three/webgpu'
import { nodeObject, rtt } from 'three/tsl'
import FSR1Node from 'three/addons/tsl/display/FSR1Node.js'

/** What the node of three.js keeps to itself. */
interface Inside { _easuRT: RenderTarget; _rcasRT: RenderTarget; _easuMaterial: NodeMaterial | null; _rcasMaterial: NodeMaterial | null; setup(builder: unknown): Node; dispose(): void }
const Base = FSR1Node as unknown as new (picture: Node, sharpness: number, denoise: boolean) => Inside
const size = new Vector2()
let quad: QuadMesh | null = null
let before: unknown

class Upscale extends Base {
  static get type(): string { return 'FukuroUpscale' }
  constructor(picture: Node, sharpness: number) {
    super(picture, sharpness, false)
    this._easuRT.texture.type = UnsignedByteType
  }
  updateBefore({ renderer }: { renderer: Renderer }): void {
    const kept = RendererUtils as unknown as { resetRendererState(renderer: Renderer, state: unknown): unknown; restoreRendererState(renderer: Renderer, state: unknown): void }
    before = kept.resetRendererState(renderer, before)
    renderer.getDrawingBufferSize(size)
    this._easuRT.setSize(size.x, size.y)
    renderer.setRenderTarget(this._easuRT)
    quad ??= new QuadMesh(this._easuMaterial!)
    quad.material = this._easuMaterial!
    quad.name = 'Upscale'
    ;(quad as unknown as { render(renderer: Renderer): void }).render(renderer)
    kept.restoreRendererState(renderer, before)
  }
  override setup(builder: unknown): Node {
    super.setup(builder)
    return this._rcasMaterial!.fragmentNode as Node
  }
}
export interface Small { setSize(width: number, height: number): void; dispose(): void }
/** Draws `picture` small and enlarges it with sharp edges. `picture` has to hold finished colors, from 0 to 1. */
export function upscale(picture: Node<'vec4'>, sharpness: number): { node: Node<'vec4'>; small: Small; dispose(): void } {
  const small = rtt(picture as never, 1, 1, { type: UnsignedByteType, depthBuffer: false } as never)
  const node = nodeObject(new Upscale(small as unknown as Node, sharpness) as never) as unknown as Node<'vec4'>
  return { node, small: small as unknown as Small, dispose: () => { (node as unknown as Inside).dispose(); (small as unknown as Small).dispose() } }
}
