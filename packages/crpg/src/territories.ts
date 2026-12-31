// Parts of a country that have a name, a danger and tags: "the old wood", as dangerous as a fight of challenge rating 3, with forest in it.
// Whoever wants to know what a place is like asks here. (A "region" is something else: a scene that lies inside of another one.)
import { z } from 'zod'
import { ShapeSchema } from './music.ts'
import { NightRulesSchema } from './night-rules.ts'
import { ParamValuesSchema } from './params.ts'
import type { Scene } from './scene.ts'
import { inTrigger } from './triggers.ts'

const Pair = z.tuple([z.number(), z.number()])
/** How dangerous it is: the challenge rating of a whole group that comes over the party. 0: nobody comes. */
export const DangerSchema = z.number().min(0).max(40)
export const TagSchema = z.string().regex(/^[a-z0-9-]+$/, 'only small letters, digits and hyphens')
/** A script that says who comes at night, with its params: defineScript({ at: 'night' }). */
export const ComersSchema = z.strictObject({ script: z.string(), params: ParamValuesSchema })
export type Comers = z.infer<typeof ComersSchema>
/** It is as large as its shapes, its marked squares and its outline together, on all floors. Where several lie on top of each other the smallest one counts, and what it does not say it takes from the next larger one. */
export const TerritorySchema = z.strictObject({
  key: z.string().min(1),
  /** For whoever builds the scene. */
  name: z.string().optional(),
  /** Rectangles and discs. `at` is the middle. */
  shapes: z.array(ShapeSchema).default([]),
  /** Single squares, as "x,y". */
  squares: z.array(z.string().regex(/^\d+,\d+$/)).default([]),
  /** The corners of a polygon, one after the other. */
  outline: z.array(Pair).default([]),
  /** The challenge rating of the groups that come at night. Without it that of what lies around it. */
  danger: DangerSchema.optional(),
  /** What kind of country it is, such as "forest". Creatures that say they roam there may come at night, and scripts can ask for it. */
  tags: z.array(TagSchema).optional(),
  /** A script that says who comes at night. */
  comers: ComersSchema.optional(),
  /** What a night is like here: the risk, what there is to eat, what it gives. Over everything the game and the scene say. */
  nights: NightRulesSchema.optional(),
})
export type Territory = z.infer<typeof TerritorySchema>

export interface PlaceKind {
  danger: number | null
  /** Who has said how dangerous it is. "beside": nobody has, and it is the lowest danger of what adjoins. Null: nobody has said anything far and wide. */
  from: 'territory' | 'scene' | 'beside' | null
  /** The smallest territory there. */
  territory: string | null
  tags: readonly string[]
  comers: Comers | null
}
/** Squares side by side for which nobody has said how dangerous they are. */
export interface Gap {
  /** The territory that does not say it. Null: there is none. */
  territory: string | null
  squares: string[]
  /** What counts there in the game: the lowest danger of what adjoins. */
  danger: number | null
}
interface Survey { /** For every square, row by row. */ kinds: PlaceKind[]; /** The territories there, the smallest first. */ covered: Territory[][]; gaps: Gap[] }

export const inTerritory = (it: Territory, x: number, y: number): boolean => inTrigger(it, { x, y })

