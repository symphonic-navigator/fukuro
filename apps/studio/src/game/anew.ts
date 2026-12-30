// Somebody who has been playing for a while learns everything anew, on the same screen on which heroes are made. Who they are stays as it is: this gives a scene in
// which they stand to be made, and the order for the rules at the end. Recipe: docs/cookbook/let-heroes-learn-anew.md.
import { specOf, type Scene, type SceneCreature } from '@fukuro/crpg'
import type { Likeness } from '@fukuro/portraits'
import { classLevel, look, progressOf, type CommandOf, type Content, type GameState, type HeroSpec, type ItemSpec } from '@fukuro/rules'

export interface Again {
  id: string
  /** In gold. 0: for nothing. */
  gold: number
  /** What they wear and hold. */
  equipment: ItemSpec[]
  /** The level they can take again. */
  level: number
}
export function againFor(state: GameState, content: Content, id: string, gold = 0): Again {
  const equipment = Object.values(state.items).flatMap((it) => (it.where.at === 'worn' && it.where.creature === id ? [{ ...specOf(it), slot: it.where.slot }] : []))
  const { level, ready } = look(state, content, (w) => progressOf(w, id))
  return { id, gold, equipment, level: level + ready }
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
export function sceneAgain(scene: Scene, state: GameState, id: string, at: { x: number; y: number; height?: number }, portrait?: Likeness | null): Scene {
  const { name, ancestry, alignment, pronoun, looks, traits, background, progressions } = state.creatures[id]!
  const ten = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }
  const hero: HeroSpec = {
    name, ancestry: ancestry!, alignment, scores: ten, classes: [{ id: progressions.find((p) => p.id.startsWith('class.'))!.id, level: 1 }],
    ...(pronoun ? { pronoun } : {}), ...(looks ? { looks } : {}), ...(traits ? { traits } : {}), ...(background ? { background } : {}),
  }
  const entry: SceneCreature = { key: id, hero, at: [Math.floor(at.x), Math.floor(at.y)], chosen: true, ...(at.height === undefined ? {} : { height: at.height }), ...(portrait ? { portrait } : {}) } as SceneCreature
  return { ...scene, creatures: [entry] }
}
/** What the rules are told in the end. */
export function orderAgain(id: string, { scores, freeScore, otherScore, favored, classes: [first], feats, skills, spells }: HeroSpec): CommandOf<'retrain'> {
  const favor = favored?.[first!.id]
  return {
    type: 'retrain', actor: id, into: first!.id, archetypes: first!.archetypes ?? [], choices: first!.choices ?? {}, scores, freeScore, otherScore, feats: feats ?? [], skills: skills ?? {}, spells: spells ?? {},
    ...(favor?.hp ? { favored: 'hp' as const } : favor?.skills ? { favored: 'skill' as const } : {}),
  }
}
