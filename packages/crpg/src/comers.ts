// Who comes over the party at night: as strong as the place is dangerous, and at home in such a country. What the scene or a script says comes first.
import { addMonster, copyState, look, worthOfChallenge, worthOfCreature, type Content, type CreatureDef, type World } from '@fukuro/rules'
import { paramFaults, withDefaults, type Params, type ParamValues } from './params.ts'
import type { RunDeps } from './run.ts'
import type { Scene } from './scene.ts'
import { placeKinds, type PlaceKind } from './territories.ts'

/** More than so many come only if a script or a group of the scene says so. Every one of them has a turn. */
const MOST = 8
/** Roams everywhere, but leaves the country to those who are at home there. */
export const ANYWHERE = 'any'

/** What a script knows when it is asked who comes. */
export interface NightView {
  /** The challenge rating of the group that fits this place. Null: nobody has said it. */
  danger: number | null
  tags: readonly string[]
  /** The smallest territory the party sleeps in, and the camp it sleeps at. */
  territory: string | null
  camp: string | null
  /** Whom the engine would choose from: a kind of creature, and how many of them fit the danger. */
  fitting: readonly Band[]
  /** Throws one die, such as die(6). The only chance a script may use. */
  die(sides: number): number
  /** The rules, only to be read. */
  w: World
  with: ParamValues
}
export interface NightScript {
  name: string
  doc: string
  params: Params
  /** Definitions of creatures, one entry for each that comes. An empty list: nobody. Null: whoever would come anyway. */
  comers(view: NightView): readonly string[] | null
}
export interface Band { creature: string; count: number }

const word = (text: string): string => text.toLowerCase().replaceAll(' ', '-')
/** Everything a tag can mean for a creature: where it roams, and what it is, such as undead. */
const callsOf = ({ roams, type, subtypes, tags }: CreatureDef): string[] => [...roams, word(type), ...subtypes.map(word), ...tags]
const worthOf = (content: Content, { creature, count }: Band): number => count * worthOfChallenge(content.creature(creature).cr)
/** As many of them as the danger allows. Null: not even the smallest band of them fits. */
function bandOf({ id, cr, band: [least, most] }: CreatureDef, danger: number): Band | null {
  const worth = worthOfChallenge(cr)
  const count = worth > 0 ? Math.min(Math.floor(worthOfChallenge(danger) / worth), most, Math.max(MOST, least)) : 0
  return count >= least ? { creature: id, count } : null
}
/** The bands that could come to a place like this. Those that are worth less than half of its danger only if there is nothing stronger. */
export function bandsFor(content: Content, { danger, tags }: { danger: number | null; tags: readonly string[] }): Band[] {
  if (danger === null || danger <= 0 || tags.length === 0) return []
  const all = content.ofKind('creature')
  const fit = (some: readonly CreatureDef[]) => some.flatMap((it) => bandOf(it, danger) ?? [])
  const own = fit(all.filter((it) => callsOf(it).some((call) => tags.includes(call))))
  const bands = own.length > 0 ? own : fit(all.filter((it) => it.roams.includes(ANYWHERE)))
  const best = Math.max(...bands.map((it) => worthOf(content, it)))
  return bands.filter((it) => worthOf(content, it) >= Math.min(best, worthOfChallenge(danger) / 2))
}
/** Of these groups those that fit a danger best: the strongest that are not too strong, or else the weakest. */
export function groupsFor<T>(groups: readonly T[], worth: (group: T) => number, danger: number | null): T[] {
  if (danger === null || groups.length < 2) return [...groups]
  if (danger <= 0) return []
  const all = groups.map((group) => ({ group, worth: worth(group) }))
  const fit = all.filter((it) => it.worth <= worthOfChallenge(danger))
  const best = fit.length > 0 ? Math.max(...fit.map((it) => it.worth)) : Math.min(...all.map((it) => it.worth))
  return all.filter((it) => it.worth === best).map((it) => it.group)
}
/** What is wrong with the scripts a scene names for its nights. */
export function comersFaults(scene: Pick<Scene, 'comers' | 'territories'>, scripts: readonly NightScript[]): string[] {
  return [{ where: 'The scene', comers: scene.comers }, ...scene.territories.map((it) => ({ where: `Territory "${it.key}"`, comers: it.comers }))].flatMap(({ where, comers }) => {
    if (!comers) return []
    const script = scripts.find((it) => it.name === comers.script)
    return script ? paramFaults(where, script.params, comers.params) : [`${where}: there is no script "${comers.script}" that says who comes at night.${scripts.length > 0 ? ` There are: ${scripts.map((it) => it.name).join(', ')}.` : ' There are none yet.'}`]
  })
}
/** Asks one script. If it breaks, or names somebody nobody knows, it has said nothing, and somebody hears of it. */
export function askNight(script: NightScript, view: Omit<NightView, 'with'>, given: ParamValues, problem: (text: string) => void): readonly string[] | null {
  try {
    const said = script.comers({ ...view, with: withDefaults(script.params, given) })
    if (said === null || said === undefined) return null
    const strange = said.find((id) => !view.w.content.has(id) || !id.startsWith('creature.'))
    if (strange === undefined) return [...said]
    problem(`The script "${script.name}" lets "${strange}" come, which is no creature.`)
  } catch (error) {
    problem(`The script "${script.name}" failed: ${(error as Error).message}`)
  }
  return null
}

