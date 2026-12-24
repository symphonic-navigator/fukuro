// Collects content packs, checks them, and answers questions about definitions.
import { z } from 'zod'
import { evalExpr, exprNames, type Expr } from './expr.ts'
import { MOMENTS, type Moment, type Moments } from './moments.ts'
import { RULES, STATS, TAGS, closest, lookupName, type NameInfo, type RuleInfo } from './registry.ts'
import {
  ABILITIES, SCHEMAS, kindOf, KINDS, type Action, type Ancestry, type Archetype, type CreatureDef, type Definition, type Feature,
  type Item, type Kind, type Listener, type Progression, type When,
  DAMAGE_TYPES, SCHOOLS,
} from './schema.ts'
import type { ActionContext, HandlerContext } from './world.ts'

export interface Handler<M extends Moment = Moment, P extends z.ZodType = z.ZodType> {
  type: 'moment'
  name: string
  moments: readonly M[]
  doc: string
  params: P
  run(ctx: HandlerContext<z.infer<P>>, event: Moments[M], moment: M): void
}
export interface ActionHandler<P extends z.ZodType = z.ZodType> {
  type: 'action'
  name: string
  doc: string
  params: P
  run(ctx: ActionContext<z.infer<P>>): void
}
export type AnyHandler = Handler<any, any> | ActionHandler<any>

const NoParams = z.strictObject({})
type NoParams = typeof NoParams

/** Code that runs at one or more moments. `params` describes what content may pass in. */
export function defineHandler<const M extends Moment, P extends z.ZodType = NoParams>(definition: {
  name: string
  on: M | readonly M[]
  doc: string
  params?: P
  run(ctx: HandlerContext<z.infer<P>>, event: Moments[M], moment: M): void
}): Handler<M, P> {
  const moments = (Array.isArray(definition.on) ? definition.on : [definition.on]) as readonly M[]
  return { type: 'moment', name: definition.name, moments, doc: definition.doc, params: (definition.params ?? NoParams) as P, run: definition.run }
}
/** Code that runs as part of an action or spell, after its building blocks. */
export function defineActionHandler<P extends z.ZodType = NoParams>(definition: {
  name: string
  doc: string
  params?: P
  run(ctx: ActionContext<z.infer<P>>): void
}): ActionHandler<P> {
  return { type: 'action', name: definition.name, doc: definition.doc, params: (definition.params ?? NoParams) as P, run: definition.run }
}

export interface ContentPack {
  name: string
  /** Raw definitions, usually read from YAML. `source` is only used in messages. */
  definitions: { data: unknown; source?: string }[]
  handlers?: AnyHandler[]
  stats?: Record<string, NameInfo>
  rules?: Record<string, RuleInfo>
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
  has(id: string): boolean
  all(): Definition[]
  ofKind<K extends Kind>(kind: K): DefinitionOf<K>[]
  tagged(tag: string): Feature[]
  feature(id: string): Feature
  action(id: string): Action
  item(id: string): Item
  progression(id: string): Progression
  archetype(id: string): Archetype
  ancestry(id: string): Ancestry
  creature(id: string): CreatureDef
}
export type DefinitionOf<K extends Kind> = K extends 'feature' ? Feature : K extends 'action' ? Action : K extends 'item' ? Item
  : K extends 'class' | 'path' ? Progression : K extends 'archetype' ? Archetype : K extends 'ancestry' ? Ancestry : CreatureDef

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

  for (const pack of packs) {
    for (const handler of pack.handlers ?? []) {
      if (handlers.has(handler.name)) issues.push({ source: pack.name, id: handler.name, path: '', message: 'this handler name is already taken' })
      handlers.set(handler.name, handler)
    }
    for (const { data, source = pack.name } of pack.definitions) {
      const id = typeof data === 'object' && data !== null && 'id' in data && typeof data.id === 'string' ? data.id : '(no id)'
      const kind = kindOf(id)
      if (!kind) {
        issues.push({ source, id, path: 'id', message: `every definition needs an id that begins with ${KINDS.map((k) => `${k}.`).join(', ')}` })
        continue
      }
      const result = SCHEMAS[kind].safeParse(data)
      if (!result.success) {
        for (const issue of result.error.issues) issues.push({ source, id, path: issue.path.join('.'), message: explain(issue, kind) })
        continue
      }
      if (definitions.has(id)) issues.push({ source, id, path: 'id', message: `already defined in ${sources.get(id)}` })
      definitions.set(id, result.data as Definition)
      sources.set(id, source)
    }
  }

  const names = gatherNames(definitions)
  for (const definition of definitions.values()) {
    const report = (path: string, message: string) =>
      issues.push({ source: sources.get(definition.id)!, id: definition.id, path, message })
    if (definition.text?.startsWith('Say in one or two short sentences')) report('text', 'still has the placeholder from "pnpm new"')
    checkReferences(definition, definitions, report)
    checkMeaning(definition, { handlers, stats, rules, ...names }, report)
  }
  if (issues.length > 0) return { content: null, issues }
  return { content: makeContent(definitions, handlers, stats, rules), issues }
}

