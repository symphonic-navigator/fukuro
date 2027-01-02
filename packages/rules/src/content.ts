// Collects content packs, checks them, and answers questions about definitions.
import { z } from 'zod'
import { evalExpr, exprNames, type Expr } from './expr.ts'
import { MOMENTS, type Moment, type Moments } from './moments.ts'
import { RULES, STATS, TAGS, closest, lookupName, type NameInfo, type RuleInfo } from './registry.ts'
import {
  ABILITIES, SCHEMAS, kindOf, KINDS, type Action, type Ancestry, type Archetype, type Background, type CreatureDef, type Definition, type DifficultyDef, type DifficultyRow, type Feature,
  type Item, type Kind, type KindDef, type Leaning, type Listener, type Progression, type Skill, type MeaningDef, type TermDef, type TraitDef, type When,
  PatternSchema, FeatureSchema, bareId, type Pattern, type NaturalAttack, type SlotDef, type DamageTypeDef, type Duration, type SchoolDef, type CoinDef, type MoodDef, type ReadyHero, type HeroKind, type Reaction, type Ground, type Trap,
} from './schema.ts'
import { ExperienceSchema, type Experience, type ExperienceSettings } from './experience.ts'
import { fill, lay, type Written } from './layers.ts'
import type { Offer, ReactionContext } from './reactions.ts'
import type { ActionContext, HandlerContext, World } from './world.ts'
import type { Json } from './schema.ts'

/** What a script on the ground knows when it says something about itself. Nothing of it can be changed. */
export interface Telling<P = unknown> {
  params: P
  /** Whom it is told about. */
  who: string
  /** What this ground remembers of them, and what it remembers for all. */
  each: Readonly<Record<string, Json>>
  state: Readonly<Record<string, Json>>
}
export interface Handler<M extends Moment = Moment, P extends z.ZodType = z.ZodType> {
  type: 'moment'
  name: string
  moments: readonly M[]
  doc: string
  params: P
  run(ctx: HandlerContext<z.infer<P>>, event: Moments[M], moment: M): void
  /** On the ground: a few words for whoever points at it, such as "again in 3 rounds". What it does is found out without it. */
  tells?(view: Telling<z.infer<P>>): string | null
  /** What its params mean in numbers. See Amounts. */
  amounts?(params: z.infer<P>): readonly Amounts[]
  /** The code itself, if `run` only wraps it. The fingerprint is made of it. */
  text?: string
}
/**
 * What the params of a handler mean in numbers, for the line that tells a player what a feature comes to for their hero. Dice and values stay as they are written:
 * whoever asks works them out, and leaves out what does not depend on the hero. `is` and `to` are words, such as "damage" and "on the check". `lasts`: so many rounds. `gives`: a feature it puts on somebody, with this state.
 */
export type Amounts = { is: string; dice?: string | undefined; times?: Expr | undefined; bonus?: Expr | undefined } | { adds: Expr; to: string } | { lasts: Expr } | { gives: string; state?: Record<string, Expr> | undefined; dc?: Expr | undefined }
/** What an action handler gets when it is asked how long its work lasts: who does it, with which action. */
export interface Lasts<P = unknown> { readonly w: World; readonly self: string; readonly action: Action; readonly params: P }
export interface ActionHandler<P extends z.ZodType = z.ZodType> {
  type: 'action'
  name: string
  doc: string
  params: P
  run(ctx: ActionContext<z.infer<P>>): void
  /** Why this cannot be done to them, or null. Everybody who has to know asks it: the preview, the minds of enemies, and the rules before it is done. Only reads. */
  refuses?(ctx: ActionContext<z.infer<P>>, target: string): string | null
  /** What it would fall short of against them, though it can be done, or null: they are what it is made for. Such as a blow that goes on, with nobody to go on to. Only reads. */
  lacks?(ctx: ActionContext<z.infer<P>>, target: string): string | null
  /** `run` leaves nothing to a die or to somebody else: it always works on whoever it reaches. The interface shows 100% then. */
  certain?: true
  /** How long the main thing that `run` leaves behind lasts, for the card of the skill. `rolled`: so many rounds, or hours, by these dice. Only reads. */
  lasts?(it: Lasts<z.infer<P>>): Duration | { rolled: string; of?: 'rounds' | 'hours' } | null
  /** What its params mean in numbers. See Amounts. */
  amounts?(params: z.infer<P>): readonly Amounts[]
  text?: string
}
/** The code behind a reaction, in halves: what it could do, and doing it. */
export interface ReactionHandler<M extends Moment = Moment, P extends z.ZodType = z.ZodType> {
  type: 'reaction'
  name: string
  moments: readonly M[]
  doc: string
  params: P
  /** Whether somebody could ever do it, for the page where it is set, such as only those who cast spells. Without it: whoever has it. */
  able?(ctx: ReactionContext<z.infer<P>>): boolean
  /** Before anybody is asked, once for each who can pay for it. Dice may fall here, such as to recognise a spell. */
  notice?(ctx: ReactionContext<z.infer<P>>, event: Moments[M], moment: M): void
  /** What could be done, or nothing: it cannot help. Only reads. */
  offer(ctx: ReactionContext<z.infer<P>>, event: Moments[M], moment: M): Offer | readonly Offer[] | null
  /** Does it. The cost and the uses are paid already. */
  run(ctx: ReactionContext<z.infer<P>>, event: Moments[M], offer: Offer, moment: M): void
  /** It was offered, and they let it pass. */
  passed?(ctx: ReactionContext<z.infer<P>>, event: Moments[M], moment: M): void
  text?: string
}
export type AnyHandler = Handler<any, any> | ActionHandler<any> | ReactionHandler<any, any>

const NoParams = z.strictObject({})
type NoParams = typeof NoParams

/** Code that runs at one or more moments. `params` describes what content may pass in. */
export function defineHandler<const M extends Moment, P extends z.ZodType = NoParams>(definition: {
  name: string
  on: M | readonly M[]
  doc: string
  params?: P
  run(ctx: HandlerContext<z.infer<P>>, event: Moments[M], moment: M): void
  tells?(view: Telling<z.infer<P>>): string | null
  /** What its params mean in numbers. See Amounts. */
  amounts?(params: z.infer<P>): readonly Amounts[]
}): Handler<M, P> {
  const moments = (Array.isArray(definition.on) ? definition.on : [definition.on]) as readonly M[]
  return { type: 'moment', name: definition.name, moments, doc: definition.doc, params: (definition.params ?? NoParams) as P, run: definition.run, ...(definition.tells ? { tells: definition.tells } : {}), ...(definition.amounts ? { amounts: definition.amounts } : {}) }
}
/** Code that runs as part of an action or spell, after its building blocks. */
export function defineActionHandler<P extends z.ZodType = NoParams>(definition: Omit<ActionHandler<P>, 'type' | 'params' | 'text'> & { params?: P }): ActionHandler<P> {
  const { params = NoParams as unknown as P, ...rest } = definition
  return { type: 'action', ...rest, params }
}

