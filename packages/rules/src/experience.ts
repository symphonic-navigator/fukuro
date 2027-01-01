// Experience: what a level costs, what something is worth, and who gets it. Every number can be set by the game.
import { z } from 'zod'
import { classLevel, levelCap } from './build.ts'
import type { World } from './world.ts'

/** The highest level the curve has steps of its own for. After that the steps go on doubling every two levels. */
const LAST = 20
/** What each level costs in all by the rulebook, on its medium curve. */
const MEDIUM = [0, 0, 2000, 5000, 9000, 15000, 23000, 35000, 51000, 75000, 105000, 155000, 220000, 315000, 445000, 635000, 890000, 1300000, 1800000, 2550000, 3600000]
/** By the rulebook, a level takes this many fights that fit a party of four. */
const FIGHTS = 20

const Share = z.number().min(0)
export const ExperienceSchema = z.strictObject({
  /** How steep the way up is: about so many fights that fit the party for each level. 20 is the curve of the rulebook. */
  'fights-per-level': z.number().positive().default(FIGHTS),
  /** Own numbers: level → what it costs in all. Levels that are not named go on from the ones before, with the steps of the curve. */
  levels: z.record(z.string().regex(/^([2-9]|[1-9]\d+)$/, 'a level from 2 on'), z.number().int().min(1)).default({}),
  /** Nobody gets higher than this. */
  'highest-level': z.number().int().min(1).optional(),
  /** What the experience for beaten enemies is multiplied with. */
  fights: Share.default(1),
  /** What the first success of a check in a conversation is worth, as a share of a fight that fits the party. */
  checks: Share.default(0.1),
  /** The same for something hidden that is found, and for a lock that is picked. */
  discoveries: Share.default(0.1),
  /** The same for a quest that is completed. */
  quests: Share.default(0.5),
  /** What those who wait at home get of what the others get. 1: the same. */
  reserve: Share.default(1),
  /** What somebody brings who joins the party. "own": what they have. "main": as much as the main character, if they have less. */
  newcomers: z.enum(['own', 'main']).default('own'),
  /** Who in the party has a favored class. "own": only whoever brings one. "hp": everybody has, the class they began with. The levels they have already count as hit points, and the player chooses from the next one on. */
  'favored-class': z.enum(['own', 'hp']).default('own'),
}).superRefine((settings, context) => {
  let before = 0
  for (let level = 2; level <= Math.max(LAST, ...Object.keys(settings.levels).map(Number)); level++) {
    const costs = levelCost(settings, level)
    if (costs <= before) return context.addIssue({ code: 'custom', path: ['levels', String(level)], message: `level ${level} costs ${costs} in all, which is not more than the ${before} of the level before` })
    before = costs
  }
})
export type Experience = z.output<typeof ExperienceSchema>
/** As a game writes it down: only what is different. */
export type ExperienceSettings = z.input<typeof ExperienceSchema>

const step = (level: number): number => (level > LAST ? 2 * step(level - 2) : MEDIUM[level]! - MEDIUM[level - 1]!)
/** What a level costs in all, by the settings alone. */
export function levelCost(settings: Pick<Experience, 'levels' | 'fights-per-level'>, level: number): number {
  let from = level
  while (from > 1 && settings.levels[from] === undefined) from--
  let steps = 0
  for (let n = from + 1; n <= level; n++) steps += step(n)
  return (settings.levels[from] ?? 0) + Math.round((steps * settings['fights-per-level']) / FIGHTS)
}
/** What a level costs this creature in all. Features can change it at the moment "level.costing". */
export const experienceFor = (w: World, id: string, level: number): number =>
  level <= 1 ? 0 : Math.max(0, Math.round(w.emit('level.costing', { who: id, level, experience: levelCost(w.content.experience, level) }).experience))
/** What somebody has earned. Whoever begins at a higher level has at least what it costs. */
export const experienceOf = (w: World, id: string): number =>
  Math.max(w.creature(id).experience, experienceFor(w, id, classLevel(w.creature(id))))

export interface Progress {
  level: number
  experience: number
  /** What the level they have costs in all, and what the next one does. Null: there is none. */
  from: number
  next: number | null
  /** How many levels are there for the taking. */
  ready: number
}
export function progressOf(w: World, id: string): Progress {
  const level = classLevel(w.creature(id))
  const experience = experienceOf(w, id)
  const cap = level === 0 ? 0 : levelCap(w, id)
  let ready = 0
  while (level + ready < cap && experience >= experienceFor(w, id, level + ready + 1)) ready++
  return { level, experience, from: experienceFor(w, id, level), next: level < cap ? experienceFor(w, id, level + 1) : null, ready }
}