export function buildContent(packs: ContentPack[]): Content {
  const { content, issues } = checkContent(packs)
  if (!content) throw new ContentError(issues)
  return content
}

function explain(issue: z.core.$ZodIssue, kind: Kind): string {
  if (issue.code === 'unrecognized_keys') {
    const allowed = Object.keys((SCHEMAS[kind] as z.ZodObject).shape)
    return issue.keys.map((key) => {
      const guess = issue.path.length === 0 ? closest(key, allowed) : undefined
      return `"${key}" is not known here${guess ? `, did you mean "${guess}"?` : issue.path.length === 0 ? `; allowed: ${allowed.join(', ')}` : ''}`
    }).join('; ')
  }
  if (issue.code === 'invalid_value') return `must be one of: ${issue.values.join(', ')}`
  return issue.message
}

const REFERENCE = new RegExp(`^(?:${KINDS.join('|')})\\.[a-z0-9][a-z0-9-]*$`)
function checkReferences(definition: Definition, all: Map<string, Definition>, report: (path: string, message: string) => void): void {
  const walk = (value: unknown, path: string): void => {
    if (typeof value === 'string') {
      for (const id of value.split(':')) {
        if (!REFERENCE.test(id) || all.has(id)) continue
        const guess = closest(id, all.keys())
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

const VALUE_NAMES = ['level', 'bab', 'hp', 'mythic.tier', 'caster.level', 'spell.level', 'speed.base']
const VALUE_FAMILIES = ['class.', 'path.', 'mod.', 'score.', 'state.', 'stat.', 'rule.', 'uses.', 'param.']

interface Names { resources: Set<string>; tags: Set<string>; states: Map<string, Set<string>> }
/** Names that content makes up itself and uses in other places. */
function gatherNames(definitions: Map<string, Definition>): Names {
  const resources = new Set<string>()
  const tags = new Set([...Object.keys(TAGS), ...DAMAGE_TYPES, ...SCHOOLS])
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
    } else if (kind === 'action') {
      const action = definition as Action
      action.spell?.descriptors.forEach((tag) => tags.add(tag))
      action.apply.forEach(({ feature, state }) => addState(feature, Object.keys(state)))
    }
  }
  return { resources, tags, states }
}
/** What actions put into the state of the features they apply. */
const GIVEN_STATE = ['casterLevel', 'spellLevel', 'dc', 'spell', 'choice']

function checkMeaning(
  definition: Definition,
  known: { handlers: Map<string, AnyHandler>; stats: Record<string, NameInfo>; rules: Record<string, RuleInfo> } & Names,
  report: (path: string, message: string) => void,
): void {
  const ownState = new Set([...GIVEN_STATE, ...(known.states.get(definition.id) ?? [])])
  const oneOf = (name: string, all: Set<string>, path: string, what: string) => {
    if (all.has(name)) return
    const guess = closest(name, all)
    report(path, `there is no ${what} "${name}"${guess ? `, did you mean "${guess}"?` : ''}`)
  }
  const value = (expr: Expr | undefined, path: string) => {
    if (expr === undefined) return
    for (const name of exprNames(expr)) {
      const family = VALUE_FAMILIES.find((prefix) => name.startsWith(prefix))
      if (family === 'uses.') { oneOf(name.slice(5), known.resources, path, 'resource'); continue }
      if (family === 'state.') { oneOf(name.slice(6), ownState, path, 'state in this feature called'); continue }
      const fine = VALUE_NAMES.includes(name)
        || (family === 'mod.' || family === 'score.' ? (ABILITIES as readonly string[]).includes(name.slice(family.length)) : family === 'stat.' ? lookupName(known.stats, name.slice(5)) !== undefined : family !== undefined)
      if (!fine) {
        const guess = closest(name, [...VALUE_NAMES, ...ABILITIES.map((a) => `mod.${a}`)])
        report(path, `the value "${name}" is not known${guess ? `, did you mean "${guess}"?` : `; known: ${[...VALUE_NAMES, ...VALUE_FAMILIES.map((f) => `${f}…`)].join(', ')}`}`)
      }
    }
  }
  const handler = (name: string, path: string, params: unknown, moment?: string) => {
    const found = known.handlers.get(name)
    if (!found) {
      const guess = closest(name, known.handlers.keys())
      return report(path, `there is no handler "${name}"${guess ? `, did you mean "${guess}"?` : ''}`)
    }
    if (moment === undefined ? found.type !== 'action' : found.type !== 'moment' || !found.moments.includes(moment)) {
      return report(path, `the handler "${name}" ${found.type === 'action' ? 'is for actions, not for moments' : `works at ${found.moments.join(', ')}${moment ? `, not at ${moment}` : ', not in an action'}`}`)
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
  }
  const statName = (name: string, path: string) => {
    if (lookupName(known.stats, name)) return
    const guess = closest(name, Object.keys(known.stats))
    report(path, `there is no stat "${name}"${guess ? `, did you mean "${guess}"?` : ''}`)
  }

  switch (kindOf(definition.id)) {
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
        } else if (change.add !== undefined && typeof rule.default !== 'number') {
          report(`rules.${i}.add`, `"${change.rule}" is not a number, use set`)
        }
        value(change.add, `rules.${i}.add`)
        condition(change.when, `rules.${i}.when`)
      })
      feature.reductions.forEach((reduction, i) => value(reduction.amount, `reductions.${i}.amount`))
      for (const [name, resource] of Object.entries(feature.resources)) value(resource.max, `resources.${name}.max`)
      if (feature.aura) {
        value(feature.aura.radius, 'aura.radius')
        condition(feature.aura.when, 'aura.when')
      }
      for (const [moment, listeners] of Object.entries(feature.on)) {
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
      break
    }
    case 'action': {
      const action = definition as Action
      if (action.target.range !== 'touch' && action.target.range !== 'weapon') value(action.target.range, 'target.range')
      value(action.target.size, 'target.size')
      value(action.target.count, 'target.count')
      value(action.shots, 'shots')
      value(action.save?.dc, 'save.dc')
      action.damage.forEach((d, i) => { value(d.times, `damage.${i}.times`); value(d.bonus, `damage.${i}.bonus`) })
      value(action.heal?.times, 'heal.times')
      value(action.heal?.bonus, 'heal.bonus')
      if (action.uses) oneOf(action.uses, known.resources, 'uses', 'resource')
      if (action.handler) handler(action.handler, 'handler', action.params)
      if (['burst', 'cone', 'line'].includes(action.target.kind) && action.target.size === undefined) report('target.size', 'an area needs a size in feet')
      if (action.save && !action.spell && action.save.dc === undefined) report('save.dc', 'an action that is not a spell must say its DC')
      break
    }
    case 'item': {
      const item = definition as Item
      if (item.slot === 'weapon' && !item.weapon) report('weapon', 'a weapon needs its weapon values')
      if ((item.slot === 'armor' || item.slot === 'shield') && !item.armor) report('armor', 'armor and shields need their armor values')
      break
    }
  }
}

