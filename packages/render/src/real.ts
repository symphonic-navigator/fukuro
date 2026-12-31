// Figures made like photographs: light that goes into skin and comes out again beside it, and nothing that helps them stand out.
import { clamp, float, max, normalView, normalWorld, vec3 } from 'three/tsl'
import { MeshPhysicalNodeMaterial, PhysicalLightingModel, type Node, type NodeBuilder } from 'three/webgpu'
import { landGlow, landGlowFrom } from './shared.ts'

/** How far around a corner light gets in skin, by color. Red goes farthest, so the edge of a shadow on a face is warm. */
export const REACH: readonly [number, number, number] = [0.36, 0.13, 0.07]
/** How bright a place is by the angle to the light: `cos` is 1 where it looks at the light and 0 where it looks along. For one color, as the shader does it.
 *  All of it together is as much light as without skin, or faces would shine. */
export const softened = (cos: number, reach: number): number => Math.max(0, cos + reach) / (1 + reach) ** 2

type Direct = { lightDirection: Node<'vec3'>; lightColor: Node<'vec3'>; reflectedLight: { directDiffuse: Node<'vec3'> & { addAssign(add: unknown): void } } }
class SkinLight extends PhysicalLightingModel {
  readonly #skin: Node<'float'>
  readonly #color: Node<'vec3'>
  constructor(skin: Node<'float'>, color: Node<'vec3'>) { super(); this.#skin = skin; this.#color = color }
  override direct(input: never, builder: NodeBuilder): void {
    super.direct(input, builder as never)
    const { lightDirection, lightColor, reflectedLight } = input as unknown as Direct
    const cos = normalView.dot(lightDirection)
    const reach = vec3(...REACH)
    const soft = max(vec3(cos).add(reach), 0).div(reach.add(1).mul(reach.add(1)))
    // Only the difference to what is there already. It may be less light: what goes around the corner is missing in the middle.
    reflectedLight.directDiffuse.addAssign(soft.sub(clamp(cos, 0, 1)).mul(this.#skin).mul(lightColor).mul(this.#color).mul(1 / Math.PI))
  }
}
/** The material of somebody made like a photograph. `skin`: 1 where there is skin. */
export class RealMaterial extends MeshPhysicalNodeMaterial {
  skin: Node<'float'> = float(0)
  plain: Node<'vec3'> = vec3(1)
  override setupLightingModel(): PhysicalLightingModel { return new SkinLight(this.skin, this.plain) }
}
/** The light of the landscape alone, without the bright edge that `figureGlow` gives. */
export const landLight = (color: Node<'vec3'>): Node<'vec3'> => color.mul(landGlow).mul(max(normalWorld.dot(landGlowFrom), 0).mul(0.8).add(0.2))
