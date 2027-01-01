// Preparations: what the party casts on itself before it goes on, planned once and done with one press. The rules say who can cast what, how long it lasts and what it is worth; nothing here knows a spell by its name.
// The page and the card are made of this in the Studio. Recipe: docs/cookbook/let-the-party-prepare.md.
import { actionValue, castable, change, execute, answer, highestSlot, isHarmful, listOf, look, maxTargets, onlyInFight, preparable, spellbooks, spellLevelIn, stack, targetProblem, type Action, type AnyCommand, type BonusType, type Content, type CastOption, type CountedPart, type Feature, type GameState, type Instance, type World } from '@fukuro/rules'
import { doDeed } from './deeds.ts'
import { helpsSkillsAlone, keyOf, kit, shines, type Shortcut } from './kit.ts'
import { activeParty } from './party.ts'
import { SETTINGS, type RunDeps, type RunEvent, type RunSettings } from './run.ts'
import type { StoryWorld } from './story.ts'

/** All the time, for the day, before a fight, and for the worst. What costs nothing is kept up by itself: upkeep.ts. Of the others each part also does what the ones before it lack. */
export const PREP_PARTS = ['always', 'day', 'fight', 'worst'] as const
export type PrepPart = (typeof PREP_PARTS)[number]
/** On everybody, also on whoever comes along later. */
export const EVERYBODY = '*'
/** `on`: heroes, or EVERYBODY. `by`: who shall cast it. Null: whoever is best at it. `when`: null for the part it belongs to by its length. */
export interface PrepLine { on: string[]; by: string | null; when: PrepPart | null }
/** By the id of the spell or ability. */
export type PrepPlan = Record<string, PrepLine>
/** What the game remembers of it. `open`: what the story has said; null is as the game says. `plan`: null as long as the player has not made one, see `firstPlan`. `nights`: the part for the day is done by itself after a night. */
export interface Preparations { open: boolean | null; plan: PrepPlan | null; nights: boolean }
export const NO_PREPARATIONS: Preparations = { open: null, plan: null, nights: true }

/** In rounds of six seconds. */
export const MINUTE = 10
export const HOUR = 600
export const DAY = 24 * HOUR
/** Less than this share of its time left, and it is renewed along with the rest. */
const RENEW = 1 / 4
/** What costs nothing can be had again at any time: a whole round of little blessings for the party lasts until everybody has them. */
const RENEW_FREE = 1 / 10

/** One thing it leaves on somebody. `rounds`: Infinity until the next night, or for good. */
interface Gift { feature: string; state: Instance['state']; rounds: number }
/** `cantrip`: as often as one likes. `prepared`: so many of this very spell. `shared`: so many for all spells of its level. `uses`: an ability with uses of its own. */
export type SupplyKind = 'cantrip' | 'prepared' | 'shared' | 'uses'
/** One way to do it: somebody, with a spell of a book or an ability. */
export interface PrepWay {
  who: string
  kind: SupplyKind
  /** Of the spell, null for abilities. */
  level: number | null
  casterLevel: number
  /** What it is counted by. Two spells with the same one take from each other. */
  pool: string
  /** So often after a night. */
  of: number
  rounds: number
  /** How many it reaches with one casting. */
  count: number
  /** Rounds it takes. */
  takes: number
  gifts: Gift[]
  book: string | null
}
export interface PrepBuff {
  /** The id of the action. */
  id: string
  /** one: each needs a casting. several: one casting for a few. all: whoever is near. self: only the one who casts it. */
  aim: 'one' | 'several' | 'all' | 'self'
  /** Whoever makes it last longest comes first. */
  ways: PrepWay[]
  /** Whom it can go on. */
  whom: string[]
  /** It helps in a way that is no plain number, so it is never in vain. */
  more: boolean
  /** Somebody can cast it as often as they like, so it can be kept up all the time. */
  always: boolean
  /** Each caster can keep it on one creature at a time: the next casting ends the one before it, as with Light. */
  single: boolean
}
/** What works on somebody right now: rounds left of so many, and who has caused it. */
export interface Running { left: number; of: number; by: string | null }
export type Stock = Record<string, number>
/** Everything there is to plan with. It is made of the state and holds nothing of its own. */
export interface PrepBoard {
  people: string[]
  buffs: PrepBuff[]
  /** What is left after a night, and now. */
  rested: Stock
  now: Stock
  /** Spell → person. */
  running: Record<string, Record<string, Running>>
  /** person → stat → everything that could count for it, each with the spell it comes from. */
  parts: Record<string, Record<string, CountedPart[]>>
  /** Higher is better at hitting and at standing in front. */
  front: Record<string, number>
  scores: Record<string, Record<string, number>>
  calm: GameState
  content: Content
}

export const prepSettings = (deps: Pick<RunDeps, 'settings'>): RunSettings['prepare'] => ({ ...SETTINGS.prepare, ...deps.settings?.prepare })
/** Whether the player has it: the game says so, or the story has opened it. */
export const mayPrepare = (world: Pick<StoryWorld, 'preparations'>, deps: Pick<RunDeps, 'settings'>): boolean => world.preparations.open ?? prepSettings(deps).open

