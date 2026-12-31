// What the player reads when enemies come in sight, before the first blow, and at the moment in which a fight begins. Only words: who may do what is the business of the rules.
import { broughtAlong, lightWhere, unawareOf, type RunDeps, type StoryWorld } from '@fukuro/crpg'
import { look, mainWeapon, profile, type GameState } from '@fukuro/rules'
import { listed } from './peril.ts'

/** Time stands still, and the player chooses. `sight`: enemies who know nothing yet. `strike`: who begins the fight, and at whom. */
export type Meeting = { do: 'sight'; foes: string[]; who: string } | { do: 'strike'; foes: string[]; who: string; at: string }
/** So many skills stand beside each other on the plate. */
export const WAYS_IN_ROW = 3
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

/** "Orc, Wolf (2) and Goblin". Numbers that only tell the same ones apart are left out: "Imp 3" and "Imp 4" are "Imp (2)". */
export function groupWords(ids: readonly string[], nameOf: Named, most = 3): string {
  const counted = new Map<string, number>()
  const kinds = ids.map((id) => nameOf(id).replace(/ \d+$/, ''))
  ids.forEach((id, i) => { const name = kinds.filter((k) => k === kinds[i]).length > 1 ? kinds[i]! : nameOf(id); counted.set(name, (counted.get(name) ?? 0) + 1) })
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

/** Those of their groups who are not in sight. They are in the fight all the same, so the player hears of them before. */
const restWords = (rest: readonly string[], foes: readonly string[]): string[] => (rest.length === 0 ? [] : [`${rest.length} more ${rest.length > 1 ? 'belong' : 'belongs'} to ${foes.length > 1 ? 'them' : 'it'}. If one fights, all do.`])
export function sightWords(world: StoryWorld, deps: RunDeps, { foes, who }: Meeting, nameOf: Named): { title: string; lines: string[] } {
  const aware = foes.filter((id) => unawareOf(world, [id]).length === 0)
  const looking = foes.filter((id) => !aware.includes(id) && (world.eyes[id] ?? 0) > 0)
  const know = aware.length > 0 ? `${groupWords(aware, nameOf)} ${aware.length > 1 ? 'are' : 'is'} on guard` : looking.length > 0 ? `${groupWords(looking, nameOf)} ${looking.length > 1 ? 'are' : 'is'} looking your way` : foes.length > 1 ? 'They have not noticed you' : 'You have not been noticed'
  return { title: groupWords(foes, nameOf), lines: [know, ...restWords(broughtAlong(world, deps, foes), foes), `${feetBetween(world, who, nearest(world, who, foes))} feet away. Time stands still until you choose.`] }
}
/** Whether the one action of the surprise round is enough for a blow. With it one charges as far as one walks. */
export function reachWords(world: StoryWorld, deps: RunDeps, who: string, at: string): string {
  const feet = feetBetween(world, who, at)
  const { ranged, speed } = look(world.game, deps.content, (w) => ({ ranged: profile(w, who, mainWeapon(w, who)).ranged, speed: w.stat(who, 'speed').total }))
  return ranged ? 'With their weapon they can shoot from here.' : feet <= 10 ? 'Close enough to strike at once.' : feet - 5 <= speed ? 'Near enough to charge with that one action.' : `Too far for that one action: a charge reaches ${speed} feet.`
}
/** Everybody who would be in it, and has noticed nothing. With somebody like that the fight begins with a round of surprise: one action for each. */
export const surprises = (world: StoryWorld, deps: RunDeps, foes: readonly string[]): boolean => unawareOf(world, [...foes, ...broughtAlong(world, deps, foes)]).length > 0
/** What comes of it if `who` strikes first. `plan`: what they can do. */
export function strikeWords(world: StoryWorld, deps: RunDeps, { foes, who, at }: Extract<Meeting, { do: 'strike' }>, nameOf: Named, plan: { way: unknown; noCharge: string | null; waits: readonly string[]; others: readonly string[] } | null = null): { title: string; lines: string[] } {
  const rest = broughtAlong(world, deps, foes)
  const all = [...foes, ...rest]
  const unaware = unawareOf(world, all)
  const guard = all.filter((id) => !unaware.includes(id))
  const feet = feetBetween(world, who, at)
  return {
    title: unaware.length > 0 ? `${nameOf(who)} strikes first` : `${nameOf(who)} attacks`,
    lines: [`At ${nameOf(at)}, ${feet} feet away`, ...restWords(rest, foes), ...(unaware.length === 0 ? ['They are on their guard: the initiative decides who begins.'] : [unaware.length === all.length ? 'They have noticed nothing: each of you has one action before they do.' : `${groupWords(unaware, nameOf)} ${unaware.length > 1 ? 'have' : 'has'} noticed nothing. ${groupWords(guard, nameOf)} ${guard.length > 1 ? 'are' : 'is'} on guard, and acts in the surprise round too.`]), ...(plan && !plan.way ? [`${nameOf(who)} can do nothing to ${nameOf(at)} from here${unaware.length > 0 ? ' with that one action' : ''}.${plan.others.length > 0 ? ` ${listed(plan.others.map(nameOf))} can.` : ''}`] : []), ...(plan && plan.waits.length > 0 ? [`Needs a whole turn, so not before the next one: ${listed(plan.waits)}.`] : []), ...(plan?.noCharge ? [`No charge: ${plan.noCharge}.`] : [])],
  }
}

/** What is known of the beginning, before anything of it is put into words. */
export interface Began { how: How; by?: string | undefined; whom?: string | undefined; /** The name of the spell that began it. */ with?: string | undefined; /** The thing they had posed as until now, such as "Chest". */ posed?: string | undefined; /** Whom the party is up against. */ foes: readonly string[] }
export function whyWords(world: StoryWorld, deps: RunDeps, fought: GameState, { how, by, whom, with: spell, posed, foes }: Began, nameOf: Named, begin: string): Why {
  const { surprise = false, unaware = [] } = fought.encounter ?? {}
  const [blind, ours] = [unaware.filter((id) => foes.includes(id)), unaware.filter((id) => !foes.includes(id))]
  const line = !surprise ? 'Nobody is surprised.'
    : ours.length > 0 ? 'You did not see it coming: they have one action before you.'
      : blind.length === foes.length ? 'They have noticed nothing: each of you has one action before they do.'
        : `${groupWords(blind, nameOf)} ${blind.length > 1 ? 'have' : 'has'} noticed nothing. Everybody else has one action before the first round.`
  const from = by && whom ? `${feetBetween(world, by, whom)} feet away${how === 'noticed' ? inLight(world, deps, whom) : ''}` : ''
  const against = foes.length > 1 ? `Against ${groupWords(foes, nameOf)}` : ''
  const [title, near] = how === 'noticed' && by && whom ? [`${nameOf(by)} has seen ${nameOf(whom)}`, from]
    : how === 'ambush' ? ['An ambush!', by && whom ? posed ? `That was no ${posed.toLowerCase()}` : `${nameOf(by)} jumps out, ${from}` : groupWords(foes, nameOf)]
      : how === 'strike' && by ? [spell ? `${nameOf(by)} casts ${spell}` : surprise ? `${nameOf(by)} strikes first` : `${nameOf(by)} attacks`, whom ? `At ${nameOf(whom)}, ${from}` : groupWords(foes, nameOf)]
        : [how === 'talk' ? 'No more talking' : begin, groupWords(foes, nameOf)]
  return { how, by: by ?? null, whom: whom ?? null, title, sub: from && against && near !== groupWords(foes, nameOf) ? `${near}. ${against}` : near, line }
}