/** Something somebody may do when something happens. See docs/cookbook/add-a-reaction.md. */
export function defineReaction<const M extends Moment, P extends z.ZodType = NoParams>(definition: Omit<ReactionHandler<M, P>, 'type' | 'moments' | 'params'> & { on: M | readonly M[]; params?: P }): ReactionHandler<M, P> {
  const { on, params = NoParams as unknown as P, ...rest } = definition
  return { type: 'reaction', ...rest, params, moments: asList(on as M | M[]) }
}

/** Packs lie on top of each other: a later one says anew or changes what earlier ones have, see layers.ts. */
export interface ContentPack {
  name: string
  /** Raw definitions, usually read from YAML. They may name layers of their own. */
  definitions: Written[]
  handlers?: AnyHandler[]
  stats?: Record<string, NameInfo>
  rules?: Record<string, RuleInfo>
  /** Some of its code asks for what lies around the rules, see withOutside(). Without such code nobody hands it over. */
  outside?: boolean
  /** Ids of definitions from earlier packs that this one leaves out. */
  without?: string[]
  /** The curve and the awards of a game. Later packs win, setting by setting. */
  experience?: ExperienceSettings
}
export interface Issue {
  source: string
  id: string
  path: string
  message: string
}

export interface Content {
  readonly fingerprint: string
  readonly handlers: ReadonlyMap<string, AnyHandler>
  readonly stats: Record<string, NameInfo>
  readonly rules: Record<string, RuleInfo>
  readonly experience: Experience
  /** Whether any code asks for what lies around the rules. */
  readonly outside: boolean
  has(id: string): boolean
  /** Whatever has this id, or nothing. */
  find(id: string): Definition | undefined
  all(): Definition[]
  ofKind<K extends Kind>(kind: K): DefinitionOf<K>[]
  tagged(tag: string): Feature[]
  feature(id: string): Feature
  action(id: string): Action
  item(id: string): Item
  progression(id: string): Progression
  archetype(id: string): Archetype
  ancestry(id: string): Ancestry
  background(id: string): Background
  creature(id: string): CreatureDef
  kind(id: string): KindDef
  trait(id: string): TraitDef
  meaning(id: string): MeaningDef
  term(id: string): TermDef
  leaning(id: string): Leaning
  readonly slots: readonly SlotDef[]
  /** The most valuable first. */
  readonly coins: readonly CoinDef[]
  /** By its bare name, such as "fire". */
  isPhysical(damageType: string): boolean
  damageType(name: string): DamageTypeDef | undefined
  school(name: string): SchoolDef | undefined
  /** The light of a scene by its bare name, such as "cellar". */
  mood(name: string): MoodDef | undefined
  readonly leanings: readonly Leaning[]
  reaction(id: string): Reaction
  ground(id: string): Ground
  trap(id: string): Trap
  /** Those that answer a moment. */
  reactionsAt(moment: Moment): readonly Reaction[]
  /** The skill that counts under this name ("climb" or "skill.climb"): itself or the one that replaces it. Null if this game does without it. */
  skill(name: string): Skill | null
  /** The names of a skill and of all it replaces, such as ["athletics", "climb", "swim"]. */
  skillNames(id: string): readonly string[]
  /** Types of creatures a skill knows about, with those of the skills it replaces. */
  studies(id: string): readonly string[]
  /** All versions of a creature, itself included: those that are, at any distance, under the same one. */
  kin(id: string): readonly string[]
}
export type DefinitionOf<K extends Kind> = K extends 'feature' ? Feature : K extends 'action' ? Action : K extends 'item' ? Item
  : K extends 'class' | 'path' ? Progression : K extends 'archetype' ? Archetype : K extends 'ancestry' ? Ancestry : K extends 'background' ? Background : K extends 'skill' ? Skill : K extends 'leaning' ? Leaning : K extends 'kind' ? KindDef : K extends 'trait' ? TraitDef : K extends 'slot' ? SlotDef : K extends 'damage-type' ? DamageTypeDef : K extends 'school' ? SchoolDef : K extends 'coin' ? CoinDef : K extends 'mood' ? MoodDef : K extends 'hero' ? ReadyHero : K extends 'hero-kind' ? HeroKind : K extends 'reaction' ? Reaction : K extends 'ground' ? Ground : K extends 'trap' ? Trap : K extends 'difficulty' ? DifficultyDef : K extends 'difficulty-row' ? DifficultyRow : K extends 'meaning' ? MeaningDef : K extends 'term' ? TermDef : CreatureDef

export class ContentError extends Error {
  readonly issues: Issue[]
  constructor(issues: Issue[]) {
    super(issues.map(formatIssue).join('\n'))
    this.name = 'ContentError'
    this.issues = issues
  }
}
export const formatIssue = (issue: Issue): string =>
  `${issue.source}: ${issue.id}${issue.path ? ` → ${issue.path}` : ''}: ${issue.message}`

