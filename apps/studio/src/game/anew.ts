// Somebody who has been playing for a while learns everything anew, on the same screen on which heroes are made. Who they are stays as it is: this gives a scene in
// which they stand to be made, and the order for the rules at the end. Recipe: docs/cookbook/let-heroes-learn-anew.md.
import { specOf, type Scene, type SceneCreature } from '@fukuro/crpg'
import type { Likeness } from '@fukuro/portraits'
import { bareId, classLevel, look, progressOf, type CommandOf, type Content, type GameState, type HeroSpec, type ItemSpec } from '@fukuro/rules'

export interface Again {
  id: string
  /** In gold. 0: for nothing. */
  gold: number
  /** What they wear and hold. */
  equipment: ItemSpec[]
  /** The level they can take again. */
  level: number
  /** They can become somebody else, too: name, species, sex, looks, background and what they stand for. */
  everything: boolean
  /** They get the things of their new class instead of those they wear and hold. */
  newGear: boolean
}
export interface Teaches { gold: number; everything: boolean; /** The species there are. Empty: as the scene says. */ peoples: string[]; /** The things of the new class instead of the old ones. */ newGear?: boolean }
export function againFor(state: GameState, content: Content, id: string, gold = 0, everything = false, newGear = false): Again {
  const equipment = Object.values(state.items).flatMap((it) => (it.where.at === 'worn' && it.where.creature === id ? [{ ...specOf(it), slot: it.where.slot }] : []))
  const { level, ready } = look(state, content, (w) => progressOf(w, id))
  return { id, gold, equipment, level: level + ready, everything, newGear }
}
/** Why nobody can teach them anything anew, or null. */
export function againProblem(state: GameState, content: Content, id: string, gold: number, purse: number): string | null {
  const creature = state.creatures[id]
  if (!creature) return 'Nobody is there who could learn anew.'
  if (creature.dead) return `${creature.name} is dead.`
  if (creature.ancestry === null || classLevel(creature) === 0) return `${creature.name} has no class and cannot learn one anew.`
  if (purse < gold) return `That costs ${gold.toLocaleString('en')} gold, and the party has ${Math.floor(purse).toLocaleString('en')}.`
  return null
}
/** The same place with only them in it. Nothing about what they can do is said any more. */
export function sceneAgain(scene: Scene, state: GameState, id: string, at: { x: number; y: number; height?: number }, portrait?: Likeness | null, peoples: readonly string[] = []): Scene {
  const { name, ancestry, alignment, pronoun, looks, traits, background, progressions } = state.creatures[id]!
  const ten = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }
  const hero: HeroSpec = {
    name, ancestry: ancestry!, alignment, scores: ten, classes: [{ id: progressions.find((p) => p.id.startsWith('class.'))!.id, level: 1 }],
    ...(pronoun ? { pronoun } : {}), ...(looks ? { looks } : {}), ...(traits ? { traits } : {}), ...(background ? { background } : {}),
  }
  // What they are is always among the species, even if nobody else can become that.
  const some = peoples.length > 0 ? { peoples: [...new Set([...peoples, bareId(ancestry!)])] } : true
  const entry: SceneCreature = { key: id, hero, at: [Math.floor(at.x), Math.floor(at.y)], chosen: some, ...(at.height === undefined ? {} : { height: at.height }), ...(portrait ? { portrait } : {}) } as SceneCreature
  return { ...scene, creatures: [entry] }
}
/** The species somebody can choose who learns everything anew: those the teacher names, or those the scene has for the hero of the player. */
export function peoplesAgain({ creatures }: Scene, said: readonly string[]): string[] {
  const chosen = creatures.find((c) => c.hero && c.chosen)?.chosen
  return said.length > 0 ? [...said] : typeof chosen === 'object' && !Array.isArray(chosen) ? chosen.peoples ?? [] : []
}
/** What the rules are told in the end. `everything`: who they are, too. */
export function orderAgain(id: string, hero: HeroSpec, everything = false, newGear = false): CommandOf<'retrain'> {
  const { scores, freeScore, otherScore, favored, classes: [first], feats, skills, spells } = hero
  const { name, ancestry, traits, background, alignment, pronoun, looks } = hero
  const favor = favored?.[first!.id]
  return {
    type: 'retrain', actor: id, into: first!.id, archetypes: first!.archetypes ?? [], choices: first!.choices ?? {}, scores, freeScore, otherScore, feats: feats ?? [], skills: skills ?? {}, spells: spells ?? {},
    ...(favor?.hp ? { favored: 'hp' as const } : favor?.skills ? { favored: 'skill' as const } : {}),
    ...(newGear ? { equipment: hero.equipment ?? [] } : {}),
    ...(everything ? { person: { name, ancestry, ...(traits ? { traits } : {}), ...(background ? { background } : {}), ...(alignment ? { alignment } : {}), ...(pronoun ? { pronoun } : {}), ...(looks ? { looks } : {}) } } : {}),
  }
}
