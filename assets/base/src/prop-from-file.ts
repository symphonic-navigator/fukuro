// A thing from a model file: furniture, a statue, a house. Without the file a plain block of the same size stands there, so rules and tests do not notice.
import { Box3, BoxGeometry, Color, CylinderGeometry, Group, Mesh, MeshStandardNodeMaterial, type Material, type MeshStandardMaterial, type Object3D } from 'three/webgpu'
import { materialColor, smoothstep, texture, uniform, vec3 } from 'three/tsl'
import { dissolving, landGlow, readGlb, swinging, tinted, type Footprint, type LampInfo, type PropAsset, type SeatSpec } from '@fukuro/render'
import { paint } from './materials.ts'

export interface OpeningPart {
  /** The name of its node in the file. It turns around its own origin, so that has to lie in the hinge. */
  part: string
  /** "x" without it: from left to right, as the hinge of a lid. A door has "y". */
  axis?: 'x' | 'y' | 'z'
  /** How far it is turned when it is open. */
  degrees: number
}
export interface PropFromFile {
  /** Scenes name it, so it never changes. Begins with "prop.", "light." or "tree.". */
  id: string
  name: string
  /** What it is, what it is made of, and where it belongs: "furniture", "wood", "castle". */
  tags: readonly string[]
  /** How wide (along x), deep and high it is in the scene, in squares. `pnpm prop <file>` measures all three. */
  wide: number
  deep: number
  high: number
  /** Without it: the way, but not the view. What is higher than a person and as wide as a wall should block the sight. */
  blocks?: Footprint['blocks']
  /** It is in the way as a circle. `wide` is how far across. */
  round?: boolean
  /** So much at its edge is not in the way, in squares: eaves, twigs, a carpet. */
  edge?: number
  /** True: the file is as large as the thing and stands at the right height already, such as a house with its foundation in the ground. Without it, the model is made as high as `high` and put on its feet. */
  asIs?: boolean
  lamp?: LampInfo
  seats?: readonly SeatSpec[]
  /** How bright its picture of glowing places is, such as windows. 1 is as in the file. */
  glows?: number
  /** Half clear places in its picture glow in this color, such as windows with a lamp behind them. */
  windows?: string
  /** Parts that turn when it is opened, such as a lid or a door. */
  opens?: readonly OpeningPart[]
  /** What stands there without the file. */
  standIn?(): Object3D
}
/** Where the file is. */
export interface FileOfProp { /** Its name. */ file: string; here(): boolean; bytes(): Promise<ArrayBuffer> }

const GROUPS = { light: 'light', tree: 'tree' } as const
/** A material of a file as the stage wants it: it makes way, takes a color, and has a little of the light of the land. */
export function thingSkin(old: Material, glows = 1, windows?: string): MeshStandardNodeMaterial {
  const from = old as MeshStandardMaterial
  const material = new MeshStandardNodeMaterial({
    map: from.map, normalMap: from.normalMap, roughnessMap: from.roughnessMap, metalnessMap: from.metalnessMap, aoMap: from.aoMap, color: from.color, roughness: from.roughness, metalness: from.metalness, side: from.side, vertexColors: from.vertexColors, alphaTest: from.alphaTest,
  })
  const color = (materialColor as unknown as ReturnType<typeof vec3>).mul(tinted)
  material.colorNode = color
  const own = vec3(from.emissive?.r ?? 0, from.emissive?.g ?? 0, from.emissive?.b ?? 0).mul(glows)
  const lamp = windows && from.map ? texture(from.map).rgb.mul(uniform(new Color(windows)) as unknown as ReturnType<typeof vec3>).mul(smoothstep(0.95, 0.55, texture(from.map).a)).mul(3.5) : vec3(0)
  material.emissiveNode = (from.emissiveMap ? texture(from.emissiveMap).rgb.mul(own) : own).add(color.mul(landGlow).mul(0.5)).add(lamp)
  material.userData['shared'] = true
  return dissolving(material)
}
/** Makes it as high as it shall be, on its feet, or leaves it as it is. */
export function fitted(scene: Object3D, { high, asIs = false }: Pick<PropFromFile, 'high' | 'asIs'>): Object3D {
  const holder = new Group()
  holder.add(scene)
  if (asIs) return holder
  const box = new Box3().setFromObject(scene)
  const size = high / Math.max(1e-6, box.max.y - box.min.y)
  scene.scale.multiplyScalar(size)
  scene.position.multiplyScalar(size).setY(scene.position.y - box.min.y * size)
  return holder
}
/** The part of a file with this name. */
export function partOf(scene: Object3D, name: string): Object3D {
  const part = scene.getObjectByName(name)
  if (part) return part
  const names: string[] = []
  scene.traverse((it) => { if (it.name) names.push(it.name) })
  throw new Error(`there is no part "${name}" in the file, only ${names.join(', ') || 'parts without a name'}`)
}
/** Gives everything in a file the skin of a thing. Shapes and materials are shared by all copies. */
export function skinned(scene: Object3D, glows?: number, windows?: string): Object3D {
  const made = new Map<Material, Material>()
  scene.traverse((it) => {
    if (!(it instanceof Mesh)) return
    it.geometry.userData['shared'] = true
    const old = it.material as Material
    it.material = made.get(old) ?? made.set(old, thingSkin(old, glows, windows)).get(old)!
  })
  return scene
}
export function propFromFile({ id, name, tags, wide, deep, high, blocks = 'movement', round, edge = 0, asIs, lamp, seats, glows, windows, opens, standIn, file, here, bytes }: PropFromFile & FileOfProp): PropAsset {
  const [x, y] = [Math.max(0.05, wide / 2 - edge), Math.max(0.05, deep / 2 - edge)]
  let model: Object3D | null = null
  let coming: Promise<void> | null = null
  const block = () => {
    const stuff = paint('#8a7f70', { rough: 0.95, noise: 0.3, scale: 5 })
    return new Group().add(new Mesh((round ? new CylinderGeometry(wide / 2, wide / 2, high, 20) : new BoxGeometry(wide, high, deep)).translate(0, high / 2, 0), stuff))
  }
  return {
    id, name, tags, group: GROUPS[id.slice(0, id.indexOf('.')) as keyof typeof GROUPS] ?? 'prop', height: high, tints: true,
    footprint: { blocks, x, y, ...(round ? { round } : {}) }, ...(lamp ? { lamp } : {}), ...(seats ? { seats } : {}),
    from: () => (here() ? JSON.stringify([file, high, asIs, glows, windows, opens]) : ''),
    missing: () => !here(),
    loading() {
      if (model || !here()) return null
      // One that did not come is asked for again by whoever needs it next.
      return coming ??= bytes().then(readGlb).then(({ scene }) => {
        for (const { part, axis = 'x', degrees } of opens ?? []) swinging(partOf(scene, part), axis, degrees)
        model = fitted(skinned(scene, glows, windows), { high, ...(asIs ? { asIs } : {}) })
      }).catch((error: unknown) => { coming = null; throw error })
    },
    // Shapes and materials are shared by all that stand there.
    build: () => (model ? model.clone() : standIn ? standIn() : block()),
  }
}
