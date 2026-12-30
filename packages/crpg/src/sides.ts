// Groups and factions: who stands with whom, before a fight and in it. A faction is a group of the story, or one of the scene.
import type { Enmity } from '@fukuro/rules'
import { nameOf } from '@fukuro/story'
import type { RunDeps } from './run.ts'
import type { Faction, SceneCreature, SceneGroup, Stance } from './scene.ts'
import type { StoryWorld } from './story.ts'

export const HEROES = 'heroes'
/** Whoever is against the party and says nothing else. */
export const MONSTERS = 'monsters'
export const BYSTANDERS = 'bystanders'
const LEVEL: Record<Stance, number | null> = { ally: 0, neutral: null, foe: 1, extreme: 2 }

const keys = new WeakMap<Readonly<Record<string, string>>, Map<string, string>>()
/** The entry of the scene a creature comes from. */
export function entryOf(world: StoryWorld, { scene }: Pick<RunDeps, 'scene'>, id: string): SceneCreature | undefined {
  let known = keys.get(world.ids)
  if (!known) keys.set(world.ids, (known = new Map(Object.entries(world.ids).map(([key, creature]) => [creature, key]))))
  const key = known.get(id)
  return key === undefined ? undefined : scene.creatures.find((c) => c.key === key)
}
export function groupOf(world: StoryWorld, deps: Pick<RunDeps, 'scene'>, id: string): SceneGroup | undefined {
  const key = entryOf(world, deps, id)?.key
  return key === undefined ? undefined : deps.scene.groups.find((g) => g.members.includes(key))
}
/** The creatures of a group. Whoever belongs to none is alone. */
export function fellows(world: StoryWorld, deps: Pick<RunDeps, 'scene'>, id: string): string[] {
  const group = groupOf(world, deps, id)
  return group ? group.members.flatMap((key) => (world.ids[key] && world.game.creatures[world.ids[key]!] ? [world.ids[key]!] : [])) : [id]
}
/** Whoever is in a fight as soon as this one is, without the creature itself. Nobody if its group goes by ear. */
export const alarmedWith = (world: StoryWorld, deps: Pick<RunDeps, 'scene'>, id: string): string[] => (groupOf(world, deps, id)?.alarm === 'by-ear' ? [] : fellows(world, deps, id).filter((it) => it !== id))
export const factionOf = (world: StoryWorld, deps: Pick<RunDeps, 'scene'>, id: string): string | null => { const { faction } = groupOf(world, deps, id) ?? {}; return faction === undefined ? null : nameOf(faction) }
export const isOurs = (world: StoryWorld, id: string): boolean => {
  const { party, creatures } = world.game
  const link = creatures[id]?.link?.to
  return party.some((m) => m.creature === id || m.creature === link)
}
/** What somebody thinks of the party: the creature has the last word, then its group, then what the story has made of the faction, then the faction itself. */
export function stanceOf(world: StoryWorld, deps: RunDeps, id: string): Stance {
  if (isOurs(world, id)) return 'ally'
  if (world.grudges.includes(id)) return 'foe'
  const { side, link } = world.game.creatures[id]!
  // Pets think what their master thinks.
  if (link && world.game.creatures[link.to]) return stanceOf(world, deps, link.to)
  // The story decides about its characters.
  if (Object.values(world.creatures).includes(id)) return side === MONSTERS ? 'foe' : side === HEROES ? 'ally' : 'neutral'
  const group = groupOf(world, deps, id)
  const said = entryOf(world, deps, id)?.as ?? group?.as
  if (said) return said
  const faction = factionOf(world, deps, id)
  if (faction) return world.stances[faction] ?? deps.factions?.[faction]?.as ?? deps.scene.factions[faction]?.as ?? 'foe'
  return side === MONSTERS ? 'foe' : side === HEROES ? 'ally' : 'neutral'
}
export const isFoe = (world: StoryWorld, deps: RunDeps, id: string): boolean => { const s = stanceOf(world, deps, id); return s === 'foe' || s === 'extreme' }