/** Checks all packs together and returns everything that is wrong, instead of stopping at the first problem. */
export function checkContent(packs: ContentPack[]): { content: Content | null; issues: Issue[] } {
  const issues: Issue[] = []
  const definitions = new Map<string, Definition>()
  const sources = new Map<string, string>()
  const handlers = new Map<string, AnyHandler>()
  const stats = Object.assign({}, STATS, ...packs.map((pack) => pack.stats ?? {})) as Record<string, NameInfo>
  const rules = Object.assign({}, RULES, ...packs.map((pack) => pack.rules ?? {})) as Record<string, RuleInfo>
  /** Every skill there ever was, also those left out: content may go on naming them. */
  const skills = new Set<string>()
  const patterns = new Map<string, Pattern>()

  const bottom = packs.find((pack) => pack.definitions.length > 0)
  const laid = lay(packs.flatMap((pack): Written[] => {
    const own = pack === bottom ? {} : { layer: pack.name }
    return [...(pack.without ? [{ data: { without: pack.without }, source: pack.name, ...own }] : []), ...pack.definitions.map((it) => ({ source: pack.name, ...own, ...it }))]
  }), { bottom: bottom?.name ?? '', near: closest })
  issues.push(...laid.faults)
  /** Creatures as they were written. A version takes what it does not say from the one it is under. */
  const written = new Map<string, Raw>()
  for (const { data } of laid.definitions) if (isRaw(data) && typeof data['id'] === 'string' && /^(creature|ground|action)\./.test(data['id'])) written.set(data['id'], data)

  for (const pack of packs) {
    const own = new Set<string>()
    for (const handler of pack.handlers ?? []) {
      if (own.has(handler.name)) issues.push({ source: pack.name, id: handler.name, path: '', message: 'this handler name is already taken' })
      own.add(handler.name)
      handlers.set(handler.name, handler)
    }
  }
  for (const pack of packs) for (const { data } of pack.definitions) if (isRaw(data) && typeof data['id'] === 'string' && kindOf(data['id']) === 'skill') skills.add(data['id'])
  for (const { data, source = '' } of laid.definitions) {
    const id = typeof data === 'object' && data !== null && 'id' in data && typeof data.id === 'string' ? data.id : '(no id)'
    const kind = kindOf(id)
    if (!kind) {
      issues.push({ source, id, path: 'id', message: `every definition needs an id that begins with ${KINDS.map((k) => `${k}.`).join(', ')}` })
      continue
    }
    const pattern = kind === 'item' && 'each' in (data as object)
    const schema = pattern ? PatternSchema : SCHEMAS[kind]
    const result = schema.safeParse(kind === 'creature' ? versionOf(data as Raw, written) : kind === 'ground' ? likeOf(data as Raw, written) : kind === 'action' ? asSpell(data as Raw, written) : data)
    if (!result.success) {
      for (const issue of result.error.issues) issues.push({ source, id, path: issue.path.join('.'), message: explain(issue, schema) })
      continue
    }
    if (pattern) {
      if (patterns.has(id) || definitions.has(id)) issues.push({ source, id, path: 'id', message: `already defined in ${sources.get(id)}` })
      patterns.set(id, result.data as Pattern)
      sources.set(id, source)
      continue
    }
    if (definitions.has(id) || patterns.has(id)) issues.push({ source, id, path: 'id', message: `already defined in ${sources.get(id)}` })
    definitions.set(id, result.data as Definition)
    sources.set(id, source)
    if (id === 'skill.all') issues.push({ source, id, path: 'id', message: 'this name stands for all skills together' })
  }

  for (const pattern of patterns.values()) {
    const report = (path: string, message: string) => issues.push({ source: sources.get(pattern.id)!, id: pattern.id, path, message })
    for (const spell of pattern.except) if (!definitions.has(spell)) report('except', `there is no "${spell}"`)
    const unknown = [pattern.price, pattern.reader?.dc].flatMap((e) => (e === undefined ? [] : exprNames(e))).find((name) => name !== 'spell.level' && name !== 'caster.level')
    if (unknown !== undefined) { report('', `the value "${unknown}" is not known here, only spell.level and caster.level`); continue }
    for (const item of itemsOf(pattern, definitions)) {
      if (definitions.has(item.id)) continue
      definitions.set(item.id, item)
      sources.set(item.id, sources.get(pattern.id)!)
    }
  }
  const names = gatherNames(definitions, skills)
  for (const definition of definitions.values()) {
    const report = (path: string, message: string) =>
      issues.push({ source: sources.get(definition.id)!, id: definition.id, path, message })
    if (definition.text?.startsWith('Say in one or two short sentences')) report('text', 'still has the placeholder from "pnpm new"')
    checkReferences(definition, (id) => definitions.has(id) || skills.has(id), definitions.keys(), report)
    checkMeaning(definition, { definitions, handlers, stats, rules, ...names }, report)
  }
  const replaced = replacedSkills(definitions, (id, message) => issues.push({ source: sources.get(id)!, id, path: 'replaces', message }))
  const experience = ExperienceSchema.safeParse(Object.assign({}, ...packs.map((pack) => pack.experience ?? {})))
  for (const issue of experience.error?.issues ?? []) issues.push({ source: 'experience', id: issue.path.join('.') || 'the curve', path: '', message: issue.message })
  if (issues.length > 0 || !experience.success) return { content: null, issues }
  const studies = new Map<string, string[]>()
  for (const definition of definitions.values()) if (kindOf(definition.id) === 'skill') { const id = replaced.get(definition.id) ?? definition.id; studies.set(id, [...new Set([...(studies.get(id) ?? []), ...(definition as Skill).studies])]) }
  for (const id of replaced.keys()) definitions.delete(id)
  return { content: makeContent(definitions, handlers, stats, rules, replaced, studies, experience.data, packs.some((pack) => pack.outside)), issues }
}

/** How much of their life the casters of a list give to magic: their highest spells, for each level it took. */
function devotion(list: string, classes: readonly Progression[]): number {
  return Math.max(0, ...classes.filter(({ casting }) => casting?.list === list).map(({ casting }) => {
    const top = Math.max(...Object.keys(casting!.slots).map(Number))
    return (casting!.slots[top]!.length - 1) / top
  }))
}
/** The level a spell has on a scroll or in a wand. Those who live for magic make them, so the lists of bards and rangers count only for spells nobody else has. Of lists alike in that the lowest level counts. */
export function madeAt({ lists }: { lists: Record<string, number> }, classes: readonly Progression[]): number {
  const all = Object.entries(lists).map(([list, level]) => ({ level, much: devotion(list, classes) }))
  const most = Math.max(...all.map((it) => it.much))
  return all.length === 0 ? 1 : Math.min(...all.filter((it) => it.much === most).map((it) => it.level))
}
/** What a pattern stands for: one item for each spell, written down by the lowest caster who could. */
function itemsOf({ each: _, upTo, except, price, reader, ...item }: Pattern, definitions: Map<string, Definition>): Item[] {
  const classes = [...definitions.values()].filter((it) => kindOf(it.id) === 'class') as Progression[]
  return [...definitions.values()].flatMap((definition): Item[] => {
    const { spell, id, name } = definition as Action
    if (kindOf(id) !== 'action' || !spell || except.includes(id)) return []
    const level = madeAt(spell, classes)
    if (level > upTo) return []
    const caster = Math.max(1, 2 * level - 1)
    const worth = (expr: Expr) => evalExpr(expr, (value) => (value === 'caster.level' ? caster : Math.max(0.5, level)))
    const words = (text: string) => text.replaceAll('{spell}', name)
    return [{
      ...item, id: `${item.id}-of-${id.slice('action.'.length)}`, name: words(item.name), ...(item.text === undefined ? {} : { text: words(item.text) }), use: id, useLevel: caster,
      ...(price === undefined ? {} : { price: worth(price) }), ...(reader ? { reader: { ...reader, dc: Math.floor(worth(reader.dc)) } } : {}),
    }]
  })
}

/** Which skill has taken the place of which, followed to the end. */
function replacedSkills(definitions: Map<string, Definition>, report: (id: string, message: string) => void): Map<string, string> {
  const direct = new Map<string, string>()
  for (const definition of definitions.values()) {
    if (kindOf(definition.id) !== 'skill') continue
    for (const old of (definition as Skill).replaces) {
      if (direct.has(old)) report(definition.id, `"${old}" is already replaced by "${direct.get(old)}"`)
      direct.set(old, definition.id)
    }
  }
  const final = new Map<string, string>()
  for (const old of direct.keys()) {
    let id = old
    for (let steps = 0; direct.has(id); steps++) {
      if (steps > direct.size) { report(direct.get(old)!, 'skills replace each other in a circle'); return final }
      id = direct.get(id)!
    }
    final.set(old, id)
  }
  return final
}

export function buildContent(packs: ContentPack[]): Content {
  const { content, issues } = checkContent(packs)
  if (!content) throw new ContentError(issues)
  return content
}

type Raw = Record<string, unknown>
const isRaw = (data: unknown): data is Raw => typeof data === 'object' && data !== null && !Array.isArray(data)
/** What is not written is taken from the creature it is under. Groups of numbers are filled up one by one, features come on top, everything else is replaced. */
function versionOf(data: Raw, written: ReadonlyMap<string, Raw>, seen: readonly unknown[] = []): Raw {
  const under = written.get(String(data['under']))
  if (!under || seen.includes(under)) return data
  const from = versionOf(under, written, [...seen, data])
  const result: Raw = { ...from, ...data }
  for (const key of ['scores', 'saves', 'skills']) if (isRaw(from[key]) && isRaw(data[key])) result[key] = { ...from[key], ...data[key] }
  const list = (one: Raw, key: string): unknown[] => (Array.isArray(one[key]) ? one[key] : [])
  result['features'] = [...new Set([...list(from, 'features').filter((f) => !list(data, 'without').includes(f)), ...list(data, 'features')])]
  // Said once, and only of the one it was said of.
  if (!('without' in data)) delete result['without']
  if (!('fame' in data) && 'fame' in from) result['fame'] = from['fame']
  return result
}