export const asList = <T>(value: T | T[]): T[] => (Array.isArray(value) ? value : [value])
export type { Listener }

function makeContent(definitions: Map<string, Definition>, handlers: Map<string, AnyHandler>, stats: Record<string, NameInfo>, rules: Record<string, RuleInfo>): Content {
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
  return {
    fingerprint: fingerprint(definitions, handlers),
    handlers, stats, rules,
    has: (id) => definitions.has(id),
    all: () => [...definitions.values()],
    ofKind: (kind) => [...definitions.values()].filter((d) => kindOf(d.id) === kind) as never[],
    tagged: (tag) => byTag.get(tag) ?? [],
    feature: (id) => get(id, 'feature') as Feature,
    action: (id) => get(id, 'action') as Action,
    item: (id) => get(id, 'item') as Item,
    progression: (id) => get(id, 'class', 'path') as Progression,
    archetype: (id) => get(id, 'archetype') as Archetype,
    ancestry: (id) => get(id, 'ancestry') as Ancestry,
    creature: (id) => get(id, 'creature') as CreatureDef,
  }
}

/** Changes whenever content or handler code changes, so that an open question is not replayed with different rules. */
function fingerprint(definitions: Map<string, Definition>, handlers: Map<string, AnyHandler>): string {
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
  for (const name of [...handlers.keys()].sort()) feed(name + String(handlers.get(name)!.run))
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')
}

export { evalExpr }