const surveys = new WeakMap<Scene, Survey>()
function survey(scene: Scene): Survey {
  const old = surveys.get(scene)
  if (old) return old
  const [width, height] = scene.size
  const count = width * height
  const covered: Territory[][] = Array.from({ length: count }, () => [])
  const sized = scene.territories.map((it) => ({ it, on: Array.from({ length: count }, (_, i) => i).filter((i) => inTerritory(it, (i % width) + 0.5, Math.floor(i / width) + 0.5)) }))
  for (const { it, on } of sized.sort((a, b) => a.on.length - b.on.length)) for (const i of on) covered[i]!.push(it)
  const kinds = covered.map((all): PlaceKind => {
    const said = all.find((it) => it.danger !== undefined)?.danger
    return { danger: said ?? scene.danger ?? null, from: said !== undefined ? 'territory' : scene.danger !== undefined ? 'scene' : null, territory: all[0]?.key ?? null, tags: all.find((it) => it.tags !== undefined)?.tags ?? scene.tags, comers: all.find((it) => it.comers !== undefined)?.comers ?? scene.comers ?? null }
  })

  // Squares side by side of which nobody has said anything belong together, as long as they lie in the same territory.
  const beside = (i: number): number[] => [...(i % width > 0 ? [i - 1] : []), ...(i % width < width - 1 ? [i + 1] : []), ...(i >= width ? [i - width] : []), ...(i < count - width ? [i + width] : [])]
  const part = new Int32Array(count).fill(-1)
  const parts: { territory: string | null; on: number[]; next: Set<number>; danger: number | null }[] = []
  for (let first = 0; first < count; first++) {
    if (kinds[first]!.from !== null || part[first] !== -1) continue
    const { territory } = kinds[first]!
    const on = [first]
    part[first] = parts.length
    for (let n = 0; n < on.length; n++) for (const i of beside(on[n]!)) if (part[i] === -1 && kinds[i]!.from === null && kinds[i]!.territory === territory) { part[i] = parts.length; on.push(i) }
    parts.push({ territory, on, next: new Set(), danger: null })
  }
  const lowest = (all: readonly number[]) => (all.length > 0 ? Math.min(...all) : null)
  for (const [n, it] of parts.entries()) {
    const around = new Set<number>()
    for (const i of it.on) for (const j of beside(i)) {
      if (kinds[j]!.from !== null) around.add(kinds[j]!.danger!)
      else if (part[j] !== n) it.next.add(part[j]!)
    }
    it.danger = lowest([...around])
  }
  // Where nothing beside it says anything, the next one further out does.
  for (let open = parts.filter((it) => it.danger === null); open.length > 0;) {
    const found = open.flatMap((it) => { const danger = lowest([...it.next].flatMap((n) => parts[n]!.danger ?? [])); return danger === null ? [] : [{ it, danger }] })
    if (found.length === 0) break
    for (const { it, danger } of found) it.danger = danger
    open = open.filter((it) => it.danger === null)
  }
  for (const it of parts) if (it.danger !== null) for (const i of it.on) kinds[i] = { ...kinds[i]!, danger: it.danger, from: 'beside' }
  const made = { kinds, covered, gaps: parts.map(({ territory, on, danger }) => ({ territory, danger, squares: on.map((i) => `${i % width},${Math.floor(i / width)}`) })) }
  surveys.set(scene, made)
  return made
}

/** Whoever stands beyond the edge of the scene is at the edge. */
function squareIn({ size: [width, height] }: Scene, { x, y }: { x: number; y: number }): number {
  const on = (at: number, size: number) => Math.max(0, Math.min(size - 1, Math.floor(at)))
  return on(y, height) * width + on(x, width)
}
/** What a place of the scene is like. */
export const placeKind = (scene: Scene, at: { x: number; y: number }): PlaceKind => survey(scene).kinds[squareIn(scene, at)]!
/** The territories a place lies in, the smallest first. */
export const territoriesAt = (scene: Scene, at: { x: number; y: number }): readonly Territory[] => survey(scene).covered[squareIn(scene, at)]!
/** Every kind of place there is in a scene, once. */
export const placeKinds = (scene: Scene): PlaceKind[] => [...new Map(survey(scene).kinds.map((it) => [JSON.stringify([it.danger, it.tags, it.comers]), it])).values()]
/** Does this scene say anywhere how dangerous it is? */
export const saysDanger = (scene: Pick<Scene, 'danger' | 'territories'>): boolean => scene.danger !== undefined || scene.territories.some((it) => it.danger !== undefined)
/** Where nobody has said how dangerous it is. */
export const dangerGaps = (scene: Scene): readonly Gap[] => survey(scene).gaps

/** What is wrong with the territories themselves, as sentences. */
export function territoryFaults(territories: readonly Territory[]): string[] {
  const faults: string[] = []
  const seen = new Set<string>()
  for (const { key, shapes, squares, outline } of territories) {
    if (seen.has(key)) faults.push(`Two territories have the key "${key}". Nobody would know which one is meant.`)
    seen.add(key)
    if (outline.length > 0 && outline.length < 3) faults.push(`Territory "${key}": an outline needs at least three corners.`)
    if (shapes.length + squares.length + outline.length === 0) faults.push(`Territory "${key}" covers nothing. Give it "shapes", "squares" or an "outline".`)
  }
  return faults
}
