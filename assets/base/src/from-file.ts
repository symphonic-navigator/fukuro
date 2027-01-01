// A figure from a model file. Without the file, or until it has arrived, a figure built by code stands in.
import { figureSkin, modelFigure, readGlb, readModel, serpentFigure, speakWith, type Dress, type FigureAsset, type Look, type Model, type ModelInfo } from '@fukuro/render'
import { Color, Mesh, type MeshStandardMaterial, type Object3D } from 'three/webgpu'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { FIGURES, heldWeapon, mimic } from './figures.ts'
import { TWO_HANDED } from './gear.ts'
import { partOf, skinned } from './prop-from-file.ts'

export interface FigureFromFile {
  id: string
  name: string
  /** What is in the file: clips, bones, height. */
  info: ModelInfo
  /** Whether the file is there. */
  here(): boolean
  bytes(): Promise<ArrayBuffer>
  /** The figure of the engine that stands in, "figure.humanoid" without it. */
  standIn?: string
  /** Reads from the look how big it is, 1 is the size of the model. */
  sizeOf?(look: Look): number
  /** What it always carries in its right hand, drawn by code: grip at the origin, pointing up (+y). Without it the weapon of the look. */
  holds?(look: Look): Object3D
  dress?(model: Model, look: Look): Dress
  /** Portraits show its face, and not all of the figure. Its head is the bone called "Head". */
  face?: boolean
}
const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null)

/** The model with other clips for some poses, if the look asks for them: `clips: { bite: lick }`. A name the model does not know changes nothing. */
export function posedAs(info: ModelInfo, look: Look): ModelInfo {
  const asked = Object.entries((look['clips'] ?? {}) as Record<string, string>).flatMap(([pose, name]) => { const use = info.more?.[name]; return use ? [[pose, use] as const] : [] })
  return asked.length === 0 ? info : { ...info, poses: { ...info.poses, ...Object.fromEntries(asked) } }
}
function standInFor(id: string, other: string): FigureAsset {
  const standIn = FIGURES.find((asset): asset is FigureAsset => asset.id === other && asset.group === 'figure')
  if (!standIn) throw new Error(`${id}: there is no figure "${other}" that could stand in`)
  return standIn
}
export interface SerpentFromFile extends Pick<FigureFromFile, 'id' | 'name' | 'here' | 'bytes' | 'standIn'> {
  /** How long it is from nose to tail, in units. Without it: three times the `size` of the look. */
  lengthOf?(look: Look): number
  /** What its skin is like on the whole. With it the look can say another color as `fur`: the skin turns toward it, and the pattern stays. */
  own?: string
}
/** A figure without legs from a model file: a body that lies straight, nose toward +z, with the bones `Head`, `Spine0`, `Spine1` and so on. It needs no clips. */
export function serpentFromFile({ id, name, here, bytes, standIn: other = 'figure.snake', lengthOf = (look) => Number(look['size'] ?? 0.5) * 3, own }: SerpentFromFile): FigureAsset {
  const standIn = standInFor(id, other)
  let body: Object3D | null = null
  let coming: Promise<void> | null = null
  const skins = new Map<string, Map<Mesh['material'], Mesh['material']>>()
  return {
    id, name, group: 'figure',
    loading() {
      if (body || !here()) return null
      return coming ??= bytes().then(readGlb).then(({ scene }) => { body = scene }).catch((error: unknown) => { coming = null; throw error })
    },
    build(look: Look) {
      if (!body) return standIn.build({ ...look, asset: standIn.id })
      const copy = clone(body)
      const fur = own ? text(look['fur']) ?? '' : ''
      const painted = skins.get(fur) ?? skins.set(fur, new Map()).get(fur)!
      copy.traverse((child) => {
        if (!(child instanceof Mesh)) return
        child.geometry.userData['shared'] = true
        const old = child.material as MeshStandardMaterial
        if (!painted.has(old)) {
          const other = old.clone()
          if (fur) { const [to, from] = [new Color(fur), new Color(own)]; other.color.setRGB(...(['r', 'g', 'b'] as const).map((it) => (to[it] / from[it]) ** 0.7) as [number, number, number]) }
          painted.set(old, figureSkin(other))
        }
        child.material = painted.get(old)!
      })
      return serpentFigure(copy, { length: lengthOf(look) })
    },
  }
}
export interface MimicFromFile extends Pick<FigureFromFile, 'id' | 'name' | 'here' | 'bytes'> {
  /** The name of the lid in the file, "lid" without it. */
  lid?: string
}
/** A mimic that wears the chest of a model file, the same file as the chest it poses as. The file is as large as `prop.chest`: 0.78 wide, 0.48 deep, the lid begins at 0.32. */
export function mimicFromFile({ id, name, here, bytes, lid = 'lid' }: MimicFromFile): FigureAsset {
  let chest: Object3D | null = null
  let coming: Promise<void> | null = null
  return {
    id, name, group: 'figure',
    loading() {
      if (chest || !here()) return null
      return coming ??= bytes().then(readGlb).then(({ scene }) => { partOf(scene, lid); chest = skinned(scene) }).catch((error: unknown) => { coming = null; throw error })
    },
    build(look: Look) {
      if (!chest) return mimic(look)
      const box = chest.clone()
      const top = partOf(box, lid)
      top.removeFromParent()
      return mimic(look, { box, lid: top })
    },
  }
}
export function figureFromFile({ id, name, info, here, bytes, standIn: standInId = 'figure.humanoid', sizeOf = (look) => Number(look['height'] ?? 1), holds, dress = () => ({}), face }: FigureFromFile): FigureAsset {
  const standIn = standInFor(id, standInId)
  let model: Model | null = null
  let coming: Promise<void> | null = null
  // One for each wish, because what is measured once is kept by it.
  const posed = new Map<string, ModelInfo>()
  const infoFor = (look: Look): ModelInfo => {
    if (!info.more || !look['clips']) return info
    const wish = JSON.stringify(look['clips'])
    return posed.get(wish) ?? posed.set(wish, posedAs(info, look)).get(wish)!
  }
  return {
    id, name, ...(face ? { face } : {}), group: 'figure',
    loading() {
      if (model || !here()) return null
      // One that did not come is asked for again by whoever needs it next.
      return coming ??= bytes().then((file) => readModel(file, info)).then((ready) => { model = ready }).catch((error: unknown) => { coming = null; throw error })
    },
    build(look: Look) {
      if (!model) return standIn.build({ ...look, asset: standIn.id })
      const kind = text(look['weapon'])
      const thing = holds ? holds(look) : kind ? heldWeapon(kind, text(look['weaponGlow']) ?? undefined) : null
      const figure = modelFigure({ ...model, info: infoFor(look) }, kind === 'bow' && !holds ? { left: thing } : { right: thing, both: kind !== null && TWO_HANDED.has(kind), stands: kind === 'staff' }, sizeOf(look), dress(model, look))
      // Whoever has the targets for it moves the lips.
      const speak = figure.speak ? null : speakWith(figure.object)
      return speak ? Object.assign(figure, { speak }) : figure
    },
  }
}
