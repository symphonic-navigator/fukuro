// Nights and companions: where the party can rest, who comes along and who stays at home. A scene says where, with its camps.
import { BAG, change, look, removeItem, type Ability, type Content, type GameState } from '@fukuro/rules'
import type { Host } from '@fukuro/story'
import type { Location } from '@fukuro/world'
import { inTouch } from './brawl.ts'
import { lastingOn, SCORES } from './lasting.ts'
import { locationIn, standIn } from './ground.ts'
import { isHidden, settingsOf, watchers } from './meet.ts'
import { activeParty, isFull, sleepers, staysHome } from './party.ts'
import { facingTo, freePlace, marching, type Place, type RunDeps } from './run.ts'
import { groupOf } from './march.ts'
import type { Scene, SceneCamp, Whereabouts } from './scene.ts'
import { entryOf } from './sides.ts'
import { afterNightHere, suppliesOf, type NightHere } from './nights.ts'
import { howLong } from './control.ts'
import { NIGHT, type StoryWorld } from './story.ts'
import { isElsewhere } from './elsewhere.ts'

export const homeCamp = (scene: Scene): SceneCamp | null => scene.camps.find((c) => c.home) ?? scene.camps[0] ?? null
/** The camp a place belongs to. */
export function campAt({ scene, ground }: Pick<RunDeps, 'scene' | 'ground'>, place: Place | undefined): SceneCamp | null {
  if (!place) return null
  const near = scene.camps.flatMap((camp) => {
    const at = locationIn(ground, camp)
    const feet = Math.hypot(at.x - place.x, at.y - place.y) * 5
    return feet <= camp.radius && Math.abs(ground.heightAt(at) - place.height) <= 8 ? [{ camp, feet }] : []
  })
  return near.sort((a, b) => a.feet - b.feet)[0]?.camp ?? null
}
/** The camp the party is at: its leader decides. */
export const campOf = (world: StoryWorld, deps: RunDeps): SceneCamp | null => campAt(deps, world.places[marching(world, deps.content)[0] ?? ''])

/** How close somebody without a camp has to be to sit down with the party, in feet. */
const FIRESIDE = 30
/** Is this creature with the party when it rests: comes along, is at the same camp, or stands close by? */
export function isBeside(world: StoryWorld, deps: RunDeps, id: string): boolean {
  if (world.game.creatures[id]?.dead) return false
  const party = marching(world, deps.content)
  if (party[0] !== undefined && groupOf(world, deps.content, party[0]).includes(id)) return true
  const [at, leader] = [world.places[id], world.places[party[0] ?? '']]
  // Whoever of the party lies on the ground tells nobody anything.
  if (!at || !leader || (activeParty(world.game).includes(id) && !party.includes(id))) return false
  const camp = campAt(deps, leader)
  return (camp !== null && campAt(deps, at) === camp) || (Math.hypot(at.x - leader.x, at.y - leader.y) * 5 <= FIRESIDE && Math.abs(at.height - leader.height) <= 8)
}

const allowed = (deps: RunDeps, what: 'rest' | 'swap'): Whereabouts => deps.scene[what] ?? settingsOf(deps)[what]
/** Is somebody around who would not let them sleep? */
function disturbed(world: StoryWorld, deps: RunDeps): boolean {
  const { calm } = settingsOf(deps)
  const heroes = marching(world, deps.content)
  return watchers(world, deps).some((id) => {
    const at = world.places[id]!
    // Whoever lies in wait gives nothing away.
    return !isHidden(world, deps, id) && heroes.some((h) => { const p = world.places[h]!; return Math.hypot(p.x - at.x, p.y - at.y) * 5 <= calm }) && inTouch(world, deps, id)
  })
}
const campNames = (scene: Scene): string => scene.camps.map((c) => c.name).join(' or ')

/** Why the party cannot lie down here and now, or null. */
export function whyNoRest(world: StoryWorld, deps: RunDeps): string | null {
  if (world.game.encounter) return 'not during a fight'
  if (marching(world, deps.content).length === 0) return 'nobody is on their feet'
  const where = allowed(deps, 'rest')
  if (where === 'nowhere') return 'nobody can sleep here'
  if (where === 'camps' && !campOf(world, deps)) return deps.scene.camps.length > 0 ? `only at a camp: ${campNames(deps.scene)}` : 'nobody can sleep here'
  return disturbed(world, deps) ? 'enemies are too close' : null
}
/** After a night: everybody is on their feet, and nobody is on the way to anywhere. The night itself is the effect "rest" of the story. */
export const morning = (world: StoryWorld): StoryWorld => ({ ...world, walks: Object.fromEntries(Object.entries(world.walks).filter(([id]) => world.errands[id])), sneaking: [], rolls: {}, rounds: null })

