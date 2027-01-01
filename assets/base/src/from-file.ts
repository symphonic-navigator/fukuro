// A figure from a model file. Without the file, or until it has arrived, a figure built by code stands in.
import { modelFigure, readModel, speakWith, type Dress, type FigureAsset, type Look, type Model, type ModelInfo } from '@fukuro/render'
import type { Object3D } from 'three/webgpu'
import { FIGURES, heldWeapon } from './figures.ts'
import { TWO_HANDED } from './gear.ts'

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
export function figureFromFile({ id, name, info, here, bytes, standIn: standInId = 'figure.humanoid', sizeOf = (look) => Number(look['height'] ?? 1), holds, dress = () => ({}), face }: FigureFromFile): FigureAsset {
  const standIn = FIGURES.find((asset): asset is FigureAsset => asset.id === standInId && asset.group === 'figure')
  if (!standIn) throw new Error(`${id}: there is no figure "${standInId}" that could stand in`)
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