/** Experience for a challenge rating, by the rulebook: 400 at 1, twice as much every two steps. */
export function worthOfChallenge(cr: number): number {
  if (cr <= 0) return 0
  // 1/3 is often written as 0.33.
  if (cr < 1) return Math.round(400 / Math.round(1 / cr) / 5) * 5
  const n = Math.floor(cr) - 1
  return (n % 2 === 0 ? 400 : 600) * 2 ** Math.floor(n / 2)
}
/** What it is worth to get the better of somebody. Summoned creatures and animals belong to whoever brought them. */
export const worthOfCreature = (w: World, id: string): number => (w.creature(id).link ? 0 : worthOfChallenge(w.stat(id, 'challenge').total))

export type ExperienceReason = 'fight' | 'check' | 'discovery' | 'quest' | 'story'
export interface Award {
  reason: ExperienceReason
  /** What it is for: a creature, a quest, a check. */
  about?: string | null
  /** For every hero. */
  each?: number
  /** Divided among the heroes who are there. */
  shared?: number
  /** Divided as well, and measured in fights that fit the party: 0.5 is half of one. */
  fights?: number
  /** Heroes who learn nothing from it. The others do not get more for that. */
  without?: readonly string[]
}
/** Somebody new catches up with the main character, if the game wants it. The levels wait for the player to take them. Whoever has more keeps it. */
export function catchUp(w: World, who: string): void {
  const main = w.state.party[0]?.creature
  if (w.content.experience.newcomers !== 'main' || main === undefined || main === who || !w.state.creatures[main]) return
  const [before, total] = [progressOf(w, who), experienceOf(w, main)]
  if (before.level === 0 || total <= before.experience) return
  w.mustWrite('catch up')
  w.creature(who).experience = total
  const { level, ready } = progressOf(w, who)
  w.log({ type: 'experience', who, amount: total - before.experience, total, reason: 'joining', about: main, reached: ready > before.ready ? level + ready : null })
}
/** Whoever is in the party and has no favored class yet gets the one they began with, if the game wants it. Their levels so far have brought hit points. */
export function favorClass(w: World, who: string): void {
  if (w.content.experience['favored-class'] !== 'hp') return
  const { favored, ancestry, progressions } = w.creature(who)
  const first = progressions.find((it) => it.id.startsWith('class.') && !w.content.progression(it.id).companion)
  if (favored || !first || !ancestry || w.content.ancestry(ancestry).favoredClasses === 0) return
  w.mustWrite('give a favored class')
  w.creature(who).favored = { [first.id]: { hp: first.level, skills: 0 } }
  w.touch()
}
/** The level of the party: the average of those who are there. */
export function partyLevel(w: World): number {
  const levels = w.state.party.filter((m) => m.as !== 'reserve' && w.state.creatures[m.creature]).map((m) => w.stat(m.creature, 'level').total)
  return Math.max(1, Math.round(levels.reduce((sum, n) => sum + n, 0) / Math.max(1, levels.length)))
}
/** Gives experience to the party. What is shared is divided among the living who are there; those at home get as much as one of them. */
export function award(w: World, { reason, about = null, each = 0, shared = 0, fights = 0, without = [] }: Award): void {
  w.mustWrite('award experience')
  const living = w.state.party.filter((m) => w.state.creatures[m.creature] && !w.creature(m.creature).dead)
  const there = living.filter((m) => m.as !== 'reserve').length
  const share = each + (shared + fights * worthOfChallenge(partyLevel(w))) / Math.max(1, there)
  for (const { creature: who, as } of living) {
    const planned = Math.round(share * (as === 'reserve' ? w.content.experience.reserve : 1))
    if (planned <= 0) continue
    if (without.includes(who)) { w.log({ type: 'experience', who, amount: 0, total: progressOf(w, who).experience, reason, about, reached: null }); continue }
    const amount = Math.max(0, Math.round(w.emit('experience.gaining', { who, amount: planned, reason, about }).amount))
    if (amount === 0) continue
    const before = progressOf(w, who)
    const total = before.experience + amount
    w.creature(who).experience = total
    const { level, ready } = progressOf(w, who)
    w.log({ type: 'experience', who, amount, total, reason, about, reached: ready > before.ready ? level + ready : null })
  }
}