// ---- what there is ----

/** The game as it is after a night, for planning: slots full, nobody hurt, and nothing on anybody that ends. */
function afterNight(state: GameState, content: Content, people: readonly string[]): GameState {
  const creatures = { ...state.creatures }
  for (const id of people) {
    const c = creatures[id]!
    creatures[id] = { ...c, damage: 0, abilityDamage: {}, negativeLevels: 0, resources: {}, spellbooks: Object.fromEntries(Object.entries(c.spellbooks).map(([book, it]) => [book, { ...it, spent: [], prepared: it.prepared.map((p) => ({ ...p, used: false })) }])) }
  }
  const passing = (it: Instance) => it.bearer.kind === 'creature' && people.includes(it.bearer.id) && it.source !== 'build' && (it.ends.length > 0 || it.id.includes('>') || content.feature(it.feature).kind === 'condition')
  return { ...state, encounter: null, creatures, instances: Object.fromEntries(Object.entries(state.instances).filter(([, it]) => !passing(it))) }
}
/** Lasts, helps, and can be done on the road. Whether it really leaves something is tried out. */
const mayServe = (action: Action): boolean => !action.toggle && (action.apply.length > 0 || action.handler !== undefined) && ['self', 'creature', 'creatures', 'burst'].includes(action.target.kind) && action.target.range !== 'weapon' && onlyInFight(action) === null && !isHarmful(action)
const roundsLeft = (ends: Instance['ends'], clock: number): number => Math.min(Infinity, ...ends.map((e) => (e.on === 'rounds' ? e.left : e.on === 'clock' ? e.at - clock : Infinity)))

const tried = new WeakMap<Content, Map<string, Gift[]>>()
/** Does it once on a copy and looks at what it leaves. So a spell with a script of its own needs no word about it here. */
function giftsOf(calm: GameState, content: Content, who: string, command: AnyCommand, targets: readonly string[], casterLevel: number): Gift[] {
  const known = tried.get(content) ?? new Map<string, Gift[]>()
  tried.set(content, known)
  const { progressions, scores } = calm.creatures[who]!
  const key = JSON.stringify([who, command, casterLevel, progressions, scores, targets])
  const old = known.get(key)
  if (old) return old
  let gifts: Gift[] = []
  let state = calm
  // Armor can spoil a spell, so one failure says nothing.
  for (let i = 0; i < 6 && gifts.length === 0; i++) {
    let result = execute(state, command, content)
    while (result.status === 'question') result = answer(result.state, (result.question.options.find((o) => o.id === 'no') ?? result.question.options[0]!).id, content)
    if (result.status === 'rejected') break
    const { instances, clock, dice } = result.state
    const left = Object.values(instances).filter((it) => !calm.instances[it.id] && !it.id.includes('>') && it.bearer.kind === 'creature')
    const one = targets.find((id) => id !== who && left.some((it) => it.bearer.id === id)) ?? targets.find((id) => left.some((it) => it.bearer.id === id))
    // What is over after one round is over before anybody has drawn a sword.
    gifts = left.filter((it) => it.bearer.id === one && roundsLeft(it.ends, clock) > 1 && !it.ends.some((e) => e.on === 'combat-end' || e.on === 'concentration')).map((it) => ({ feature: it.feature, state: it.state, rounds: roundsLeft(it.ends, clock) }))
    state = { ...calm, dice }
  }
  if (known.size > 2000) known.clear()
  known.set(key, gifts)
  return gifts
}
/** Whether somebody who causes it on a second one loses it on the first. Tried out, so that it follows from the rules of the effect. */
function isSingle(calm: GameState, content: Content, { who, gifts }: PrepWay, [one, other]: readonly string[]): boolean {
  if (one === undefined || other === undefined) return false
  const { feature, state } = gifts[0]!
  const has = (game: GameState) => Object.values(game.instances).some((it) => it.feature === feature && it.source === who && it.bearer.id === one)
  const first = change(calm, content, (w) => { w.applyFeature(one, feature, { source: who, state }) }).state
  return has(first) && !has(change(first, content, (w) => { w.applyFeature(other, feature, { source: who, state }) }).state)
}
/** With the switch of the game, what lasts for minutes a level holds until the next night. */
const holdsOn = (rounds: number, casterLevel: number, long: boolean): number => (long && rounds >= casterLevel * MINUTE ? Infinity : rounds)