/** A ground that is like another one, with what is different. A listener is said anew as a whole, or two handlers would share their params. */
function likeOf(data: Raw, written: ReadonlyMap<string, Raw>, seen: readonly unknown[] = []): Raw {
  const other = written.get(String(data['like']))
  if (!other || other === data || seen.includes(other)) return data
  const { variant: _, ...below } = likeOf(other, written, [...seen, data])
  const result = fill(below, data)
  if (isRaw(data['on'])) for (const [moment, listeners] of Object.entries(data['on'])) if (listeners !== null) (result['on'] as Raw)[moment] = listeners
  return result
}

/** An action that is like another one, with what is different. Whoever can do what a spell does is no caster for that, so it is no spell unless it says so. */
function asSpell(data: Raw, written: ReadonlyMap<string, Raw>, seen: readonly unknown[] = []): Raw {
  const other = written.get(String(data['like']))
  if (!other || other === data || seen.includes(other)) return data
  const { spell: _, ...below } = asSpell(other, written, [...seen, data])
  return fill(below, data)
}

function explain(issue: z.core.$ZodIssue, schema: z.ZodType): string {
  if (issue.code === 'unrecognized_keys') {
    const allowed = Object.keys((schema as z.ZodObject).shape)
    return issue.keys.map((key) => {
      const guess = issue.path.length === 0 ? closest(key, allowed) : undefined
      return `"${key}" is not known here${guess ? `, did you mean "${guess}"?` : issue.path.length === 0 ? `; allowed: ${allowed.join(', ')}` : ''}`
    }).join('; ')
  }
  if (issue.code === 'invalid_value') return `must be one of: ${issue.values.join(', ')}`
  return issue.message
}

const REFERENCE = new RegExp(`^(?:${KINDS.join('|')})\\.[a-z0-9][a-z0-9-]*$`)
function checkReferences(definition: Definition, exists: (id: string) => boolean, all: Iterable<string>, report: (path: string, message: string) => void): void {
  const walk = (value: unknown, path: string): void => {
    if (typeof value === 'string') {
      for (const id of value.split(':')) {
        if (!REFERENCE.test(id) || exists(id)) continue
        const guess = closest(id, all)
        report(path, `"${id}" does not exist${guess ? `, did you mean "${guess}"?` : ''}`)
      }
    } else if (Array.isArray(value)) value.forEach((entry, index) => walk(entry, `${path}.${index}`))
    else if (typeof value === 'object' && value !== null) {
      for (const [key, entry] of Object.entries(value)) {
        // Values such as "class.fighter" are arithmetic, and free text may contain anything.
        if (['name', 'text', 'value', 'state', 'max', 'min', 'add', 'at-least', 'rule', 'stat'].includes(key)) continue
        walk(entry, path ? `${path}.${key}` : key)
      }
    }
  }
  walk({ ...definition, id: undefined }, '')
}

const VALUE_NAMES = ['level', 'bab', 'hp', 'mythic.tier', 'caster.level', 'spell.level', 'speed.base', 'climbed', 'allies-beside', 'ranks', 'base.fort', 'base.ref', 'base.will', 'fighting', 'casting']
const VALUE_FAMILIES = ['class.', 'path.', 'mod.', 'casting-mod.', 'score.', 'state.', 'stat.', 'rule.', 'uses.', 'param.', 'leaning.', 'worn.']

interface Names { resources: Set<string>; tags: Set<string>; states: Map<string, Set<string>>; skills: Set<string>; leanings: Set<string>; touches: Set<string>; companions: Set<string> }
/** The kinds of land that something in the rules knows: what a feature that asks for `terrain: $choice` can be chosen for, and what others name. A scene can only be one of these. */
export function terrainsOf(definitions: Iterable<Definition>): Set<string> {
  const lands = new Set<string>()
  for (const definition of definitions) {
    if (kindOf(definition.id) !== 'feature') continue
    const { asks = {} } = definition as Feature
    JSON.stringify(definition, (key, value: unknown) => {
      if (key === 'terrain') for (const land of asList(value as string | string[])) for (const name of land === '$choice' ? Object.keys(asks) : [land]) lands.add(name)
      return value
    })
  }
  return lands
}
/** Names that content makes up itself and uses in other places. */
function gatherNames(definitions: Map<string, Definition>, skillIds: Set<string>): Names {
  const resources = new Set<string>()
  const tags = new Set([...Object.keys(TAGS), ...[...definitions.keys()].filter((id) => kindOf(id) === 'damage-type' || kindOf(id) === 'school').map(bareId), ...ABILITIES.map((a) => `ability-check.${a}`), ...skillIds])
  const states = new Map<string, Set<string>>()
  const addState = (id: string, keys: string[]) => keys.forEach((key) => states.set(id, (states.get(id) ?? new Set()).add(key)))
  for (const definition of definitions.values()) {
    tags.add(definition.id)
    definition.tags.forEach((tag) => tags.add(tag))
    const kind = kindOf(definition.id)
    if (kind === 'feature') {
      const feature = definition as Feature
      Object.keys(feature.resources).forEach((name) => resources.add(name))
      addState(feature.id, Object.keys(feature.state))
      // A feature lent by an aura reads the state of the one who lends it.
      if (feature.aura) addState(feature.aura.feature, Object.keys(feature.state))
    } else if (kind === 'ground') {
      const ground = definition as Ground
      addState(ground.id, Object.keys(ground.state))
      if (ground.gives) addState(ground.gives, Object.keys(ground.state))
    } else if (kind === 'trap') addState(definition.id, Object.keys((definition as Trap).state))
    else if (kind === 'action') {
      const action = definition as Action
      action.spell?.descriptors.forEach((tag) => tags.add(tag))
      action.apply.forEach(({ feature, state }) => addState(feature, Object.keys(state)))
    }
  }
  const companions = new Set([...definitions.values()].flatMap((d) => (kindOf(d.id) === 'feature' ? [(d as Feature).brings?.as ?? []].flat() : [])))
  return { resources, tags, states, companions, skills: new Set([...skillIds].map(bareSkill)), leanings: new Set([...definitions.keys()].filter((id) => kindOf(id) === 'leaning')),
    touches: new Set([...definitions.values()].flatMap((d) => (kindOf(d.id) === 'damage-type' ? [bareId(d.id)] : kindOf(d.id) === 'ground' ? (d as Ground).touches ?? [] : []))) }
}
const bareSkill = (id: string): string => id.slice('skill.'.length)
/** What actions put into the state of the features they apply. */
const GIVEN_STATE = ['casterLevel', 'spellLevel', 'dc', 'spell', 'choice', 'depth']

