// Which shows a scene names, and when they run. What a show is, only code of the game knows: `@fukuro/game`.
import { z } from 'zod'
import { paramFaults, ParamValuesSchema, type Params } from './params.ts'

/** What the party does: walk around, fight, talk. */
export const SHOW_MODES = ['calm', 'fight', 'talk'] as const
export type ShowMode = (typeof SHOW_MODES)[number]
export const SceneShowSchema = z.strictObject({
  /** The name of the show. */
  show: z.string(),
  /** Only then. Without it: always. */
  during: z.enum(SHOW_MODES).optional(),
  /** Only while a state of the story has this value. */
  when: z.strictObject({ state: z.string(), is: z.union([z.boolean(), z.number(), z.string()]).default(true) }).optional(),
  /** Only while the leader of the party is in this area, by its key in `music-areas`. */
  area: z.string().optional(),
  /** What the show wants to know. */
  with: ParamValuesSchema,
})
export type SceneShow = z.infer<typeof SceneShowSchema>

/** Whether a show of a scene runs. It follows from the state alone, so a loaded game shows the same. `areas`: those the leader is in. */
export const isOn = ({ during, when, area }: SceneShow, mode: ShowMode, valueOf: (state: string) => unknown, areas: readonly string[] = []): boolean =>
  (area === undefined || areas.includes(area)) && (during === undefined || during === mode) && (when === undefined || valueOf(when.state) === when.is)

/** Mistakes in the shows and the look of a scene, as sentences. */
export function showFaults(scene: { shows: readonly SceneShow[]; look?: string | undefined; creatures: readonly { key: string }[]; 'music-areas'?: readonly { key: string }[] }, known: { shows: readonly { name: string; params?: Params | undefined }[]; looks: readonly { name: string }[] }): string[] {
  const among = (names: string[]) => (names.length > 0 ? ` There are: ${names.join(', ')}.` : ' There are none.')
  const areas = (scene['music-areas'] ?? []).map((it) => it.key)
  return [
    ...(scene.look === undefined || known.looks.some((look) => look.name === scene.look) ? [] : [`look: there is no look "${scene.look}".${among(known.looks.map((look) => look.name))}`]),
    ...scene.shows.flatMap(({ show, area }) => (area === undefined || areas.includes(area) ? [] : [`shows: "${show}" runs in the area "${area}", which is not in "music-areas".${among(areas)}`])),
    ...scene.shows.flatMap(({ show: name, with: given }) => {
      const show = known.shows.find((it) => it.name === name)
      return show ? paramFaults(`shows: "${name}"`, show.params ?? {}, given, scene.creatures.map((c) => c.key)) : [`shows: there is no show "${name}".${among(known.shows.map((it) => it.name))}`]
    }),
  ]
}
