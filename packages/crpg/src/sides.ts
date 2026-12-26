// Groups and factions: who stands with whom, before a fight and in it. A faction is a group of the story, or one of the scene.
import type { Enmity } from '@fukuro/rules'
import type { RunDeps } from './run.ts'
import type { SceneCreature, SceneGroup } from './scene.ts'
import type { StoryWorld } from './story.ts'

/** What a faction thinks of the party, or of another one. */
export const STANCES = ['ally', 'neutral', 'foe', 'extreme'] as const
export type Stance = (typeof STANCES)[number]
export interface Faction { name: string; as: Stance; toward: Readonly<Record<string, Stance>> }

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
export const factionOf = (world: StoryWorld, deps: Pick<RunDeps, 'scene'>, id: string): string | null => groupOf(world, deps, id)?.faction ?? null
export const isOurs = (world: StoryWorld, id: string): boolean => {
  const { party, creatures } = world.game
  const link = creatures[id]?.link?.to
  return party.some((m) => m.creature === id || m.creature === link)
}
/** What somebody thinks of the party: the creature has the last word, then its group, then what the story has made of the faction, then the faction itself. */
export function stanceOf(world: StoryWorld, deps: RunDeps, id: string): Stance {
  if (isOurs(world, id)) return 'ally'
  const cast = Object.values(world.creatures).includes(id)
  const { side } = world.game.creatures[id]!
  // The story decides about its characters.
  if (cast) return side === MONSTERS ? 'foe' : side === HEROES ? 'ally' : 'neutral'
  const group = groupOf(world, deps, id)
  const said = entryOf(world, deps, id)?.as ?? group?.as
  if (said) return said
  const faction = group?.faction
  if (faction) return world.stances[faction] ?? deps.factions?.[faction]?.as ?? deps.scene.factions[faction]?.as ?? 'foe'
  return side === MONSTERS ? 'foe' : side === HEROES ? 'ally' : 'neutral'
}
export const isFoe = (world: StoryWorld, deps: RunDeps, id: string): boolean => { const s = stanceOf(world, deps, id); return s === 'foe' || s === 'extreme' }

/** The side somebody fights on. Members of one faction share it, unless somebody thinks otherwise of the party than the rest. */
export function fightSide(world: StoryWorld, deps: RunDeps, id: string): string {
  const stance = stanceOf(world, deps, id)
  if (isOurs(world, id)) return HEROES
  const faction = factionOf(world, deps, id)
  if (faction) return faction
  return stance === 'ally' ? HEROES : stance === 'neutral' ? BYSTANDERS : MONSTERS
}
/** What one faction says about another, or null. */
function word(deps: RunDeps, from: string, to: string): Stance | null {
  return deps.factions?.[from]?.toward[to] ?? deps.scene.factions[from]?.toward[to] ?? null
}
/** How much two sides are against each other. Of two words the harder one counts. Without a word, those who both have the party for an enemy are friends. */
export function between(world: StoryWorld, deps: RunDeps, a: { side: string; stance: Stance }, b: { side: string; stance: Stance }): number {
  if (a.side === b.side) return 0
  if (a.side === HEROES || b.side === HEROES) return LEVEL[a.side === HEROES ? b.stance : a.stance] ?? 1
  const said = [word(deps, a.side, b.side), word(deps, b.side, a.side)].flatMap((s) => (s === null || LEVEL[s] === null ? [] : [LEVEL[s]]))
  if (said.length > 0) return Math.max(...said)
  // An ally of the party is against whoever is against the party.
  const against = (s: Stance) => s === 'foe' || s === 'extreme'
  if ((a.stance === 'ally' && against(b.stance)) || (b.stance === 'ally' && against(a.stance))) return 1
  return 0
}
/** Everything the rules have to know about the sides of these creatures. */
export function enmities(world: StoryWorld, deps: RunDeps, ids: readonly string[]): Enmity[] {
  const sides = new Map<string, { side: string; stance: Stance }>()
  for (const id of ids) { const side = fightSide(world, deps, id); if (!sides.has(side)) sides.set(side, { side, stance: side === HEROES ? 'ally' : stanceOf(world, deps, id) }) }
  const all = [...sides.values()]
  return all.flatMap((a, i) => all.slice(i + 1).map((b): Enmity => ({ sides: [a.side, b.side], level: between(world, deps, a, b) })))
}
/**
 * Whether somebody who comes to a fight takes part, and on which side: with friends, against enemies, otherwise with those
 * who were attacked if they are friends, and with the enemy of an enemy. Null: they stay out of it.
 */
export function joins(world: StoryWorld, deps: RunDeps, id: string, fighters: readonly string[]): string | null {
  const own = { side: fightSide(world, deps, id), stance: stanceOf(world, deps, id) }
  const sides = new Map(fighters.map((f) => [fightSide(world, deps, f), { side: fightSide(world, deps, f), stance: fightSide(world, deps, f) === HEROES ? 'ally' as const : stanceOf(world, deps, f) }]))
  if (sides.has(own.side)) return own.side
  if (own.stance === 'neutral' && factionOf(world, deps, id) === null) return null
  const others = [...sides.values()]
  const spoken = (b: { side: string; stance: Stance }) => (b.side === HEROES ? LEVEL[own.stance] !== null : word(deps, own.side, b.side) !== null || word(deps, b.side, own.side) !== null)
  return others.some((b) => spoken(b) && between(world, deps, own, b) !== null) ? own.side : null
}