function checkMeaning(
  definition: Definition,
  known: { definitions: Map<string, Definition>; handlers: Map<string, AnyHandler>; stats: Record<string, NameInfo>; rules: Record<string, RuleInfo> } & Names,
  report: (path: string, message: string) => void,
): void {
  const ownState = new Set([...GIVEN_STATE, ...(known.states.get(definition.id) ?? [])])
  const oneOf = (name: string, all: Set<string>, path: string, what: string) => {
    if (all.has(name)) return
    const guess = closest(name, all)
    report(path, `there is no ${what} "${name}"${guess ? `, did you mean "${guess}"?` : ''}`)
  }
  const value = (expr: Expr | undefined, path: string, more: readonly string[] = []) => {
    if (expr === undefined) return
    for (const asked of exprNames(expr)) {
      const name = asked.startsWith('master.') ? asked.slice('master.'.length) : asked
      if (more.includes(name)) continue
      const family = VALUE_FAMILIES.find((prefix) => name.startsWith(prefix))
      if (family === 'uses.') { oneOf(name.slice(5), known.resources, path, 'resource'); continue }
      if (family === 'state.') { oneOf(name.slice(6), ownState, path, 'state in this feature called'); continue }
      if (family === 'worn.') { oneOf(name.slice(5), known.tags, path, 'tag'); continue }
      if (family === 'leaning.') { oneOf(name, known.leanings, path, 'leaning'); continue }
      const fine = VALUE_NAMES.includes(name)
        || (family === 'mod.' || family === 'score.' ? (ABILITIES as readonly string[]).includes(name.slice(family.length)) : family === 'stat.' ? lookupName(known.stats, name.slice(5)) !== undefined : family !== undefined)
      if (fine && name.startsWith('stat.skill.') && name !== 'stat.skill.all') oneOf(name.slice('stat.skill.'.length), known.skills, path, 'skill')
      if (!fine) {
        const guess = closest(name, [...VALUE_NAMES, ...ABILITIES.map((a) => `mod.${a}`)])
        report(path, `the value "${name}" is not known${guess ? `, did you mean "${guess}"?` : `; known: ${[...VALUE_NAMES, ...VALUE_FAMILIES.map((f) => `${f}…`), 'master.… (the same of the master of a companion)'].join(', ')}`}`)
      }
    }
  }
  const handler = (name: string, path: string, params: unknown, moment?: string, type: AnyHandler['type'] = moment === undefined ? 'action' : 'moment') => {
    const found = known.handlers.get(name)
    if (!found) {
      const guess = closest(name, known.handlers.keys())
      return report(path, `there is no handler "${name}"${guess ? `, did you mean "${guess}"?` : ''}`)
    }
    if (found.type !== type || (moment !== undefined && found.type !== 'action' && !(found.moments as readonly string[]).includes(moment))) {
      return report(path, `the handler "${name}" ${found.type === 'action' ? 'is for actions, not for moments' : found.type !== type && found.type === 'reaction' ? 'is for a reaction, see docs/cookbook/add-a-reaction.md' : `works at ${found.moments.join(', ')}${moment ? `, not at ${moment}` : ', not in an action'}`}`)
    }
    const { uses } = params as { uses?: unknown }
    if (typeof uses === 'string') oneOf(uses, known.resources, `${path}.params.uses`, 'resource')
    const result = found.params.safeParse(params)
    if (!result.success) {
      for (const issue of (result.error as z.ZodError).issues) report(`${path}.params${issue.path.length ? `.${issue.path.join('.')}` : ''}`, issue.message)
    }
  }
  const condition = (when: When | undefined, path: string): void => {
    if (!when) return
    when.all?.forEach((w, i) => condition(w, `${path}.all.${i}`))
    when.any?.forEach((w, i) => condition(w, `${path}.any.${i}`))
    condition(when.not, `${path}.not`)
    for (const tag of asList(when.tag ?? [])) if (tag !== '$choice') oneOf(tag, known.tags, `${path}.tag`, 'tag')
    when['at-least']?.forEach((v) => value(v, `${path}.at-least`))
    for (const key of ['companion', 'is-companion'] as const) if (when[key] !== undefined) oneOf(when[key], known.companions, `${path}.${key}`, 'feature that brings a companion as')
  }
  const statName = (name: string, path: string) => {
    if (name.startsWith('skill.') && name !== 'skill.all') return oneOf(bareSkill(name), known.skills, path, 'skill')
    if (lookupName(known.stats, name)) return
    const guess = closest(name, Object.keys(known.stats))
    report(path, `there is no stat "${name}"${guess ? `, did you mean "${guess}"?` : ''}`)
  }

  /** One of the lists of the game, by its bare name. */
  const listed = (kind: Kind, name: string, path: string, what: string) => {
    if (!known.definitions.has(`${kind}.${name}`)) oneOf(name, new Set([...known.definitions.keys()].filter((id) => kindOf(id) === kind).map(bareId)), path, what)
  }
  const attacks = (list: readonly NaturalAttack[]) => {
    list.forEach((a, i) => a.types.forEach((type) => listed('damage-type', type, `attacks.${i}.types`, 'damage type')))
    if (list[0]?.against !== undefined) report('attacks.0.against', 'takes the place of the attack above it, and there is none')
  }

  /** What stands there about later levels has to belong to something. */
  const ahead = (it: Pick<Progression, 'ahead' | 'choices'>, its?: Progression) => it.ahead.forEach(({ of }, i) => {
    if (of !== undefined && !of.startsWith('feature.') && !it.choices[of] && !its?.choices[of]) report(`ahead.${i}.of`, `there is no choice "${of}"`)
  })

  const listenersOf = (on: Partial<Record<string, Listener | Listener[]>>) => {
    for (const [moment, listeners] of Object.entries(on)) {
      if (!listeners) continue
      const info = (MOMENTS as Record<string, (typeof MOMENTS)[Moment] | undefined>)[moment]
      if (!info) {
        const guess = closest(moment, Object.keys(MOMENTS))
        report(`on.${moment}`, `there is no moment "${moment}"${guess ? `, did you mean "${guess}"?` : ''}`)
        continue
      }
      for (const listener of asList(listeners)) {
        if (listener.as !== undefined && listener.as !== 'anyone' && !info.roles.includes(listener.as)) {
          report(`on.${moment}.as`, `"${listener.as}" is no role here; possible: ${[...info.roles, 'anyone'].join(', ')}`)
        }
        condition(listener.when, `on.${moment}.when`)
        handler(listener.handler, `on.${moment}.handler`, listener.params, moment)
      }
    }
  }

  const noCircle = (message: string) => {
    const seen = new Set([definition.id])
    for (let id = (definition as KindDef | CreatureDef).under; id !== undefined; id = (known.definitions.get(id) as KindDef | CreatureDef | undefined)?.under) {
      if (seen.has(id)) return report('under', message)
      seen.add(id)
    }
  }
  switch (kindOf(definition.id)) {
    case 'hero': case 'hero-kind': {
      (definition as ReadyHero | HeroKind).skills.forEach((skill, i) => oneOf(skill, known.skills, `skills.${i}`, 'skill'))
      break
    }
    case 'feature': {
      const feature = definition as Feature
      condition(feature.when, 'when')
      feature.modifiers.forEach((modifier, i) => {
        statName(modifier.stat, `modifiers.${i}.stat`)
        value(modifier.value, `modifiers.${i}.value`)
        condition(modifier.when, `modifiers.${i}.when`)
      })
      feature.rules.forEach((change, i) => {
        const rule = lookupName(known.rules, change.rule)
        if (!rule) {
          const guess = closest(change.rule, Object.keys(known.rules))
          report(`rules.${i}.rule`, `there is no rule "${change.rule}"${guess ? `, did you mean "${guess}"?` : ''}`)
        } else if (change.set !== undefined && typeof change.set !== typeof rule.default) {
          report(`rules.${i}.set`, `"${change.rule}" needs a ${typeof rule.default}`)
        } else if (rule.values && !rule.values.includes(String(change.set))) {
          report(`rules.${i}.set`, `"${change.rule}" is one of ${rule.values.join(', ')}`)
        } else if (change.add !== undefined && typeof rule.default !== 'number') {
          report(`rules.${i}.add`, `"${change.rule}" is not a number, use set`)
        }
        value(change.add, `rules.${i}.add`)
        condition(change.when, `rules.${i}.when`)
      })
      feature.reductions.forEach((reduction, i) => value(reduction.amount, `reductions.${i}.amount`))
      feature.prerequisites.forEach((needed, i) => {
        const other = 'feature' in needed && needed.same ? known.definitions.get(needed.feature) as Feature | undefined : undefined
        if (other && !other.asks && !JSON.stringify({ ...other, text: '' }).includes('$choice')) report(`prerequisites.${i}.same`, `nobody says what ${other.name} is for`)
      })
      for (const [name, resource] of Object.entries(feature.resources)) value(resource.max, `resources.${name}.max`)
      if (feature.aura) {
        value(feature.aura.radius, 'aura.radius')
        condition(feature.aura.when, 'aura.when')
        // An aura asks who is an ally, and that depends on who is their own master.
        const lent = known.definitions.get(feature.aura.feature)
        if (lent && 'rules' in lent && (lent as Feature).rules.some((r) => r.rule === 'control')) report('aura.feature', `an aura cannot take over anybody. Let "${feature.aura.feature}" be applied, for example at round.started`)
      }
      if (feature.brings) {
        value(feature.brings.level, 'brings.level')
        const its = known.definitions.get(feature.brings.class) as Progression | undefined
        if (its && !its.companion) report('brings.class', `${its.name} is a class for heroes. One for companions says "companion: true"`)
      }
      attacks(feature.attacks)
      listenersOf(feature.on)
      break
    }
    case 'reaction': {
      const it = definition as Reaction
      const info = (MOMENTS as Record<string, (typeof MOMENTS)[Moment] | undefined>)[it.on]
      condition(it.when, 'when')
      if (it.uses !== undefined) oneOf(it.uses, known.resources, 'uses', 'resource')
      if (it.limit && !it.limit.steps.some(({ from }) => from === it.limit!.start)) report('limit.start', 'has to be the "from" of one of the steps')
      if (!info) {
        const guess = closest(it.on, Object.keys(MOMENTS))
        report('on', `there is no moment "${it.on}"${guess ? `, did you mean "${guess}"?` : ''}`)
        break
      }
      if (info.reads) report('on', `nothing happens at ${it.on}, something is only worked out there`)
      const role = it.as?.replace(/^(ally|enemy) of /, '')
      if (role !== undefined && it.as !== 'anyone' && !info.roles.includes(role)) report('as', `"${it.as}" is nobody here; possible: ${info.roles.flatMap((r) => [r, `ally of ${r}`, `enemy of ${r}`]).join(', ')}, anyone`)
      handler(it.handler, 'handler', it.params, it.on, 'reaction')
      break
    }
    case 'ground': {
      const ground = definition as Ground
      for (const type of Object.keys(ground.touched)) {
        const guess = known.touches.has(type) ? undefined : closest(type, known.touches)
        if (guess) report(`touched.${type}`, `nothing touches with "${type}", did you mean "${guess}"?`)
      }
      if (ground.spreads && !ground.touches) report('spreads', 'needs "touches": what it reaches out with')
      if (ground.variant !== undefined) {
        const of = ground.like === undefined ? undefined : (known.definitions.get(ground.like) as Ground | undefined)
        if (ground.like === undefined) report('variant', 'needs "like": which ground it is a version of')
        else if (of?.variant !== undefined) report('like', `"${ground.like}" is a version itself. Say of which ground this is one`)
        for (const other of known.definitions.values()) {
          if (kindOf(other.id) !== 'ground' || other.id >= ground.id) continue
          const it = other as Ground
          if (it.like === ground.like && it.variant === ground.variant) report('variant', `"${it.id}" is the ${ground.variant} version of "${ground.like}" already`)
        }
      }
      if (ground.free && ground.difficult) report('free', 'is difficult as well. Say "difficult: false"')
      if (ground.then && ground.lasts === undefined) report('then', 'needs "lasts": how many rounds until then')
      for (let id = ground.like, seen = [ground.id]; id !== undefined; id = (known.definitions.get(id) as Ground | undefined)?.like) {
        if (seen.includes(id)) { report('like', 'these grounds are like each other, in a circle'); break }
        seen.push(id)
      }
      if (ground.deep) {
        value(ground.deep.feet, 'deep.feet')
        value(ground.deep.climb.dc, 'deep.climb.dc')
        value(ground.deep.save, 'deep.save')
        oneOf(bareSkill(ground.deep.climb.skill), known.skills, 'deep.climb.skill', 'skill')
        if (ground.in === 'air') report('deep', 'only the floor can have a pit in it')
        if (ground.gives === undefined) report('gives', 'whoever is in a pit needs a feature that keeps them there and lets them climb, such as feature.in-a-pit')
      }
      const lent = ground.gives && (known.definitions.get(ground.gives) as Feature | undefined)
      if (lent && lent.rules.some((r) => r.rule === 'control')) report('gives', `a ground cannot take over anybody. Let "${ground.gives}" be applied at ground.felt`)
      listenersOf(ground.on)
      break
    }
    case 'trap': {
      const trap = definition as Trap
      oneOf(trap.notice.skill, known.skills, 'notice.skill', 'skill')
      if (trap.disarm) oneOf(trap.disarm.skill, known.skills, 'disarm.skill', 'skill')
      for (const moment of Object.keys(trap.on)) if (moment in MOMENTS && !moment.startsWith('trap.')) report(`on.${moment}`, 'a trap hears only of itself: trap.triggered, trap.sprung, trap.disarmed')
      listenersOf(trap.on)
      break
    }
    case 'class':
    case 'path':
      (definition as Progression).skills.forEach((name, i) => oneOf(name, known.skills, `skills.${i}`, 'skill'))
      ahead(definition as Progression)
      for (const [base, expr] of Object.entries((definition as Progression).bases ?? {})) value(expr, `bases.${base}`, ['own'])
      break
    case 'archetype': {
      const { of } = definition as Archetype
      const its = known.definitions.get(of) as Progression | undefined
      if (its) ahead(definition as Archetype, its)
      if (its) (definition as Archetype).without.forEach((choice, i) => { if (!its.choices[choice]) report(`without.${i}`, `${its.name} has no choice "${choice}"; there are: ${Object.keys(its.choices).join(', ') || 'none'}`) })
      for (const [i, more] of (definition as Archetype).ahead.entries()) for (const name of more.instead) if (its && !its.ahead.some((it) => it.name === name)) report(`ahead.${i}.instead`, `${its.name} has nothing ahead called "${name}"`)
      break
    }
    case 'creature':
      Object.keys((definition as CreatureDef).skills).forEach((name) => oneOf(name, known.skills, `skills.${name}`, 'skill'))
      for (const [i, name] of ((definition as CreatureDef).wishes?.skills ?? []).entries()) oneOf(name, known.skills, `wishes.skills.${i}`, 'skill')
      attacks((definition as CreatureDef).attacks);
      (definition as CreatureDef).equipment.forEach((it, i) => { if (it.slot !== undefined) listed('slot', it.slot, `equipment.${i}.slot`, 'slot') })
      noCircle('these creatures are versions of each other, in a circle')
      break
    case 'kind':
      noCircle('the kinds stand under each other in a circle')
      break
    case 'skill':
      listenersOf((definition as Skill).on)
      break
    case 'term': {
      const { of } = definition as TermDef
      const about = of === undefined ? undefined : known.definitions.get(of)
      if (of !== undefined && !about) report('of', `there is no ${of}`)
      else if (about && !about.text) report('of', `${of} has no text that could explain anything`)
      break
    }
    case 'leaning': {
      const leaning = definition as Leaning
      leaningProblems(leaning, report)
      const others = [...known.definitions.values()].filter((d) => kindOf(d.id) === 'leaning' && d.id !== leaning.id && d.id < leaning.id) as Leaning[]
      for (const axis of ['GE', 'LC']) {
        const same = others.find((o) => [leaning, o].every((l) => l.alignment.some((a) => axis.includes(a.letter))))
        if (same) report('alignment', `${same.id} decides about ${axis[0]} and ${axis[1]} already. Let this one push it instead, see docs/cookbook/add-a-leaning.md`)
      }
      const seam = leaning.seam && others.find((o) => o.seam)
      if (seam) report('seam', `the seam belongs to ${seam.id} already`)
      listenersOf(leaning.on)
      break
    }
    case 'action': {
      const action = definition as Action
      for (let id = action.like, seen = [action.id]; id !== undefined; id = (known.definitions.get(id) as Action | undefined)?.like) {
        if (seen.includes(id)) { report('like', 'these actions are like each other, in a circle'); break }
        seen.push(id)
      }
      if (action.target.range !== 'touch' && action.target.range !== 'weapon') value(action.target.range, 'target.range')
      value(action.target.size, 'target.size')
      value(action.target.count, 'target.count')
      value(action.shots, 'shots')
      value(action.save?.dc, 'save.dc')
      if (action.spell) listed('school', action.spell.school, 'spell.school', 'school')
      action.damage.forEach((d, i) => { listed('damage-type', d.type, `damage.${i}.type`, 'damage type'); value(d.times, `damage.${i}.times`); value(d.bonus, `damage.${i}.bonus`) })
      value(action.heal?.times, 'heal.times')
      value(action.heal?.bonus, 'heal.bonus')
      if (action.aid) {
        oneOf(bareSkill(action.aid.skill), known.skills, 'aid.skill', 'skill')
        value(action.aid.dc, 'aid.dc')
        value(action.aid.tools?.bonus, 'aid.tools.bonus')
        if (action.target.kind !== 'creature') report('target.kind', 'first aid is for one creature')
      }
      condition(action.needs?.when, 'needs.when')
      value(action.worth, 'worth')
      if (action.uses) oneOf(action.uses, known.resources, 'uses', 'resource')
      if (action.handler) handler(action.handler, 'handler', action.params)
      if (['burst', 'cone', 'line'].includes(action.target.kind) && action.target.size === undefined) report('target.size', 'an area needs a size in feet')
      if (action.save && !action.spell && action.save.dc === undefined) report('save.dc', 'an action that is not a spell must say its DC')
      break
    }
    case 'item': {
      const item = definition as Item
      const places = [...known.definitions.values()].filter((d) => kindOf(d.id) === 'slot').flatMap((d) => (d as SlotDef).takes ?? [bareId(d.id)])
      if (item.slot !== 'none') oneOf(item.slot, new Set([...places, 'none']), 'slot', 'slot that takes')
      item.weapon?.types.forEach((type) => listed('damage-type', type, 'weapon.types', 'damage type'))
      if (item.weapon?.kind !== undefined) {
        const kind = known.definitions.get(item.weapon.kind) as Item | undefined
        if (kind && !kind.weapon) report('weapon.kind', `${kind.name} is no weapon`)
        else if (item.weapon.kind === item.id || kind?.weapon?.kind !== undefined) report('weapon.kind', 'a kind is a weapon of the rulebook, and not of a kind itself')
      }
      if (item.slot === 'weapon' && !item.weapon) report('weapon', 'a weapon needs its weapon values')
      if (item.reader?.skill !== undefined) oneOf(bareSkill(item.reader.skill), known.skills, 'reader.skill', 'skill')
      if ((item.reader || item.teaches) && (!item.use || !(known.definitions.get(item.use) as Action | undefined)?.spell)) report('use', 'only a spell can be read or taught')
      if (item.goods && item.price === undefined) report('price', 'goods are there to be sold, so they need a price')
      if (item.goods && item.fits) report('goods', 'what belongs to something in the world cannot be sold')
      if (item.note && !item.text) report('text', 'a note needs the words that stand on it')
      if (item.note && (item.slot !== 'none' || item.use || item.goods)) report('note', 'a note lies in the library, so it cannot be worn, used or meant for sale')
      if ((item.slot === 'armor' || item.slot === 'shield') && !item.armor) report('armor', 'armor and shields need their armor values')
      break
    }
  }
}

