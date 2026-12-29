// Points that buy another roll after a failure in a conversation, such as hero points. The settings of the game say whether there are any.
import { look, type Content } from '@fukuro/rules'
import type { Settings } from '@fukuro/story'
import { activeParty } from './party.ts'
import type { StoryWorld } from './story.ts'

export type RerollRules = Exclude<Settings['rerolls'], 'none'>
/** How many somebody had when it was last written down, and at which level. */
export type Points = Record<string, { left: number; level: number }>

/** Whose points somebody pays with. */
const purseOf = (world: StoryWorld, rules: RerollRules, creature: string): { purse: string; owner: string } => (rules.shared ? { purse: 'party', owner: activeParty(world.game)[0] ?? creature } : { purse: creature, owner: creature })
const levelOf = (world: StoryWorld, content: Content, creature: string): number => (world.game.creatures[creature] ? look(world.game, content, (w) => w.stat(creature, 'level').total) : 1)
/** Those of every new level are counted when somebody asks. More than the game allows are lost. */
export function pointsLeft(world: StoryWorld, content: Content, rules: RerollRules, creature: string): number {
  const { purse, owner } = purseOf(world, rules, creature)
  const known = world.points[purse] ?? { left: rules.begin, level: 1 }
  return Math.max(0, Math.min(rules.most, known.left + Math.max(0, levelOf(world, content, owner) - known.level) * rules['each-level']))
}
/** Gives them, or takes them if it is below 0. */
export function withPoints(world: StoryWorld, content: Content, rules: RerollRules, creature: string, more: number): StoryWorld {
  const { purse, owner } = purseOf(world, rules, creature)
  const left = Math.max(0, Math.min(rules.most, pointsLeft(world, content, rules, creature) + more))
  return { ...world, points: { ...world.points, [purse]: { left, level: levelOf(world, content, owner) } } }
}