// ---- what they eat ----

/** What there is to eat tonight, and who gets it. */
export interface Supper {
  /** The item. */
  item: string
  /** So many lie in the bag. */
  have: number
  /** Everybody who needs one, in the order of the party. */
  people: { id: string; eats: boolean }[]
}
const rationsIn = ({ items }: GameState, item: string): string[] => Object.values(items).filter((it) => it.base === item && it.where.at === 'in' && it.where.container === BAG).map((it) => it.id)
/** Null: nobody has to eat in this game, or the camp has enough for everybody. `fed`: whom the player wants to have one. Without it those come first to whom the night gives something. */
export function supperOf(world: StoryWorld, deps: RunDeps, host: Pick<Host<StoryWorld>, 'apply'>, fed: readonly string[] | null = null): Supper | null {
  const { content, settings } = deps
  const item = settings?.rations ?? null
  if (item === null || suppliesOf(world, campOf(world, deps)) !== null) return null
  const { party, creatures } = world.game
  const all = party.filter((m) => m.as !== 'reserve' && creatures[m.creature] && !creatures[m.creature]!.dead && !creatures[m.creature]!.link).map((m) => m.creature)
  const have = rationsIn(world.game, item).length
  const first = (): string[] => {
    if (have >= all.length || have === 0) return all
    const gets = new Set(nightBetween(world.game, host.apply(world, { do: 'rest', with: {} }, null).game, content).filter((m) => m.healed > 0 || m.spells || m.gone.length > 0 || m.back.length > 0).map((m) => m.id))
    return [...all.filter((id) => gets.has(id)), ...all.filter((id) => !gets.has(id))]
  }
  const eating = (fed === null ? first() : fed.filter((id) => all.includes(id))).slice(0, have)
  return { item, have, people: all.map((id) => ({ id, eats: eating.includes(id) })) }
}
/** Who gets one after the player has pressed on somebody. If there is none left, somebody else gives theirs. */
export function feed({ have, people }: Supper, who: string): string[] {
  const fed = people.filter((p) => p.eats).map((p) => p.id)
  if (fed.includes(who)) return fed.filter((id) => id !== who)
  if (have === 0 || !people.some((p) => p.id === who)) return fed
  return [...fed.slice(0, have - 1), who]
}
/**
 * Eight hours of sleep, after everybody has eaten what `supper` gives them. `here`: what the place adds, see nightHere.
 * `hours`: somebody wakes them after so many. Then nobody has eaten yet, and the place has given nothing.
 */
export function sleepThrough(world: StoryWorld, content: Content, host: Pick<Host<StoryWorld>, 'apply'>, supper: Supper | null, { here, hours = NIGHT }: { here?: NightHere; hours?: number } = {}): StoryWorld {
  const whole = hours >= NIGHT
  const eaten = supper && whole ? rationsIn(world.game, supper.item).slice(0, supper.people.filter((p) => p.eats).length) : []
  const full = eaten.length > 0 ? { ...world, game: change(world.game, content, (w) => eaten.forEach((id) => removeItem(w, id))).state } : world
  const slept = morning(host.apply(full, { do: 'rest', with: { ...(supper ? { hungry: hungryAt(supper) } : {}), ...(whole ? {} : { hours }) } }, null))
  return here && whole ? afterNightHere(slept, content, here) : slept
}
export const hungryAt = (supper: Supper | null): string[] => supper?.people.filter((p) => !p.eats).map((p) => p.id) ?? []

// ---- to the camp and back ----