function leaningProblems({ min, max, start, steps, alignment }: Leaning, report: (path: string, message: string) => void): void {
  if (min >= max) report('min', 'has to be less than max')
  if (start < min || start > max) report('start', `has to lie between ${min} and ${max}`)
  const reach = (from: number, until: number, path: string) => {
    if (from === until) report(path, 'from and until are the same, so it would flicker: put them apart')
    for (const n of [from, until]) if (n < min || n > max) report(path, `${n} is never reached: it has to lie between ${min} and ${max}`)
  }
  steps.forEach((s, i) => {
    reach(s.from, s.until, `steps.${i}`)
    if (steps.findIndex((o) => o.id === s.id) !== i) report(`steps.${i}.id`, `there is another step "${s.id}"`)
    if (s.paint !== undefined && s.look === undefined) report(`steps.${i}.look`, 'what is painted needs a name')
  })
  alignment.forEach((a, i) => {
    reach(a.from, a.until, `alignment.${i}`)
    // Otherwise somebody good would begin at a place where nobody is good.
    if (a.at !== undefined && (a.from > a.until ? a.at < a.from || a.at > max : a.at > a.from || a.at < min)) report(`alignment.${i}.at`, `has to lie between ${a.from} and ${a.from > a.until ? max : min}`)
  })
}

