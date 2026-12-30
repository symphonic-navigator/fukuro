// By which tags one finds something a hero can do: where it comes from, what sort of thing it is, and what the content says it is good for (`shelf`).
// Recipe: docs/cookbook/sort-what-players-choose-from.md
import type { Ability, Group } from '@fukuro/crpg'
import type { Content } from '@fukuro/rules'
import type { Pill } from '@fukuro/ui'
import { POSSIBLE } from './picking.ts'

/** Where it comes from. These stand first. */
const FROM = ['Spells', 'Class', 'Species', 'Feats', 'Items', 'Everybody'] as const
const ORIGINS: Record<string, (typeof FROM)[number]> = { 'class-feature': 'Class', 'mythic-ability': 'Class', 'racial-trait': 'Species', 'monster-ability': 'Species', feat: 'Feats', 'item-property': 'Items' }
/** What sort of thing it is, in the words the content uses too. */
const SORTS: Partial<Record<Group, string>> = { attack: 'Attack', maneuver: 'Maneuver', tactic: 'Tactic', stance: 'Switch on and off', potion: 'Potion', device: 'Scroll or wand' }
/** The rest in the order in which it is read. What a game adds comes behind them. */
const ORDER = ['Attack', 'Damage', 'Control', 'Protection', 'Strength for friends', 'Healing', 'Ground', 'Calling', 'Maneuver', 'Tactic', 'Switch on and off', 'Potion', 'Scroll or wand', 'Melee', 'Ranged', 'Many at once', 'Movement']

const fromOf = (a: Ability): string => (a.spell !== null ? 'Spells' : a.group === 'potion' || a.group === 'device' ? 'Items' : ORIGINS[a.origin ?? ''] ?? 'Everybody')
export function tagsOf(a: Ability, content: Content): string[] {
  const sort = SORTS[a.group]
  return [...new Set([fromOf(a), ...(sort ? [sort] : []), ...((a.action && content.action(a.action).shelf) || [])])]
}
export interface Tagged { tags: readonly string[]; because: string | null }
export const hasTags = ({ tags, because }: Tagged, on: readonly string[]): boolean => on.every((tag) => (tag === POSSIBLE ? because === null : tags.includes(tag)))
/** The tags worth a press: one that all of them have would change nothing. Those that are on stay, also for somebody who has nothing like it. */
export function pillsOf(all: readonly Tagged[], on: readonly string[]): Pill[] {
  const shown = all.filter((it) => hasTags(it, on))
  const there = new Set([...all.flatMap((it) => it.tags), ...on])
  const known: readonly string[] = [...FROM, POSSIBLE, ...ORDER]
  const tags = [...known.filter((it) => there.has(it) || it === POSSIBLE), ...[...there].filter((it) => !known.includes(it))]
  return tags.map((tag) => ({ tag, on: on.includes(tag), left: shown.filter((it) => hasTags(it, [tag])).length })).filter(({ tag, on }) => on || all.some((it) => !hasTags(it, [tag])))
}