/** Why the party cannot go to the camp for the night, or null. Only scenes in which one rests at camps have this way. */
export function whyNoVisit(world: StoryWorld, deps: RunDeps): string | null {
  if (world.game.encounter) return 'not during a fight'
  if (allowed(deps, 'rest') !== 'camps' || !homeCamp(deps.scene)) return 'there is no camp to go to'
  if (world.visit || campOf(world, deps)) return 'they are there already'
  return disturbed(world, deps) ? 'enemies are too close' : null
}
/** Everybody who comes along stands at the camp. */
export function visitCamp(world: StoryWorld, deps: RunDeps): StoryWorld {
  const camp = homeCamp(deps.scene)
  if (!camp || whyNoVisit(world, deps) !== null) return world
  const going = activeParty(world.game).filter((id) => world.places[id])
  const next: StoryWorld = { ...world, walks: {}, places: { ...world.places }, march: { ...world.march, trail: [], alone: [] }, visit: { camp: camp.key, places: Object.fromEntries(going.map((id) => [id, world.places[id]!])), trail: world.march.trail } }
  for (const id of going) delete next.places[id]
  for (const id of going) next.places[id] = besideFire(next, deps, camp, id)
  return next
}
/** Back to where they came from. Whoever is new stands beside the others. */
export function leaveCamp(world: StoryWorld, deps: RunDeps): StoryWorld {
  const { visit } = world
  if (!visit) return world
  const next: StoryWorld = { ...world, walks: {}, places: { ...world.places }, march: { ...world.march, trail: visit.trail }, visit: null }
  const going = activeParty(world.game).filter((id) => next.places[id])
  const ahead = Object.values(visit.places)[0]
  for (const id of going) delete next.places[id]
  for (const id of [...going.filter((id) => visit.places[id]), ...going.filter((id) => !visit.places[id])]) {
    const old = visit.places[id] ?? ahead
    next.places[id] = old ? freePlace(next, deps, id, old, old.facing) : world.places[id]!
  }
  return next
}

// ---- who comes along ----

export interface Companion {
  id: string
  as: 'active' | 'reserve' | 'temporary'
  /** Why this one cannot change places now, or null. */
  because: string | null
}
/** Why the player cannot change the party here and now, or null. */
export function whyNoSwap(world: StoryWorld, deps: RunDeps): string | null {
  if (world.game.encounter) return 'not during a fight'
  const where = allowed(deps, 'swap')
  if (where === 'nowhere') return 'nobody can be fetched from here'
  if (where === 'camps' && !campOf(world, deps)) return deps.scene.camps.length > 0 ? `only at a camp: ${campNames(deps.scene)}` : 'nobody can be fetched from here'
  return disturbed(world, deps) ? 'enemies are too close' : null
}
/** Everybody of the roster, in the order in which they joined. */
export function roster(world: StoryWorld, deps: RunDeps): Companion[] {
  const { party, creatures } = world.game
  const general = whyNoSwap(world, deps)
  const along = party.filter((m) => m.as !== 'reserve' && creatures[m.creature] && !creatures[m.creature]!.dead && !isElsewhere(world, m.creature))
  const full = isFull(world.game, settingsOf(deps).party)
  return party.filter((m) => creatures[m.creature]).map(({ creature, as }) => ({
    id: creature, as,
    because: creatures[creature]!.dead ? 'dead' : isElsewhere(world, creature) ? 'waits somewhere else' : general ?? (as === 'temporary' ? 'goes their own way' : as === 'reserve' ? (full ? 'the party is full' : null) : along.length < 2 ? 'somebody has to go' : null),
  }))
}
/** Sends somebody home, or brings them along. The world stays as it is if that is not possible. */
export function swap(world: StoryWorld, deps: RunDeps, who: string): StoryWorld {
  const one = roster(world, deps).find((c) => c.id === who)
  if (!one || one.because !== null) return world
  const as = one.as === 'reserve' ? 'active' as const : 'reserve' as const
  const next: StoryWorld = {
    ...world, game: { ...world.game, party: world.game.party.map((m) => (m.creature === who ? { ...m, as } : m)) },
    places: { ...world.places }, walks: Object.fromEntries(Object.entries(world.walks).filter(([id]) => id !== who)),
    sneaking: world.sneaking.filter((id) => id !== who), march: { ...world.march, alone: world.march.alone.filter((id) => id !== who), leader: world.march.leader === who ? null : world.march.leader },
  }
  return comeAlong(settleHome(next, deps), deps, theirs(next.game, who))
}
const theirs = (game: GameState, who: string): string[] => [who, ...Object.values(game.creatures).filter((c) => c.link?.to === who && !c.dead).map((c) => c.id)]
/** At the same camp they get up and come along by themselves. From anywhere else they are put beside the leader. */
function comeAlong(world: StoryWorld, deps: RunDeps, ids: string[]): StoryWorld {
  const leader = world.places[marching(world, deps.content).find((id) => !ids.includes(id)) ?? '']
  const camp = campAt(deps, leader)
  for (const id of ids) {
    if (staysHome(world.game, id) || !leader) continue
    const at = world.places[id]
    if (at && camp && campAt(deps, at) === camp) continue
    delete world.places[id]
    world.places[id] = freePlace(world, deps, id, leader, leader.facing)
  }
  return world
}

// ---- where those at home stand ----