interface Found { who: string; action: Action; shortcut: Shortcut; kind: SupplyKind; level: number | null; casterLevel: number; pool: string; of: number; book: string | null }
const poolOf = (kind: SupplyKind, who: string, what: string, level: number | null): string => (kind === 'shared' ? `${who} ${what} level ${level}` : `${who} ${what}`)
/** Every spell and ability somebody has that could serve, prepared today or not. */
function waysOf(calm: GameState, content: Content, who: string): Found[] {
  const found = look(calm, content, (w) => spellbooks(w, who).flatMap((book): Found[] => {
    const all = castable(w, who).filter((o) => o.book === book.id)
    const prepares = book.casting.kind === 'prepared'
    const mine = calm.creatures[who]!.spellbooks[book.id]
    const spells = prepares ? [...new Set([...preparable(w, who, book).filter((s) => s.level <= highestSlot(book)).map((s) => s.spell), ...(mine?.prepared ?? []).map((p) => p.spell), ...all.filter((o) => o.level === 0).map((o) => o.spell)])] : [...new Set(all.map((o) => o.spell))]
    return spells.flatMap((spell): Found[] => {
      const action = content.action(spell)
      const level = spellLevelIn(w, book, spell)
      if (level === null || !mayServe(action)) return []
      // A slot of a higher level is never taken by itself. Whoever has prepared it there has said so.
      const own = all.filter((o) => o.spell === spell && (prepares && level > 0 ? mine?.prepared.some((p) => p.spell === spell && p.level === o.level) : o.level === level))
      const kind: SupplyKind = level === 0 ? 'cantrip' : prepares ? 'prepared' : 'shared'
      if (level === 0 && own.length === 0) return []
      const of = own.reduce((sum, o) => sum + o.left, 0)
      if (kind === 'shared' && of === 0) return []
      const casterLevel = own[0]?.casterLevel ?? w.stat(who, 'caster-level', { casterLevel: book.casterLevel }).total
      return [{ who, action, kind, level, casterLevel, of, book: book.id, shortcut: { kind: 'spell', book: book.id, spell, level: own[0]?.level ?? level }, pool: poolOf(kind, who, kind === 'shared' ? book.id : `${book.id} ${spell}`, level) }]
    })
  }))
  for (const it of kit(calm, content, who)) {
    // Many at once: each of them is planned by itself.
    if (it.shortcut.kind === 'order') continue
    if (it.shortcut.kind !== 'action' || it.on !== null || it.problem !== null) continue
    const action = content.action(it.shortcut.action)
    if (!mayServe(action)) continue
    const casterLevel = look(calm, content, (w) => w.stat(who, 'level').total)
    found.push({ who, action, shortcut: it.shortcut, kind: it.left === null || !action.uses ? 'cantrip' : 'uses', level: null, casterLevel, of: it.left ?? Infinity, book: null, pool: poolOf('uses', who, action.uses ?? action.id, null) })
  }
  return found
}
/** How often everything can still be done in this state. */
function stockIn(state: GameState, content: Content, buffs: readonly PrepBuff[]): Stock {
  const stock: Stock = {}
  look(state, content, (w) => {
    const known = new Map<string, CastOption[]>()
    const all = (who: string) => { if (!known.has(who)) known.set(who, castable(w, who)); return known.get(who)! }
    for (const { id, ways } of buffs) for (const { who, kind, book, level, pool } of ways) {
      if (kind === 'cantrip') stock[pool] = Infinity
      else if (kind === 'uses') stock[pool] = Math.max(0, w.usesLeft(who, content.action(id).uses!))
      else stock[pool] = openings(w, who, book!, id, kind === 'shared' ? level : null, all(who)).reduce((sum, o) => sum + o.left, 0)
    }
  })
  return stock
}
/** Where a spell can be cast from, the lowest slot first. Not from slots other spells lie in. */
const openings = (w: World, who: string, book: string, spell: string, level: number | null, all = castable(w, who)) =>
  all.filter((o) => o.book === book && o.spell === spell && (level !== null ? o.level === level : o.level === 0 || w.creature(who).spellbooks[book]?.prepared.some((p) => p.spell === spell && p.level === o.level))).sort((a, b) => a.level - b.level)

/** Whatever changes what somebody can do or bear, and not only a number that always counts. */
const isMore = (f: Feature): boolean => f.when !== undefined || f.modifiers.some((m) => m.when) || f.rules.length + f.reductions.length + f.actions.length + f.features.length + f.attacks.length + f.reactions.length > 0 || Object.keys(f.on).length + Object.keys(f.resources).length > 0 || f.aura !== undefined
/** A stat for the whole family is looked at in one of it. */
const seenAs = (stat: string, content: Content): string | null => (stat === 'save.all' ? 'save.will' : stat === 'skill.all' ? content.ofKind('skill')[0]?.id ?? null : stat)
const MARK = 'prepared:'

