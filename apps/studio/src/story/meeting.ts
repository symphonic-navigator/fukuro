// What the player reads when enemies come in sight, before the first blow, and at the moment in which a fight begins. Only words: who may do what is the business of the rules.
import { lightWhere, unawareOf, type RunDeps, type StoryWorld } from '@fukuro/crpg'
import { look, mainWeapon, profile, type GameState } from '@fukuro/rules'
import { listed } from './peril.ts'

/** Time stands still, and the player chooses. `sight`: enemies who know nothing yet. `strike`: who begins the fight, and at whom. */
export type Meeting = { do: 'sight'; foes: string[]; who: string } | { do: 'strike'; foes: string[]; who: string; at: string }
/** Why a fight has begun. */
export type How = 'noticed' | 'strike' | 'ambush' | 'talk' | 'story'
export interface Why {
  how: How
  /** Who began it, and whom it was about. Null: nobody in particular. */
  by: string | null
  whom: string | null
  title: string
  sub: string
  /** Who acts before the others, and why. */
  line: string
}
type Named = (id: string) => string

/** "Orc, Wolf (2) and Goblin". */
export function groupWords(ids: readonly string[], nameOf: Named, most = 3): string {
  const counted = new Map<string, number>()
  for (const id of ids) counted.set(nameOf(id), (counted.get(nameOf(id)) ?? 0) + 1)
  const names = [...counted].map(([name, n]) => (n > 1 ? `${name} (${n})` : name))
  return names.length > most ? `${names.slice(0, most - 1).join(', ')} and ${ids.length - [...counted.values()].slice(0, most - 1).reduce((a, b) => a + b, 0)} more` : listed(names)
}
/** Feet between two of them, as far as one would say it. */
export function feetBetween(world: Pick<StoryWorld, 'places'>, a: string, b: string): number {
  const [p, q] = [world.places[a], world.places[b]]
  return p && q ? Math.max(5, Math.round(Math.hypot(p.x - q.x, p.y - q.y)) * 5) : 0
}
const nearest = (world: StoryWorld, from: string, all: readonly string[]): string => all.reduce((a, b) => (feetBetween(world, from, b) < feetBetween(world, from, a) ? b : a))
const inLight = (world: StoryWorld, deps: RunDeps, id: string): string => ({ dark: ', in the dark', dim: ', in dim light', normal: '', bright: '' })[lightWhere(world, deps, id)] ?? ''

export function sightWords(world: StoryWorld, { foes, who }: Meeting, nameOf: Named): { title: string; lines: string[] } {
  const aware = foes.filter((id) => unawareOf(world, [id]).length === 0)
  const looking = foes.filter((id) => !aware.includes(id) && (world.eyes[id] ?? 0) > 0)
  const know = aware.length > 0 ? `${groupWords(aware, nameOf)} ${aware.length > 1 ? 'are' : 'is'} on guard` : looking.length > 0 ? `${groupWords(looking, nameOf)} ${looking.length > 1 ? 'are' : 'is'} looking your way` : foes.length > 1 ? 'They have not noticed you' : 'You have not been noticed'
  return { title: groupWords(foes, nameOf), lines: [know, `${feetBetween(world, who, nearest(world, who, foes))} feet away. Time stands still until you choose.`] }
}
/** What comes of it if `who` strikes first. */
export function strikeWords(world: StoryWorld, deps: RunDeps, { foes, who, at }: Extract<Meeting, { do: 'strike' }>, nameOf: Named): { title: string; lines: string[] } {
  const unaware = unawareOf(world, foes)
  const guard = foes.filter((id) => !unaware.includes(id))
  const feet = feetBetween(world, who, at)
  const { ranged, speed } = look(world.game, deps.content, (w) => ({ ranged: profile(w, who, mainWeapon(w, who)).ranged, speed: w.stat(who, 'speed').total }))
  // In the surprise round there is one standard action, and with it one charges as far as one walks.
  const reach = ranged ? 'With their weapon they can shoot from here.' : feet <= 10 ? 'Close enough to strike at once.' : feet - 5 <= speed ? 'Near enough to charge with that one action.' : `Too far for that one action: a charge reaches ${speed} feet.`
  return {
    title: unaware.length > 0 ? `${nameOf(who)} strikes first` : `${nameOf(who)} attacks`,
    lines: [`At ${nameOf(at)}, ${feet} feet away`, ...(unaware.length === 0 ? ['They are on their guard: the initiative decides who begins.'] : [unaware.length === foes.length ? 'They have noticed nothing: each of you has one action before they do.' : `${groupWords(unaware, nameOf)} ${unaware.length > 1 ? 'have' : 'has'} noticed nothing. ${groupWords(guard, nameOf)} ${guard.length > 1 ? 'are' : 'is'} on guard, and acts in the surprise round too.`, reach])],
  }
}

/** What is known of the beginning, before anything of it is put into words. */
export interface Began { how: How; by?: string | undefined; whom?: string | undefined; /** The name of the spell that began it. */ with?: string | undefined; /** Whom the party is up against. */ foes: readonly string[] }
export function whyWords(world: StoryWorld, deps: RunDeps, fought: GameState, { how, by, whom, with: spell, foes }: Began, nameOf: Named, begin: string): Why {
  const { surprise = false, unaware = [] } = fought.encounter ?? {}
  const [blind, ours] = [unaware.filter((id) => foes.includes(id)), unaware.filter((id) => !foes.includes(id))]
  const line = !surprise ? 'Nobody is surprised.'
    : ours.length > 0 ? 'You did not see it coming: they have one action before you.'
      : blind.length === foes.length ? 'They have noticed nothing: each of you has one action before they do.'
        : `${groupWords(blind, nameOf)} ${blind.length > 1 ? 'have' : 'has'} noticed nothing. Everybody else has one action before the first round.`
  const from = by && whom ? `${feetBetween(world, by, whom)} feet away${how === 'noticed' ? inLight(world, deps, whom) : ''}` : ''
  const [title, sub] = how === 'noticed' && by && whom ? [`${nameOf(by)} has seen ${nameOf(whom)}`, from]
    : how === 'ambush' ? ['An ambush!', by && whom ? `${nameOf(by)} jumps out, ${from}` : groupWords(foes, nameOf)]
      : how === 'strike' && by ? [spell ? `${nameOf(by)} casts ${spell}` : surprise ? `${nameOf(by)} strikes first` : `${nameOf(by)} attacks`, whom ? `At ${nameOf(whom)}, ${from}` : groupWords(foes, nameOf)]
        : [how === 'talk' ? 'No more talking' : begin, groupWords(foes, nameOf)]
  return { how, by: by ?? null, whom: whom ?? null, title, sub, line }
}