export const asList = <T>(value: T | T[]): T[] => (Array.isArray(value) ? value : [value])
export type { Listener }

function makeContent(definitions: Map<string, Definition>, handlers: Map<string, AnyHandler>, stats: Record<string, NameInfo>, rules: Record<string, RuleInfo>, replaced: Map<string, string>, studies: Map<string, string[]>, experience: Experience, outside: boolean): Content {
  const get = (id: string, ...kinds: Kind[]): Definition => {
    const found = definitions.get(id)
    if (!found || !kinds.includes(kindOf(id)!)) throw new Error(`there is no ${kinds.join(' or ')} "${id}"`)
    return found
  }
  const byTag = new Map<string, Feature[]>()
  for (const definition of definitions.values()) {
    if (kindOf(definition.id) !== 'feature') continue
    for (const tag of definition.tags) byTag.set(tag, [...(byTag.get(tag) ?? []), definition as Feature])
  }
  const leanings = [...definitions.values()].filter((d) => kindOf(d.id) === 'leaning') as Leaning[]
  const slots = [...definitions.values()].filter((d) => kindOf(d.id) === 'slot') as SlotDef[]
  const coins = ([...definitions.values()].filter((d) => kindOf(d.id) === 'coin') as CoinDef[]).sort((a, b) => b.worth - a.worth)
  const byKind = new Map<string | undefined, Definition[]>()
  for (const d of definitions.values()) {
    const alike = byKind.get(kindOf(d.id))
    if (alike) alike.push(d)
    else byKind.set(kindOf(d.id), [d])
  }
  const physical = new Set([...definitions.values()].filter((d) => kindOf(d.id) === 'damage-type' && (d as DamageTypeDef).physical).map((d) => bareId(d.id)))
  /** What stands in the state for a piece of ground or a trap is an effect like any other: this is its definition. */
  const grounds = new Map(([...definitions.values()].filter((d) => kindOf(d.id) === 'ground' || kindOf(d.id) === 'trap') as (Ground | Trap)[]).map(({ id, name, text, tags, glyph, state, on }) => [id, FeatureSchema.parse({ id: 'feature.x', name, text, tags, glyph, state, on, kind: 'spell-effect' })]).map(([id, it]) => [id, { ...(it as Feature), id }] as [string, Feature]))
  const reactions = new Map<string, Reaction[]>()
  for (const it of definitions.values()) if (kindOf(it.id) === 'reaction') reactions.set((it as Reaction).on, [...(reactions.get((it as Reaction).on) ?? []), it as Reaction])
  const names = new Map<string, string[]>()
  for (const id of definitions.keys()) if (kindOf(id) === 'skill') names.set(id, [bareSkill(id)])
  for (const [old, id] of replaced) names.get(id)!.push(bareSkill(old))
  const root = (id: string): string => { const { under } = definitions.get(id) as CreatureDef; return under === undefined ? id : root(under) }
  const families = new Map<string, string[]>()
  for (const id of definitions.keys()) if (kindOf(id) === 'creature') families.set(root(id), [...(families.get(root(id)) ?? []), id])
  const kin = new Map([...families.values()].flatMap((family) => family.map((id) => [id, family] as const)))
  return {
    fingerprint: fingerprint(definitions, handlers, experience),
    outside,
    handlers, stats, rules, experience,
    has: (id) => definitions.has(id),
    find: (id) => definitions.get(id),
    all: () => [...definitions.values()],
    ofKind: (kind) => [...(byKind.get(kind) ?? [])] as never[],
    tagged: (tag) => byTag.get(tag) ?? [],
    feature: (id) => grounds.get(id) ?? (get(id, 'feature') as Feature),
    ground: (id) => get(id, 'ground') as Ground,
    trap: (id) => get(id, 'trap') as Trap,
    action: (id) => get(id, 'action') as Action,
    item: (id) => get(id, 'item') as Item,
    progression: (id) => get(id, 'class', 'path') as Progression,
    archetype: (id) => get(id, 'archetype') as Archetype,
    ancestry: (id) => get(id, 'ancestry') as Ancestry,
    background: (id) => get(id, 'background') as Background,
    creature: (id) => get(id, 'creature') as CreatureDef,
    kind: (id) => get(id, 'kind') as KindDef,
    trait: (id) => get(id, 'trait') as TraitDef,
    meaning: (id) => get(id, 'meaning') as MeaningDef,
    term: (id) => get(id, 'term') as TermDef,
    leaning: (id) => get(id, 'leaning') as Leaning,
    reaction: (id) => get(id, 'reaction') as Reaction,
    reactionsAt: (moment) => reactions.get(moment) ?? [],
    leanings, slots, coins,
    isPhysical: (type) => physical.has(type),
    damageType: (name) => definitions.get(`damage-type.${name}`) as DamageTypeDef | undefined,
    school: (name) => definitions.get(`school.${name}`) as SchoolDef | undefined,
    mood: (name) => definitions.get(`mood.${name}`) as MoodDef | undefined,
    skill(name) {
      const id = name.startsWith('skill.') ? name : `skill.${name}`
      return (definitions.get(replaced.get(id) ?? id) as Skill | undefined) ?? null
    },
    skillNames: (id) => names.get(id) ?? [],
    studies: (id) => studies.get(id) ?? [],
    kin: (id) => kin.get(id) ?? [id],
  }
}