/** What does not change while time goes by: who can do what, and what it is worth. Kept for the last party of a content, because it is asked for with every round of the clock. */
type Fixed = Pick<PrepBoard, 'buffs' | 'rested' | 'parts' | 'front' | 'scores'>
const lastOf = new WeakMap<Content, { key: string; fixed: Fixed }>()
export function prepBoard(world: Pick<StoryWorld, 'game' | 'places'>, deps: Pick<RunDeps, 'content' | 'settings'>): PrepBoard {
  const { content } = deps
  const { long, always } = prepSettings(deps)
  const state = world.game
  const people = activeParty(state).filter((id) => world.places[id])
  const calm = afterNight(state, content, people)
  const mine = (it: Instance) => it.bearer.kind === 'item' || people.includes(it.bearer.id)
  const key = JSON.stringify([long, always, people.map((id) => calm.creatures[id]), Object.values(calm.instances).filter(mine), Object.values(state.items).filter((it) => it.where.at === 'worn' && people.includes(it.where.creature))])
  const last = lastOf.get(content)
  const fixed = last?.key === key ? last.fixed : fixedFor(calm, content, people, long, always)
  if (fixed !== last?.fixed) lastOf.set(content, { key, fixed })
  const running: PrepBoard['running'] = {}
  const onSomebody = Object.values(state.instances).filter((it) => it.bearer.kind === 'creature' && it.source !== 'build')
  for (const { id, aim, ways } of fixed.buffs) {
    const { feature } = ways[0]!.gifts[0]!
    const ofTheirs = (who: string) => ((aim === 'self' ? ways.find((w) => w.who === who) : undefined) ?? ways[0]!).rounds
    running[id] = Object.fromEntries(onSomebody.filter((it) => it.feature === feature && people.includes(it.bearer.id)).map((it) => [it.bearer.id, { left: roundsLeft(it.ends, state.clock), of: ofTheirs(it.bearer.id), by: it.source }]))
  }
  return { people, ...fixed, now: stockIn(state, content, fixed.buffs), running, calm, content }
}
function fixedFor(calm: GameState, content: Content, people: readonly string[], long: boolean, always: boolean): Fixed {
  const byId = new Map<string, Found[]>()
  for (const who of people) for (const it of waysOf(calm, content, who)) byId.set(it.action.id, [...(byId.get(it.action.id) ?? []), it])
  const buffs = [...byId].flatMap(([id, all]): PrepBuff[] => {
    const { target, cost, rounds: whole } = all[0]!.action
    const aim = target.kind === 'self' ? 'self' : target.kind === 'burst' ? 'all' : target.kind === 'creatures' ? 'several' : 'one'
    const near = look(calm, content, (w) => people.filter((p) => all.some((it) => targetProblem(w, { actor: it.who, action: it.action, casterLevel: it.casterLevel }, p) === null)))
    const ways = all.flatMap((it): PrepWay[] => {
      const { who, shortcut, casterLevel } = it
      const targets = aim === 'self' ? [who] : aim === 'all' ? near : [near.find((p) => p !== who) ?? near[0]!].filter(Boolean)
      if (targets.length === 0) return []
      const command: AnyCommand = shortcut.kind === 'spell' ? { type: 'cast', actor: who, book: shortcut.book, spell: shortcut.spell, level: shortcut.level, ...(aim === 'self' ? {} : { targets }) } : { type: 'use', actor: who, action: id, ...(aim === 'self' ? {} : { targets }) }
      // The slot it is tried from, also if it is not prepared today.
      const ready = it.kind === 'prepared' ? withPrepared(calm, who, shortcut) : calm
      const gifts = giftsOf(ready, content, who, command, targets, casterLevel).map((g) => ({ ...g, rounds: holdsOn(g.rounds, casterLevel, long) }))
      if (gifts.length === 0) return []
      const count = aim === 'several' ? look(calm, content, (w) => maxTargets(w, { actor: who, action: it.action, casterLevel })) : 1
      return [{ who, kind: it.kind, level: it.level, casterLevel, pool: it.pool, of: it.of, book: it.book, gifts, rounds: Math.min(...gifts.map((g) => g.rounds)), count, takes: cost === '1-round' ? whole : 1 }]
    }).sort((a, b) => b.rounds - a.rounds || b.casterLevel - a.casterLevel || people.indexOf(a.who) - people.indexOf(b.who))
    const single = ways.length > 0 && (aim === 'one' || aim === 'several') && isSingle(calm, content, ways[0]!, near)
    return ways.length === 0 ? [] : [{ id, aim, single, ways, whom: aim === 'self' ? people.filter((p) => ways.some((w) => w.who === p)) : near, more: ways[0]!.gifts.some((g) => isMore(content.feature(g.feature))), always: always && !single && ways.some((w) => w.kind === 'cantrip') && !shines(all[0]!.action, content) }]
  })
  return { buffs, rested: stockIn(calm, content, buffs), ...valuesOf(calm, content, people, buffs) }
}
const withPrepared = (state: GameState, who: string, shortcut: Shortcut): GameState => {
  if (shortcut.kind !== 'spell') return state
  const c = state.creatures[who]!
  const book = c.spellbooks[shortcut.book]
  return book ? { ...state, creatures: { ...state.creatures, [who]: { ...c, spellbooks: { ...c.spellbooks, [shortcut.book]: { ...book, prepared: [{ spell: shortcut.spell, level: shortcut.level, used: false }] } } } } } : state
}
const instancesFor = (buff: PrepBuff, person: string, by: string | null): Instance[] => {
  const way = (buff.aim === 'self' ? buff.ways.find((w) => w.who === person) : buff.ways.find((w) => w.who === by)) ?? buff.ways[0]!
  return way.gifts.map((g, i): Instance => ({ id: `${MARK}${buff.id} ${person} ${i}`, feature: g.feature, bearer: { kind: 'creature', id: person }, source: way.who, ends: [], state: g.state }))
}
/** Everything that could be on everybody at once. What a plan does not want is left out when it is added up. */
function valuesOf(calm: GameState, content: Content, people: readonly string[], buffs: readonly PrepBuff[]): Pick<PrepBoard, 'parts' | 'front' | 'scores'> {
  const all = buffs.flatMap((b) => b.whom.flatMap((p) => instancesFor(b, p, null)))
  const state = { ...calm, instances: { ...calm.instances, ...Object.fromEntries(all.map((it) => [it.id, it])) } }
  const stats = [...new Set(buffs.flatMap((b) => b.ways[0]!.gifts.flatMap((g) => content.feature(g.feature).modifiers.map((m) => seenAs(m.stat, content)))))].filter((s) => s !== null)
  const parts = look(state, content, (w) => Object.fromEntries(people.map((p) => [p, Object.fromEntries(stats.flatMap((stat) => {
    try { return [[stat, w.stat(p, stat).parts]] } catch { return [] }
  }))])))
  const own = look(calm, content, (w) => people.map((p) => [p, w.stat(p, 'bab').total * 100 + w.stat(p, 'hp').total, Object.fromEntries(['str', 'dex', 'con', 'int', 'wis', 'cha'].map((a) => [a, calm.creatures[p]!.scores[a as 'str'] === null ? 0 : w.stat(p, `score.${a}`).total]))] as const))
  return { parts, front: Object.fromEntries(own.map(([p, n]) => [p, n])), scores: Object.fromEntries(own.map(([p, , s]) => [p, s])) }
}