/** What is known about tonight. `gangs`: the creatures and groups the scene names, as they are now. */
export interface Tonight { place: PlaceKind; camp: string | null; gangs: readonly (readonly string[])[] }
type Known = Pick<RunDeps, 'content' | 'nights'>
const gangWorth = (w: World, gang: readonly string[]): number => gang.reduce((sum, id) => sum + worthOfCreature(w, id), 0)
/** Whether there is anybody who could come. A script may still say no. */
export function somebodyCould({ content }: Pick<Known, 'content'>, { place, gangs }: Tonight): boolean {
  return place.danger !== 0 && (place.comers !== null || gangs.length > 0 || bandsFor(content, place).length > 0)
}
/** Whether anybody at all could come somewhere in this scene without being named. */
export const somebodyRoams = (content: Content, scene: Scene): boolean => placeKinds(scene).some((place) => somebodyCould({ content }, { place, camp: null, gangs: [] }))
/** Chooses who comes, and makes those who are not in the world yet. In this order: a script, those the scene names, those who are at home in such a country. Nobody: an empty list. */
export function comeTonight(w: World, { content, nights = [] }: Known, { place, camp, gangs }: Tonight, taken: (id: string) => boolean, problem: (text: string) => void): string[] {
  const { danger, tags, territory, comers } = place
  if (danger === 0) return []
  const fitting = bandsFor(content, place)
  const make = (kinds: readonly string[]): string[] => kinds.map((kind, i) => {
    const { name } = content.creature(kind)
    const same = kinds.filter((it) => it === kind).length
    return addMonster(w, kind, { taken, ...(same > 1 ? { name: `${name} ${kinds.slice(0, i + 1).filter((it) => it === kind).length}` } : {}) })
  })
  if (comers) {
    const script = nights.find((it) => it.name === comers.script)
    if (!script) problem(`There is no script "${comers.script}" that says who comes at night.`)
    const copy = script && look(copyState(w.state), content, (it) => it)
    const said = script && copy ? askNight(script, { danger, tags, territory, camp, fitting, die: (sides) => w.die(sides), w: copy }, comers.params, problem) : null
    if (said) return make(said)
  }
  const named = groupsFor(gangs, (gang) => gangWorth(w, gang), danger)
  if (named.length > 0) return [...named[w.die(named.length) - 1]!]
  if (fitting.length === 0) return []
  const { creature, count } = fitting[w.die(fitting.length) - 1]!
  return make(Array.from({ length: count }, () => creature))
}