/** Changes whenever content or handler code changes, so that an open question is not replayed with different rules. */
function fingerprint(definitions: Map<string, Definition>, handlers: Map<string, AnyHandler>, experience: Experience): string {
  let a = 0x811c9dc5
  let b = 0x1b873593
  const feed = (text: string) => {
    for (let i = 0; i < text.length; i++) {
      a = Math.imul(a ^ text.charCodeAt(i), 0x01000193)
      b = Math.imul(b ^ text.charCodeAt(i), 0x85ebca6b)
      b ^= b >>> 13
    }
  }
  for (const id of [...definitions.keys()].sort()) feed(JSON.stringify(definitions.get(id)))
  for (const name of [...handlers.keys()].sort()) { const it = handlers.get(name)!; feed(name + (it.text ?? String(it.run) + (it.type === 'reaction' ? String(it.offer) + String(it.notice) : ''))) }
  feed(JSON.stringify(experience))
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')
}

export { evalExpr }
/** The features that come along with one: its own, and those of what it was chosen for. */
export const broughtBy = (content: Content, feature: string, choice: unknown): string[] => {
  const { features, asks } = content.feature(feature)
  return typeof choice === 'string' && asks?.[choice] ? [...features, ...asks[choice].features] : features
}
/** What somebody can say a feature is for, see `asks`. One that stands on another for the same thing asks what that one asks. */
export const asksOf = (content: Content, feature: Feature): Feature['asks'] => feature.asks ?? feature.prerequisites.flatMap((it) => ('feature' in it && it.same ? [content.feature(it.feature).asks] : [])).find((it) => it !== undefined)