// ---- the plan ----

const EMPTY: PrepLine = { on: [], by: null, when: null }
export const prepLine = (plan: PrepPlan, id: string): PrepLine => plan[id] ?? EMPTY
export const buffIn = (board: PrepBoard, id: string): PrepBuff | undefined => board.buffs.find((b) => b.id === id)
/** What costs nothing is for all the time. An hour or more is for the day. A round for each level is over in no time, so it is for the worst. Everything else waits for a fight. */
export function usualPart({ ways, always }: PrepBuff): PrepPart {
  if (always) return 'always'
  const { rounds, casterLevel } = ways[0]!
  return rounds >= HOUR ? 'day' : rounds <= casterLevel ? 'worst' : 'fight'
}
export const prepPart = (plan: PrepPlan, buff: PrepBuff): PrepPart => { const { when } = prepLine(plan, buff.id); return when === null || (when === 'always' && !buff.always) ? usualPart(buff) : when }
/** The order never depends on what is chosen, so nothing jumps under the thumb: what can be cast, what lasts longer, and then by name. */
export function prepLines({ buffs, content }: PrepBoard, plan: PrepPlan, part: PrepPart): PrepBuff[] {
  const has = ({ ways }: PrepBuff) => Number(ways.some((w) => w.of > 0))
  const name = (b: PrepBuff) => content.action(b.id).name
  return buffs.filter((b) => prepPart(plan, b) === part).sort((a, b) => has(b) - has(a) || (b.ways[0]!.rounds === a.ways[0]!.rounds ? 0 : b.ways[0]!.rounds - a.ways[0]!.rounds) || (name(a) < name(b) ? -1 : 1))
}
const upTo = (part: PrepPart) => PREP_PARTS.slice(0, PREP_PARTS.indexOf(part) + 1)
/** On so many at once it can be: one for each who can cast it, if they can keep it on one only. */
export const mostAtOnce = (plan: PrepPlan, { id, single, ways }: PrepBuff): number => (!single ? Infinity : prepLine(plan, id).by ? 1 : Math.max(1, new Set(ways.filter((w) => w.of > 0).map((w) => w.who)).size))
/** On whom it is planned: for what reaches everybody that is everybody, also whoever has come along since. Never more than can have it at once, whatever an old plan says. */
export function plannedOn(plan: PrepPlan, buff: PrepBuff): string[] {
  const { on } = prepLine(plan, buff.id)
  if (buff.aim === 'all') return on.length > 0 ? buff.whom : []
  const all = on.includes(EVERYBODY) ? buff.whom : buff.whom.filter((p) => on.includes(p))
  return buff.single ? all.slice(0, mostAtOnce(plan, buff)) : all
}
const plannedFor = (board: PrepBoard, plan: PrepPlan, person: string, part: PrepPart) => board.buffs.filter((b) => upTo(part).includes(prepPart(plan, b)) && plannedOn(plan, b).includes(person))