/** Gives everybody who stays at home their place: that of the scene, or one at the camp. Without either they are not to be seen. Changes the places of this world. */
export function settleHome(world: StoryWorld, deps: Pick<RunDeps, 'scene' | 'ground' | 'content'>): StoryWorld {
  const { scene, ground } = deps
  const camp = homeCamp(scene)
  for (const id of sleepers(world.game)) {
    if (!staysHome(world.game, id) || world.game.creatures[id]!.dead) continue
    const entry = entryOf(world, deps, id)
    const own = entry?.reserve && !entry.away ? standIn(ground, entry) : null
    const at = world.places[id]
    if (at && (own ? Math.hypot(at.x - own.x, at.y - own.y) <= 2 : false)) continue
    if (at && camp && campAt(deps, at)?.key === camp.key) continue
    delete world.places[id]
    if (own) world.places[id] = freePlace(world, deps, id, own, camp ? facingTo(own, locationIn(ground, camp)) : 0)
    else if (camp) world.places[id] = besideFire(world, deps, camp, id)
  }
  return world
}
/** The next free place around the middle of a camp, looking at it. */
function besideFire(world: StoryWorld, deps: Pick<RunDeps, 'scene' | 'ground' | 'content'>, camp: SceneCamp, id: string): Place {
  const { ground } = deps
  const fire = locationIn(ground, camp)
  const wide = Math.max(1.4, Math.min(1.9, camp.radius / 5))
  const taken = Object.keys(world.places).filter((other) => campAt(deps, world.places[other])?.key === camp.key).length
  // Two of three times around, so that the first few sit across from each other.
  const angle = taken * 2.4
  const seat: Location = { x: fire.x + Math.sin(angle) * wide, y: fire.y + Math.cos(angle) * wide, layer: fire.layer }
  const place = freePlace(world, deps, id, ground.surfaceAt(seat) >= 0 ? seat : fire)
  return { ...place, facing: facingTo(place, fire) }
}

// ---- what a night has done ----

export interface Morning { id: string; /** Hit points that came back. */ healed: number; /** Conditions that are gone. */ gone: string[]; /** Conditions that stayed. */ left: string[]; /** Spells that end with it. */ ends: string[]; /** Lost points of abilities that came back, such as "Constitution +2". */ back: string[]; spells: boolean; /** What the night has put on them, such as "Bless for 24 hours". */ gains?: string[]; /** Had nothing to eat, and so gets nothing back. */ hungry?: boolean }
const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)
/** The same in one line. A night that is still to come and one that is over are told alike. */
export function morningWords({ healed, back, spells, gone, left, ends, gains = [], hungry }: Morning): string {
  const list = (words: string, names: string[]) => (names.length > 0 ? [`${words} ${names.join(', ')}`] : [])
  return upper([...(hungry ? ['nothing to eat'] : []), ...(healed > 0 ? [`${healed} hit points`] : []), ...back, ...(spells ? ['spells'] : []), ...gains, ...list('no longer', gone.map((n) => n.toLowerCase())), ...list('still', left.map((n) => n.toLowerCase())), ...list('ends:', ends)].join(', '))
}
/** What everybody who came along got back, for the player to read. */
export function nightBetween(before: GameState, after: GameState, content: Content, hungry: readonly string[] = []): Morning[] {
  const read = (state: GameState, id: string) => look(state, content, (w) => ({
    hp: w.hp(id), conditions: [...new Set(w.actives(id).filter((a) => a.feature.kind === 'condition').map((a) => a.feature.name))],
    lasting: lastingOn(w, id).filter((it) => !it.harms),
    lost: w.creature(id).abilityDamage,
    spent: Object.values(w.creature(id).spellbooks).some((b) => b.spent.some((n) => n > 0) || b.prepared.some((p) => p.used)),
  }))
  return activeParty(after).filter((id) => before.creatures[id]).map((id) => {
    const [was, is] = [read(before, id), read(after, id)]
    const gains = is.lasting.flatMap((it) => { const old = was.lasting.find((other) => other.name === it.name); return it.rounds !== null && it.rounds > (old ? old.rounds ?? Infinity : 0) ? [`${it.name} for ${howLong(it.rounds)}`] : [] })
    return { id, healed: Math.max(0, is.hp - was.hp), gone: was.conditions.filter((c) => !is.conditions.includes(c)), left: is.conditions, ends: was.lasting.filter((it) => !is.lasting.some((other) => other.name === it.name)).map((it) => it.name), back: Object.entries(was.lost).filter(([ability, lost]) => lost > (is.lost[ability as Ability] ?? 0)).map(([ability, lost]) => `${SCORES[ability]} +${lost - (is.lost[ability as Ability] ?? 0)}`), spells: was.spent && !is.spent, ...(gains.length > 0 ? { gains } : {}), ...(hungry.includes(id) ? { hungry: true } : {}) }
  })
}