/** The side somebody fights on. Members of one faction share it, unless somebody thinks otherwise of the party than the rest. */
export function fightSide(world: StoryWorld, deps: RunDeps, id: string): string {
  const stance = stanceOf(world, deps, id)
  if (isOurs(world, id)) return HEROES
  const master = world.game.creatures[id]!.link?.to
  if (master && world.game.creatures[master]) return fightSide(world, deps, master)
  const faction = factionOf(world, deps, id)
  if (faction) return faction
  return stance === 'ally' ? HEROES : stance === 'neutral' ? BYSTANDERS : MONSTERS
}
/** What one faction says about another, or null. */
function word(deps: RunDeps, from: string, to: string): Stance | null {
  return deps.factions?.[from]?.toward[to] ?? deps.scene.factions[from]?.toward[to] ?? null
}
/** How much two sides are against each other. Of two words the harder one counts. Without a word, those who both have the party for an enemy are friends. */
interface Party { side: string; stance: Stance }
export function between(deps: RunDeps, a: Party, b: Party): number {
  if (a.side === b.side) return 0
  if (a.side === HEROES || b.side === HEROES) return LEVEL[a.side === HEROES ? b.stance : a.stance] ?? 1
  const said = [word(deps, a.side, b.side), word(deps, b.side, a.side)].flatMap((s) => (s === null || LEVEL[s] === null ? [] : [LEVEL[s]]))
  if (said.length > 0) return Math.max(...said)
  // An ally of the party is against whoever is against the party.
  const against = (s: Stance) => s === 'foe' || s === 'extreme'
  if ((a.stance === 'ally' && against(b.stance)) || (b.stance === 'ally' && against(a.stance))) return 1
  return 0
}
/** The sides of these creatures, each with what its angriest member thinks of the party. */
function sidesOf(world: StoryWorld, deps: RunDeps, ids: readonly string[]): Map<string, Party> {
  const rank = (s: Stance) => ['ally', 'neutral', 'foe', 'extreme'].indexOf(s)
  const sides = new Map<string, Party>()
  for (const id of ids) {
    const [side, stance] = [fightSide(world, deps, id), stanceOf(world, deps, id)]
    const known = sides.get(side)
    if (side === HEROES) sides.set(side, { side, stance: 'ally' })
    else if (!known || rank(stance) > rank(known.stance)) sides.set(side, { side, stance })
  }
  return sides
}
/** Everything the rules have to know about the sides of these creatures. */
export function enmities(world: StoryWorld, deps: RunDeps, ids: readonly string[]): Enmity[] {
  const all = [...sidesOf(world, deps, ids).values()]
  return all.flatMap((a, i) => all.slice(i + 1).map((b): Enmity => ({ sides: [a.side, b.side], level: between(deps, a, b) })))
}
export interface Joining { side: string; enmity: Enmity[] }
/**
 * Whether somebody who comes to a fight takes part, and against whom. In this order: with friends; if they are friends of
 * several sides, with the one that was attacked; then against enemies, whose enemies are friends. Null: they stay out of it.
 */
export function joins(world: StoryWorld, deps: RunDeps, id: string, fighters: readonly string[], attacked: string | null = null): Joining | null {
  const own: Party = { side: fightSide(world, deps, id), stance: stanceOf(world, deps, id) }
  const others = [...sidesOf(world, deps, fighters).values()]
  const whole = (enmity: Enmity[]) => ({ side: own.side, enmity })
  const usual = others.filter((b) => b.side !== own.side).map((b): Enmity => ({ sides: [own.side, b.side], level: between(deps, own, b) }))
  if (others.some((b) => b.side === own.side)) return whole(usual)
  const view = (b: Party): 'friend' | 'foe' | null => {
    if (b.side === HEROES) return own.stance === 'ally' ? 'friend' : own.stance === 'neutral' ? null : 'foe'
    const said = word(deps, own.side, b.side) ?? word(deps, b.side, own.side)
    if (said === 'ally') return 'friend'
    if (said === 'foe' || said === 'extreme') return 'foe'
    return said === null && between(deps, own, b) > 0 ? 'foe' : null
  }
  const friends = others.filter((b) => view(b) === 'friend').map((b) => b.side)
  const foes = others.filter((b) => view(b) === 'foe').map((b) => b.side)
  if (friends.length === 0) return foes.length > 0 ? whole(usual) : null
  // Whoever attacks a friend is no friend any more, for as long as this fight lasts.
  const stand = attacked !== null && friends.includes(attacked) ? [attacked] : friends
  const against = (b: Party) => stand.some((f) => { const friend = others.find((o) => o.side === f)!; return friend.side !== b.side && between(deps, friend, b) > 0 })
  return whole(usual.map((e): Enmity => { const b = others.find((o) => o.side === e.sides[1])!; return stand.includes(b.side) ? { ...e, level: 0 } : against(b) ? { ...e, level: Math.max(1, e.level) } : e }))
}