export interface PrepGain { stat: string; by: number; type: BonusType }
/** What a spell adds for somebody to what is planned beside it. `vain`: nothing at all, `because` of something that is as good already. */
export function prepWorth(board: PrepBoard, plan: PrepPlan, buff: PrepBuff, person: string): { gains: PrepGain[]; vain: boolean; because: string | null } {
  const { content, buffs } = board
  const mine = new Set(buff.ways[0]!.gifts.map((g) => g.feature))
  const beside = new Set(plannedFor(board, plan, person, prepPart(plan, buff)).filter((b) => b !== buff).flatMap((b) => b.ways[0]!.gifts.map((g) => g.feature)))
  const possible = new Set(buffs.flatMap((b) => b.ways[0]!.gifts.map((g) => g.feature)))
  const sourceOf = (p: CountedPart) => p.source.split('/')[0]!
  const gains: PrepGain[] = []
  let because: string | null = null
  const stats = new Set([...mine].flatMap((f) => content.feature(f).modifiers.filter((m) => !m.when).map((m) => m.stat)))
  for (const stat of stats) {
    const all = board.parts[person]?.[seenAs(stat, content) ?? ''] ?? []
    const without = stack(all.filter((p) => beside.has(sourceOf(p)) || (!possible.has(sourceOf(p)) && !mine.has(sourceOf(p)))))
    const own = all.filter((p) => mine.has(sourceOf(p)))
    const by = stack([...without.parts, ...own]).total - without.total
    if (by !== 0) gains.push({ stat, by, type: own[0]!.type })
    else if (own[0]) because ??= without.parts.find((p) => p.counts && p.type === own[0]!.type)?.label ?? null
  }
  const vain = !buff.more && !gains.some((g) => g.by > 0)
  return { gains, vain, because: vain ? because : null }
}

export interface PrepSums { ac: number; attack: number; fort: number; ref: number; will: number }
/** What everybody has with this part of the plan in place. Null: with nothing of it. */
export function prepSums(board: PrepBoard, plan: PrepPlan, part: PrepPart | null): Record<string, PrepSums> {
  const { calm, content, people, buffs } = board
  const on = part === null ? [] : buffs.filter((b) => upTo(part).includes(prepPart(plan, b))).flatMap((b) => plannedOn(plan, b).flatMap((p) => instancesFor(b, p, prepLine(plan, b.id).by)))
  return look({ ...calm, instances: { ...calm.instances, ...Object.fromEntries(on.map((it) => [it.id, it])) } }, content, (w) => Object.fromEntries(people.map((p) => [p, { ac: w.stat(p, 'ac').total, attack: w.stat(p, 'attack').total, fort: w.stat(p, 'save.fort').total, ref: w.stat(p, 'save.ref').total, will: w.stat(p, 'save.will').total }])))
}

/** A plan for whoever does not want to make one. It wastes nothing: only what helps, on whom it helps most, and at most half of what a level has. What helps skills alone is not for a fight. `only`: out of these. */
export function suggestedPlan(board: PrepBoard, only?: readonly string[]): PrepPlan {
  const plan: PrepPlan = {}
  const spent: Stock = {}
  const left = (w: PrepWay) => (w.kind === 'cantrip' ? Infinity : (w.kind === 'prepared' ? w.of : Math.max(1, Math.floor(w.of / 2)) * Math.sign(w.of)) - (spent[w.pool] ?? 0))
  for (const part of PREP_PARTS) for (const buff of prepLines(board, {}, part)) {
    if (only && !only.includes(buff.id)) continue
    const worth = new Map(buff.whom.map((p) => [p, prepWorth(board, plan, buff, p)]))
    const gains = (p: string) => worth.get(p)!.gains
    // What has a price, and what is no number, is for the player to decide. What one casts on oneself is always meant to help.
    if (!only && (part === 'fight' || part === 'worst') && helpsSkillsAlone(board.content.action(buff.id), board.content)) continue
    const good = buff.whom.filter((p) => !worth.get(p)!.vain && gains(p).every((g) => g.by > 0) && (gains(p).length > 0 || buff.aim === 'self'))
    const rank = (p: string) => { const score = gains(p).map((g) => /^score\.(.+)$/.exec(g.stat)?.[1]).find(Boolean); return score ? board.scores[p]![score]! : board.front[p]! }
    good.sort((a, b) => rank(b) - rank(a) || board.people.indexOf(a) - board.people.indexOf(b))
    const busy = new Set<string>()
    const take = (p: string): boolean => {
      const way = (buff.aim === 'self' ? buff.ways.filter((w) => w.who === p) : buff.ways).find((w) => left(w) >= 1 && !busy.has(w.who))
      if (way && buff.single) busy.add(way.who)
      if (way) spent[way.pool] = (spent[way.pool] ?? 0) + 1
      return way !== undefined
    }
    const on: string[] = []
    if (buff.aim === 'all') { if (good.length > 0 && take(good[0]!)) on.push(...buff.whom) }
    else if (buff.aim === 'several') { const count = buff.single ? 1 : buff.ways[0]!.count; for (let i = 0; i < good.length && take(good[i]!); i += count) on.push(...good.slice(i, i + count)) }
    else for (const p of good) if (take(p)) on.push(p)
    if (on.length > 0) plan[buff.id] = { on: board.people.filter((p) => on.includes(p)), by: null, when: null }
  }
  return plan
}
/** What is there before the player has changed anything: what the game says. It goes along with the party. */
export const firstPlan = (board: PrepBoard, deps: Pick<RunDeps, 'settings'>): PrepPlan => { const { first } = prepSettings(deps); return first === 'suggestion' ? suggestedPlan(board) : suggestedPlan(board, first) }

// ---- what is to be done ----

export interface PrepCast { buff: string; by: string; on: string[]; /** Rounds after the beginning. */ round: number; takes: number }
export interface PrepMiss { buff: string; on: string[]; /** Who should have done it. */ by: string[]; why: string }
export interface PrepWork { casts: PrepCast[]; misses: PrepMiss[]; rounds: number; /** What is left afterwards. */ left: Stock }

export const holdsNow = (board: PrepBoard, buff: string, person: string): Running | null => { const it = board.running[buff]?.[person]; return it && (it.left === Infinity || it.left > it.of * (board.buffs.find((b) => b.id === buff)?.ways.every((w) => w.kind === 'cantrip') ? RENEW_FREE : RENEW)) ? it : null }
/** What of this part and the ones before it is not in place, without what is kept up anyway. All of them cast at the same time, long spells first and of the same length those that cost nothing, and all are ready at the same moment, so that short ones lose least. `rested`: as if nothing were in place and every slot full. */
export function prepWork(board: PrepBoard, plan: PrepPlan, part: PrepPart, { rested = false, stock, holding }: { rested?: boolean; stock?: Stock; holding?: (buff: string, person: string) => boolean } = {}): PrepWork {
  const left = { ...(stock ?? (rested ? board.rested : board.now)) }
  const there = holding ?? ((buff: string, person: string) => !rested && holdsNow(board, buff, person) !== null)
  const queues: Record<string, { cast: PrepCast; long: number; free: boolean }[]> = {}
  const misses: PrepMiss[] = []
  for (const buff of upTo(part).filter((p) => p !== 'always').flatMap((p) => prepLines(board, plan, p))) {
    const line = prepLine(plan, buff.id)
    const wanted = plannedOn(plan, buff)
    const open = wanted.filter((p) => !there(buff.id, p))
    // Whoever keeps it on somebody of the plan would end it there with the next one.
    const busy = new Set(buff.single ? wanted.filter((p) => !open.includes(p)).map((p) => board.running[buff.id]?.[p]?.by) : [])
    const able = (p: string) => (buff.aim === 'self' ? buff.ways.filter((w) => w.who === p) : line.by ? buff.ways.filter((w) => w.who === line.by) : buff.ways)
    const without: string[] = []
    while (open.length > 0) {
      const way = able(open[0]!).filter((w) => left[w.pool]! > 0 && !busy.has(w.who)).sort((a, b) => (b.rounds === a.rounds ? 0 : b.rounds - a.rounds) || b.casterLevel - a.casterLevel || (left[a.pool] === left[b.pool] ? 0 : left[b.pool]! - left[a.pool]!))[0]
      const on = buff.aim === 'all' ? (open.splice(0), [...buff.whom]) : open.splice(0, buff.aim === 'several' && !buff.single ? way?.count ?? 1 : 1)
      if (!way) { without.push(...on); continue }
      left[way.pool]!--
      if (buff.single) busy.add(way.who)
      ;(queues[way.who] ??= []).push({ cast: { buff: buff.id, by: way.who, on, round: 0, takes: way.takes }, long: way.rounds, free: way.kind === 'cantrip' })
    }
    if (without.length > 0) {
      const all = buff.aim === 'self' ? without.flatMap(able) : able(without[0]!)
      misses.push({ buff: buff.id, on: without, by: [...new Set(all.map((w) => w.who))], why: all.length === 0 ? 'nobody of you can cast it' : all.every((w) => w.kind === 'prepared' && w.of === 0) ? 'not prepared' : all.every((w) => w.kind === 'uses') ? 'no use left' : 'no such spell left' })
    }
  }
  const lengthOf = (q: { cast: PrepCast }[]) => q.reduce((sum, { cast }) => sum + cast.takes, 0)
  const rounds = Math.max(0, ...Object.values(queues).map(lengthOf))
  const casts = Object.values(queues).flatMap((q) => {
    let at = rounds - lengthOf(q)
    return q.sort((a, b) => (b.long === a.long ? Number(b.free) - Number(a.free) : b.long - a.long)).map(({ cast }) => { at += cast.takes; return { ...cast, round: at - 1 } })
  }).sort((a, b) => a.round - b.round)
  return { casts, misses, rounds, left }
}
/** Armor class of everybody now, and once this is cast. What runs out and is renewed counts once. */
export function prepAhead(state: GameState, { buffs, content, people }: PrepBoard, casts: readonly PrepCast[]): Record<string, { from: number; to: number }> {
  const read = (s: GameState) => look(s, content, (w) => people.map((p) => w.stat(p, 'ac').total))
  const coming = casts.flatMap((c) => { const buff = buffs.find((b) => b.id === c.buff)!; return c.on.flatMap((p) => instancesFor(buff, p, c.by)) })
  const renewed = new Set(coming.map((it) => `${it.feature} ${it.bearer.id}`))
  const [now, then] = [read(state), read({ ...state, instances: { ...Object.fromEntries(Object.entries(state.instances).filter(([, it]) => !renewed.has(`${it.feature} ${it.bearer.id}`))), ...Object.fromEntries(coming.map((it) => [it.id, it])) } })]
  return Object.fromEntries(people.map((p, i) => [p, { from: now[i]!, to: then[i]! }]))
}
/** Most fights anybody is told about. */
export const MANY_FIGHTS = 9
/** For so many fights the spells are enough after a night, once the day is prepared. */
export function fightsWorth(board: PrepBoard, plan: PrepPlan): number {
  const short = new Set(prepLines(board, plan, 'fight').map((b) => b.id))
  const day = prepWork(board, plan, 'day', { rested: true })
  if (!board.buffs.some((b) => short.has(b.id) && plannedOn(plan, b).length > 0)) return 0
  let stock = day.left
  for (let n = 0; n < MANY_FIGHTS; n++) {
    const it = prepWork(board, plan, 'fight', { stock, holding: (buff) => !short.has(buff) })
    if (it.misses.length > 0) return n
    stock = it.left
  }
  return MANY_FIGHTS
}

// ---- doing it ----

export interface PartyPrepared { world: StoryWorld; /** What happened, round by round. */ rounds: RunEvent[][]; casts: PrepCast[]; misses: PrepMiss[]; /** Rounds that have gone by. */ took: number }
const oneRound = (state: GameState, content: Content): GameState => change(state, content, (w) => {
  w.state.clock += 1
  w.countDown(1, () => true)
  w.removeWhere((ends) => ends.on === 'clock' && ends.at <= w.state.clock, 'over')
}).state
/** Does what is missing. Every spell goes the same way as if somebody had cast it from the bar, so it costs the same and can fail the same. */
export function prepareParty(world: StoryWorld, deps: RunDeps, plan: PrepPlan, part: PrepPart): PartyPrepared {
  const { content } = deps
  const board = prepBoard(world, deps)
  const { casts, misses, rounds } = prepWork(board, plan, part)
  const { time } = prepSettings(deps)
  const missed = [...misses]
  const did: PrepCast[] = []
  const events: RunEvent[][] = []
  // Time goes by here in whole rounds for everybody, also for a party that goes round by round.
  let now: StoryWorld = { ...world, rounds: null }
  for (let round = 0; round < rounds; round++) {
    const here: RunEvent[] = []
    for (const cast of casts.filter((c) => c.round === round)) {
      const buff = buffIn(board, cast.buff)!
      const way = buff.ways.find((w) => w.who === cast.by)!
      const slot = way.book === null ? null : look(now.game, content, (w) => openings(w, cast.by, way.book!, buff.id, way.kind === 'shared' ? way.level : null).find((o) => o.left > 0))
      const shortcut: Shortcut | null = way.book === null ? { kind: 'action', action: buff.id } : slot ? { kind: 'spell', book: way.book, spell: buff.id, level: slot.level } : null
      const done = shortcut ? doDeed(now, deps, cast.by, shortcut, buff.aim === 'self' || buff.aim === 'all' ? [] : cast.on) : { ok: false as const, because: 'no such spell left' }
      if (!done.ok) { missed.push({ buff: buff.id, on: cast.on, by: [cast.by], why: done.because }); continue }
      now = done.world
      here.push(...done.events)
      const { feature } = way.gifts[0]!
      const without = cast.on.filter((p) => !Object.values(now.game.instances).some((it) => it.feature === feature && it.bearer.id === p))
      if (without.length < cast.on.length) did.push(cast)
      if (without.length > 0) missed.push({ buff: buff.id, on: without, by: [cast.by], why: without.length === cast.on.length ? 'the spell went wrong' : 'too far away' })
    }
    events.push(here)
    if (time && round < rounds - 1) now = { ...now, game: oneRound(now.game, content) }
  }
  return { world: { ...now, rounds: world.rounds && { gone: {} } }, rounds: events, casts: did, misses: missed, took: time ? rounds : 0 }
}

// ---- what a save knows ----

/** Reads what was kept. What cannot be read is as if it had never been said. */
export function readPreparations(raw: unknown): Preparations {
  const it = (raw ?? {}) as Partial<Preparations>
  const plan = it.plan && typeof it.plan === 'object' ? Object.fromEntries(Object.entries(it.plan).filter(([, l]) => Array.isArray(l?.on)).map(([id, l]) => [id, { on: l.on.filter((p) => typeof p === 'string'), by: typeof l.by === 'string' ? l.by : null, when: PREP_PARTS.find((p) => p === l.when) ?? null }])) : null
  return { open: typeof it.open === 'boolean' ? it.open : null, plan, nights: it.nights !== false }
}
