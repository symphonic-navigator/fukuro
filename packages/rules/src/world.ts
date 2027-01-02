// One command's view of the game: reads state, asks features for their say, and records what happens.
// Handlers receive it as `ctx`, with a few extra fields that say whose feature is running.
import { CONTROLS, type Control, type ControlKind } from './control.ts'
import { atPeace, diesAtOnce } from './sides.ts'
import { partnersIn, type Foreseen } from './combat.ts'
import { stack, type CountedPart, type Part, type Total } from './bonus.ts'
import { asksOf, asList, broughtBy, type Content } from './content.ts'
import { rollDie } from './dice.ts'
import { facesOf } from './faces.ts'
import type { EventBody, GameEvent, RollUse } from './events.ts'
import { evalExpr, parseDice, type Expr } from './expr.ts'
import { castingOf, syncFeatures } from './build.ts'
import { alignmentAt, leanOf, movedTo, standingOn } from './leanings.ts'
import { MOMENTS, type DamagePart, type Moment, type Moments, type Option } from './moments.ts'
import { lookupName } from './registry.ts'
import { BANDS, type Ability, type Action, type Duration, type Ends, type Feature, type Json, type Leaning, type Listener, type Reaction, type Skill, type When } from './schema.ts'
import { react, useSettings, type ReactionOffer } from './reactions.ts'
import { baseParts, baseSpeed, checkKind, saveBase, skillRanks } from './stats.ts'
import { BAG, type Answer, type AttackSlot, type CreatureState, type GameState, type Instance, type ItemState, type Point } from './state.ts'

/** What `target-is` can ask about a creature. */
export interface Kind { type: string; subtypes: readonly string[]; alignment: string }
export interface Query {
  tags?: string[]
  /** The other side: who is attacked, or who attacks. */
  target?: string | undefined
  /** Of what kind somebody is who is not here, such as a creature in a book. Only `target-is` reads it, and only without a target. */
  about?: Kind | undefined
  /** Item id, "natural:0" or "unarmed". */
  weapon?: string | undefined
  /** Which ability score applies to an attack, and how much strength goes into damage. */
  ability?: Ability
  strength?: number
  casterLevel?: number
  /** Only this skill itself, even if another one could stand in for it. */
  ownSkill?: boolean
}
const AXES: Record<string, string> = { L: 'lawful', C: 'chaotic', G: 'good', E: 'evil' }
const traitsOf = ({ type, subtypes, alignment }: Kind): string[] => [type, ...subtypes, ...[...alignment].map((letter) => AXES[letter] ?? 'neutral')]
/** A feature that currently works for a creature. */
export interface Active {
  feature: Feature
  instance: Instance
  /** The creature it works for. */
  bearer: string
  /** The creature whose level and abilities its values use. */
  owner: string
  /** The weapon or item it sits on. */
  item: string | null
  zone: string | null
  /** The kind of ground, if this is one. It works for whoever stands on it. */
  ground?: string
}
export interface Question {
  id: string
  /** Such as "opportunity" or "reroll"; standing answers go by kind. */
  kind: string
  decider: string
  prompt: string
  options: Option[]
  /** For the interface: what it is about. */
  about: Record<string, Json>
  /** For reactions: what everybody could do, one for each option but the last. */
  offers?: ReactionOffer[]
}
export class QuestionSignal extends Error {
  readonly question: Question
  constructor(question: Question) {
    super('waiting for an answer')
    this.question = question
  }
}
export class RuleError extends Error {}
/** Thrown by refuse(): the whole command is called off and nothing has happened. */
export class Refusal extends RuleError {}

export interface HandlerContext<P = unknown> extends World {
  /** The creature this feature works for. For a feature on an item, its wielder; for a zone, whoever made it. */
  readonly self: string
  readonly params: P
  readonly feature: Feature
  readonly instance: Instance
  readonly item: string | null
  readonly zone: string | null
  /** A value written in a param, with the names of this feature. */
  value(expr: Expr): number
  /** Writes a line to the log that comes from this feature. */
  note(text: string, data?: Record<string, Json>): void
  /** What this feature remembers of one creature: who has been hit, or stood here. Of the one it works for, unless another is named. */
  each(who?: string): Record<string, Json>
}
export interface ActionContext<P = unknown> extends World {
  readonly self: string
  readonly params: P
  readonly action: Action
  readonly targets: string[]
  readonly squares: string[]
  readonly at: Point | null
  readonly casterLevel: number
  readonly dc: number
  /** Creatures that failed their save, if the action has one. */
  readonly failed: string[]
  /** The damage that the action itself has dealt to all of them, for each no more than it takes to kill them. */
  readonly dealt: number
  value(expr: Expr): number
  note(text: string, data?: Record<string, Json>): void
}

export interface CheckResult {
  success: boolean
  /** Null if there was no roll, because it was decided without one or the creature could not even try. */
  natural: number | null
  bonus: number
  total: number
  dc: number
  parts: CountedPart[]
}

interface Run {
  events: GameEvent[]
  answers: Answer[]
  asked: number
  question: Question | null
  depth: string[]
  version: number
  cache: { version: number; actives: Map<string, Active[]>; controls: Map<string, Control | null>; borne?: Map<string, Instance[]>; auras?: { other: string; active: Active }[]; grounds?: GroundIndex; listeners: Map<string, { active: Active; listener: Listener }[]> }
  statDepth: string[]
  readOnly: boolean
  /** Features that are just ending, so that none ends twice. */
  ending: Set<string>
  /** Damage taken since the command began, for concentration. */
  damageTaken: Record<string, number>
  /** A roll nobody at the table knows of. It asks nobody anything. */
  unseen: boolean
  /** Only finding out who would strike: they are noted here, and nobody does. */
  foreseen: Foreseen[] | null
  /** Who has exerted itself at 0 hit points during this command. */
  strained: Set<string>
}
/** A feature for code of a definition that nobody carries, such as a skill or a reaction everybody has. It has no memory, so writing to its state fails instead of being forgotten. */
export function standIn(owner: Pick<Skill | Leaning | Reaction, 'id' | 'name'> & { tags?: string[] }, bearer: string): Active {
  const instance: Instance = { id: owner.id, feature: owner.id, bearer: { kind: 'creature', id: bearer }, source: 'build', ends: [], state: Object.freeze({}) as Record<string, never> }
  const feature = { id: owner.id, name: owner.name, tags: owner.tags ?? [], kind: 'class-feature', modifiers: [], rules: [], reductions: [], actions: [], features: [], attacks: [], resources: {}, state: {}, on: {}, reactions: [], prerequisites: [], worth: 0, stacking: 'ignore' } satisfies Feature
  return { feature, instance, bearer, owner: bearer, item: null, zone: null }
}

const MAX_DEPTH = 32

/** Does this feature, or one it brings, raise hit points? */
const lends = (content: Content, id: string): boolean => { const { modifiers, features } = content.feature(id); return modifiers.some((m) => m.stat === 'hp' || m.stat === 'score.con') || features.some((f) => lends(content, f)) }

/** On a condition: whoever has it takes no more part in the fight. */
const OUT_OF_IT = 'out-of-it'

export class World {
  readonly state: GameState
  readonly content: Content
  readonly run: Run

  constructor(state: GameState, content: Content, options: { answers?: Answer[]; readOnly?: boolean } = {}) {
    this.state = state
    this.content = content
    this.run = {
      events: [], answers: options.answers ?? [], asked: 0, question: null, depth: [], version: 0,
      cache: { version: -1, actives: new Map(), controls: new Map(), listeners: new Map() }, statDepth: [], readOnly: options.readOnly ?? false, ending: new Set(), damageTaken: {}, strained: new Set(), unseen: false, foreseen: null,
    }
  }

  // ---- looking things up ----

  creature(id: string): CreatureState {
    const creature = this.state.creatures[id]
    if (!creature) throw new RuleError(`there is no creature "${id}"`)
    return creature
  }
  itemState(id: string): ItemState {
    const item = this.state.items[id]
    if (!item) throw new RuleError(`there is no item "${id}"`)
    return item
  }
  name(id: string): string {
    return this.state.creatures[id]?.name ?? id
  }
  /** Ids of everyone taking part: in the fight if there is one, otherwise all. */
  present(): string[] {
    return this.state.encounter ? Object.keys(this.state.encounter.positions) : Object.keys(this.state.creatures)
  }
  /** On the same side, at peace for now, or a friend because of a charm. */
  isAlly(a: string, b: string): boolean {
    const [left, right] = [this.sideOf(a), this.sideOf(b)]
    if (left === right || (this.state.encounter !== null && atPeace(this.state.encounter, left, right))) return true
    const control = this.controlOf(a)
    return control?.kind === 'befriended' && control.by === b
  }
  /** Not only a friend for now. */
  isOwn(a: string, b: string): boolean {
    return this.sideOf(a) === this.sideOf(b)
  }
  /** What has taken over a creature, or null if it is its own master. Read from the rule "control" of what is on it. */
  controlOf(id: string): Control | null {
    const { controls } = this.cache()
    const known = controls.get(id)
    if (known !== undefined) return known
    // Whatever asks for it meanwhile gets this.
    controls.set(id, null)
    let found: Control | null = null
    if (!this.creature(id).dead) for (const active of this.own(id)) for (const change of active.feature.rules) {
      if (change.rule !== 'control' || change.set === 'own' || !this.holds(active.feature.when, active, {}) || !this.holds(change.when, active, {})) continue
      const kind = change.set as ControlKind
      const { source } = active.instance
      if (!found || CONTROLS.indexOf(kind) < CONTROLS.indexOf(found.kind)) found = { kind, by: this.state.creatures[source] ? source : id, feature: active.feature.id, instance: active.instance.id }
    }
    this.cache().controls.set(id, found)
    return found
  }
  /** The side somebody is on right now, whoever they belong to. */
  sideOf(id: string): string {
    const control = this.controlOf(id)
    return control?.kind === 'berserk' ? `alone ${id}` : this.creature(control?.kind === 'serves' ? control.by : id).side
  }
  /** Who steers somebody right now. */
  handOf(id: string): 'player' | 'ai' {
    const control = this.controlOf(id)
    return !control ? this.creature(id).controller : control.kind === 'serves' && control.by !== id ? this.creature(control.by).controller : 'ai'
  }
  isUp(id: string): boolean {
    return !this.creature(id).dead && !this.actives(id).some(({ feature }) => feature.id === 'feature.dying' || feature.tags.includes(OUT_OF_IT))
  }
  /** Has had enough, see the rule gives-up: takes no more part, and nobody can hurt it. */
  gaveUp(id: string): boolean {
    return this.actives(id).some(({ feature }) => feature.tags.includes(OUT_OF_IT))
  }
  hp(id: string): number {
    return this.stat(id, 'hp').total - this.creature(id).damage
  }
  has(id: string, feature: string): boolean {
    return this.actives(id).some((active) => active.feature.id === feature)
  }
  /** Does it match a creature type, subtype, alignment axis or step of a leaning? */
  is(id: string, what: string | string[]): boolean {
    const creature = this.creature(id)
    const traits = [...traitsOf(creature), ...this.content.leanings.flatMap((l) => standingOn(creature, l).map((s) => s.id))]
    return asList(what).some((entry) => traits.includes(entry))
  }
  /** The active instance of a feature on a creature, for reading or changing its state. */
  instanceOf(feature: string, id: string): Instance {
    const found = this.own(id).find((active) => active.feature.id === feature)
    if (!found) throw new RuleError(`${this.name(id)} does not have ${feature}`)
    return found.instance
  }
  worn(id: string): ItemState[] {
    return Object.values(this.state.items).filter((item) => item.where.at === 'worn' && item.where.creature === id)
  }

  // ---- features ----

  touch(): void {
    this.run.version++
  }
  cache(): Run['cache'] {
    const { run } = this
    if (run.cache.version !== run.version) run.cache = { version: run.version, actives: new Map(), controls: new Map(), listeners: new Map() }
    return run.cache
  }
  private own(id: string): Active[] {
    const cache = this.cache()
    const key = `own ${id}`
    const known = cache.actives.get(key)
    if (known) return known
    // Sorted by bearer once, because everybody is asked in turn and most instances belong to somebody else.
    const borne = (cache.borne ??= this.borne())
    const result: Active[] = []
    for (const instance of borne.get(id) ?? []) {
      const feature = this.content.feature(instance.feature)
      const natural = instance.state['$weapon'] ?? (feature.attacks.length > 0 ? naturalRef(instance.feature) : undefined)
      result.push({
        feature, instance, bearer: id, owner: id,
        item: instance.bearer.kind === 'item' ? instance.bearer.id : typeof natural === 'string' ? natural : null, zone: null,
      })
    }
    cache.actives.set(key, result)
    return result
  }
  /** Instances by the creature they work for, in the order of the state. */
  private borne(): Map<string, Instance[]> {
    const { instances, items } = this.state
    const result = new Map<string, Instance[]>()
    for (const instance of Object.values(instances)) {
      const { kind, id } = instance.bearer
      const where = kind === 'item' ? items[id]?.where : undefined
      const creature = kind === 'creature' ? id : where?.at === 'worn' ? where.creature : null
      if (creature === null) continue
      const list = result.get(creature)
      if (list) list.push(instance)
      else result.set(creature, [instance])
    }
    return result
  }
  /** All features working for a creature: its own, those of worn items, and auras of others. */
  actives(id: string): Active[] {
    const cache = this.cache()
    const known = cache.actives.get(id)
    if (known) return known
    const result = [...this.own(id)]
    cache.actives.set(id, result)
    // Who has an aura is found once for all: few have, and everybody is asked.
    const auras = (cache.auras ??= this.present().flatMap((other) => this.own(other).filter((active) => active.feature.aura).map((active) => ({ other, active }))))
    for (const { other, active } of auras) {
      const aura = active.feature.aura!
      if (other === id ? !aura.self : !this.auraReaches(aura.affects, other, id)) continue
      if (this.creature(other).dead || !this.holds(active.feature.when, active, {})) continue
      const radius = aura.radius === undefined ? Infinity : this.value(aura.radius, active)
      if (other !== id && this.distance(other, id) > radius) continue
      const lent: Active = { ...active, feature: this.content.feature(aura.feature), bearer: id, owner: other, item: null }
      if (this.holds(aura.when, lent, {})) result.push(lent)
    }
    for (const { ground, instance, zone } of groundsUnder(this, id)) {
      if (ground.gives === undefined || result.some((it) => it.feature.id === ground.gives && it.zone !== null)) continue
      const lent: Active = { feature: this.content.feature(ground.gives), instance, bearer: id, owner: makerOf(this, instance) ?? id, item: null, zone: zone.id }
      if (this.holds(lent.feature.when, lent, {})) result.push(lent)
    }
    return result
  }
  private auraReaches(affects: 'allies' | 'enemies' | 'everyone' | 'linked', from: string, to: string): boolean {
    if (affects === 'everyone') return true
    if (affects === 'linked') return this.creature(to).link?.to === from || this.creature(from).link?.to === to
    return this.isAlly(from, to) === (affects === 'allies')
  }
  /** Friends on the squares right beside them, in a fight. Whoever is down is no help. */
  private alliesBeside(id: string): number {
    const { encounter } = this.state
    if (!encounter?.positions[id]) return 0
    return this.present().filter((other) => other !== id && !this.creature(other).dead && this.isAlly(id, other) && this.distance(id, other) <= 5).length
  }
  /** Distance in feet between two creatures; 0 outside of a fight. Set by the space module. */
  distance(a: string, b: string): number {
    return distanceBetween(this, a, b)
  }

  // ---- values and conditions ----

  /** Works out a value for a feature. */
  value(expr: Expr, active?: Active, query: Query = {}, creature = active?.owner): number {
    return evalExpr(expr, (name) => {
      const [family, ...rest] = name.split('.')
      const key = rest.join('.')
      if (family === 'master') { const to = creature && this.state.creatures[creature]?.link?.to; return to && this.state.creatures[to] ? this.value(key, undefined, query, to) : 0 }
      if (name === 'casting') return creature ? Math.max(0, ...this.creature(creature).progressions.map(({ id, level }) => { const { casting } = this.content.progression(id); return casting ? level - casting.behind : 0 })) : 0
      if (name === 'climbed') return active && this.state.creatures[active.bearer] ? climbedBy(this, active.bearer) : 0
      if (name === 'fighting') return this.state.encounter ? 1 : 0
      if (name === 'caster.level') return Number(active?.instance.state['casterLevel'] ?? query.casterLevel ?? (creature ? this.stat(creature, 'caster-level').total : 0))
      if (family === 'state') return Number(active?.instance.state[key] ?? 0)
      if (!creature) throw new RuleError(`the value "${name}" needs a creature`)
      if (name === 'level' || name === 'bab' || name === 'mythic.tier') return this.stat(creature, name).total
      if (name === 'hp') return this.hp(creature)
      if (name === 'allies-beside') return this.alliesBeside(active && this.state.creatures[active.bearer] ? active.bearer : creature)
      if (name === 'ranks') { const skill = query.tags?.find((tag) => tag.startsWith('skill.')); return skill ? skillRanks(this, creature, skill) : 0 }
      if (family === 'base') return saveBase(this, this.creature(creature), key as 'fort' | 'ref' | 'will')
      if (name === 'speed.base') return baseSpeed(this, this.creature(creature))
      if (family === 'class' || family === 'path') return this.creature(creature).progressions.find((p) => p.id === name)?.level ?? 0
      if (family === 'mod') return this.mod(creature, key as Ability)
      if (family === 'casting-mod') { const entry = this.creature(creature).progressions.find((p) => p.id === key); const ability = castingOf(this.content, key, entry?.archetypes ?? [])?.ability; return ability ? this.mod(creature, ability) : 0 }
      if (family === 'score') return this.stat(creature, name).total
      if (family === 'stat') return this.stat(creature, key).total
      if (family === 'rule') return Number(this.rule(creature, key))
      if (family === 'worn') return this.worn(creature).filter((item) => this.content.item(item.base).tags.includes(key)).length
      if (family === 'uses') return this.usesLeft(creature, key)
      if (family === 'leaning') return leanOf(this.creature(creature), this.content.leaning(name)).value
      if (name === 'spell.level') return Number(active?.instance.state['spellLevel'] ?? 0)
      throw new RuleError(`the value "${name}" is not known here`)
    })
  }
  mod(id: string, ability: Ability): number {
    if (this.creature(id).scores[ability] === null) return 0
    if (ability === 'dex' && this.rule(id, 'helpless')) return -5
    const total = this.stat(id, `score.${ability}`).total
    return Math.floor((Math.max(0, total) - 10) / 2)
  }
  holds(when: When | undefined, active: Active, query: Query): boolean {
    if (!when) return true
    const { bearer } = active
    if (when.all && !when.all.every((w) => this.holds(w, active, query))) return false
    if (when.any && !when.any.some((w) => this.holds(w, active, query))) return false
    if (when.not && this.holds(when.not, active, query)) return false
    if (when.using && (active.item === null || (active.item !== query.weapon && !query.weapon?.startsWith(`${active.item}/`)))) return false
    if (when.tag !== undefined && !asList(when.tag).some((tag) => query.tags?.includes(tag === '$choice' ? String(active.instance.state['choice']) : tag))) return false
    if (when.has !== undefined && !this.own(bearer).some((a) => a.feature.id === when.has)) return false
    if (when.is !== undefined && !this.is(bearer, when.is)) return false
    if (when['target-has'] !== undefined && !(query.target && this.own(query.target).some((a) => a.feature.id === when['target-has']))) return false
    if (when['partner-has'] !== undefined && !(query.target && query.tags?.includes('flanking') && partnersIn(this, bearer, query.target).some((id) => this.own(id).some((a) => a.feature.id === when['partner-has'])))) return false
    if (when['target-is'] !== undefined) {
      const { target, about } = query
      const choice = String(active.instance.state['choice'])
      const { is = [choice], not = [] } = asksOf(this.content, active.feature)?.[choice] ?? {}
      const fits = (what: string) => (target === undefined ? traitsOf(about!).includes(what) : (what === '$source' ? target === active.instance.source : this.is(target, what)) || what === (this.isAlly(bearer, target) ? 'ally' : 'enemy'))
      if ((target ?? about) === undefined || !asList(when['target-is']).some((what) => (what === '$choice' ? is.every(fits) && !not.some(fits) : fits(what)))) return false
    }
    if (when.wearing !== undefined) {
      const kinds: string[] = this.worn(bearer).map((item) => this.content.item(item.base).armor?.kind ?? '').filter(Boolean)
      if (!kinds.some((kind) => kind !== 'shield')) kinds.push('none')
      if (!asList(when.wearing).some((kind) => kinds.includes(kind))) return false
    }
    if (when.companion !== undefined && !Object.values(this.state.creatures).some((c) => c.link?.to === bearer && c.link.by === when.companion && !c.dead)) return false
    if (when['is-companion'] !== undefined && this.creature(bearer).link?.by !== when['is-companion']) return false
    if (when.terrain !== undefined && !asList(when.terrain).some((land) => this.state.terrain?.includes(land === '$choice' ? String(active.instance.state['choice']) : land))) return false
    if (when['at-least']) {
      const [left, right] = when['at-least']
      if (this.value(left, active, query) < this.value(right, active, query)) return false
    }
    return true
  }

  /** Any number of a creature, with its breakdown. */
  stat(id: string, asked: string, given: Query = {}): Total {
    const name = asked.startsWith('skill.') ? (this.content.skill(asked)?.id ?? asked) : asked
    // What helps only one skill is found also by whoever asks for the number alone.
    const kind = name !== 'skill.all' && (name.startsWith('skill.') || name.startsWith('ability-check.')) ? checkKind(this.content, name) : null
    const query: Query = kind ? { ...given, tags: [...new Set([...kind.tags, ...(given.tags ?? [])])] } : given
    const other = kind?.skill ? this.skillBy(id, name, query) : null
    if (other) {
      const [own, better] = [this.stat(id, name, { ...given, ownSkill: true }), this.stat(id, other.id, { ...given, ownSkill: true })]
      return better.total > own.total ? { ...better, parts: better.parts.map((part) => ({ ...part, label: `${other.name}: ${part.label}` })) } : own
    }
    const { statDepth } = this.run
    const step = `${name} of ${id}`
    if (statDepth.length >= MAX_DEPTH) throw new RuleError(`values depend on each other in a circle: ${statDepth.slice(-6).join(' → ')}`)
    statDepth.push(step)
    try {
      return stack(baseParts(this, this.creature(id), name, query).concat(this.modifiers(id, name, query)).filter((part) => countsForAc(name, part, query.tags ?? [])))
    } finally {
      statDepth.pop()
    }
  }
  /** The skill that may stand in for this one, see the rule skill-by. */
  private skillBy(id: string, name: string, query: Query): Skill | null {
    if (query.ownSkill) return null
    const other = String(this.rule(id, 'skill-by', query))
    const found = other ? this.content.skill(other) : null
    return found && found.id !== name ? found : null
  }
  modifiers(id: string, name: string, query: Query = {}): Part[] {
    const family = name.startsWith('save.') ? 'save.all' : name.startsWith('skill.') ? 'skill.all' : null
    // What helps a skill also helps the one that has taken its place.
    const names = family === 'skill.all' ? this.content.skillNames(name).map((n) => `skill.${n}`) : []
    const parts: Part[] = []
    for (const active of this.actives(id)) {
      const { feature } = active
      if (feature.modifiers.length === 0) continue
      for (const modifier of feature.modifiers) {
        if (modifier.stat !== name && modifier.stat !== family && !names.includes(modifier.stat)) continue
        if (!this.holds(feature.when, active, query) || !this.holds(modifier.when, active, query)) continue
        const separate = feature.stacking === 'stack' ? `/${active.instance.id}` : ''
        parts.push({ value: this.value(modifier.value, active, query), type: modifier.type, label: feature.name, source: feature.id + separate })
      }
    }
    return parts
  }
  /** A rule of the game as it applies to this creature right now. */
  rule(id: string, name: 'can-act' | 'can-attack' | 'can-cast' | 'can-move' | 'helpless' | 'prone' | 'threatens', query?: Query): boolean
  rule(id: string, name: string, query?: Query): boolean | number | string
  rule(id: string, name: string, query: Query = {}): boolean | number | string {
    const info = lookupName(this.content.rules, name)
    if (!info) throw new RuleError(`there is no rule "${name}"`)
    let value = info.default
    let added = 0
    for (const active of this.actives(id)) {
      for (const change of active.feature.rules) {
        if (change.rule !== name || !this.holds(active.feature.when, active, query) || !this.holds(change.when, active, query)) continue
        if (change.add !== undefined) added += this.value(change.add, active, query)
        else if (typeof change.set === 'number') value = value === info.default ? change.set : Math.max(value as number, change.set)
        else if (change.set !== info.default) value = change.set!
      }
    }
    return typeof value === 'number' ? value + added : value
  }

  // ---- moments ----

  /** Lets every listening feature have its say. The same event object is passed on and returned. */
  emit<M extends Moment>(moment: M, event: Moments[M]): Moments[M] {
    const info = MOMENTS[moment]
    if (this.run.readOnly && !info.reads) throw new RuleError(`"${moment}" cannot happen while something is only being calculated`)
    const roles = event as unknown as Record<string, unknown>
    const listening = this.listeners(moment)
    const bends = listening.filter(({ listener: { band } }) => band === 'early' || band === 'normal')
    this.hear(moment, event, bends)
    for (const leaning of this.content.leanings) if (leaning.on[moment]) this.runOwn(leaning, moment, event)
    react(this, moment, event)
    // Now nobody can change it any more. What has come to nothing has no consequences.
    if (bends.length < listening.length && !roles['negated'] && !roles['prevented'] && !roles['countered']) this.hear(moment, event, listening.slice(bends.length))
    return event
  }
  private hear<M extends Moment>(moment: M, event: Moments[M], listening: readonly { active: Active; listener: Listener }[]): void {
    const info = MOMENTS[moment]
    const roles = event as unknown as Record<string, unknown>
    for (const { active: told, listener } of listening) {
      if (this.state.instances[told.instance.id] !== told.instance) continue
      const role = listener.as ?? info.roles[0]!
      const active = told.ground === undefined ? told : heardOn(this, told, moment, role, roles)
      if (!active) continue
      if (this.state.creatures[active.bearer]?.dead && !moment.startsWith('creature.')) continue
      if (active.ground === undefined && role !== 'anyone' && roles[role] !== active.bearer) continue
      const other = info.roles.map((r) => roles[r]).find((id) => typeof id === 'string' && id !== active.bearer && this.state.creatures[id])
      const query: Query = {
        tags: (roles['tags'] as string[] | undefined) ?? [],
        weapon: (roles['weapon'] as string | null | undefined) ?? undefined,
        target: (other as string | undefined) ?? (typeof roles[role] === 'string' ? (roles[role] as string) : undefined),
      }
      if (!this.holds(active.feature.when, active, query) || !this.holds(listener.when, active, query)) continue
      this.runHandler(moment, listener, active, event)
    }
  }
  private listeners(moment: Moment): { active: Active; listener: Listener }[] {
    const cache = this.cache()
    const known = cache.listeners.get(moment)
    if (known) return known
    const found: { active: Active; listener: Listener }[] = []
    const collect = (active: Active) => {
      const listeners = active.feature.on[moment]
      if (listeners) for (const listener of asList(listeners)) found.push({ active, listener })
    }
    const everyone = Object.keys(this.state.creatures)
    for (const id of everyone) this.actives(id).forEach(collect)
    for (const instance of Object.values(this.state.instances)) {
      if (instance.bearer.kind === 'zone') {
        const zone = this.state.zones[instance.bearer.id]
        if (zone) collect({ feature: this.content.feature(instance.feature), instance, bearer: zone.source, owner: zone.source, item: null, zone: zone.id, ...(/^(ground|trap)\./.test(instance.feature) ? { ground: instance.feature } : {}) })
      } else if (moment === 'rest' && instance.bearer.kind === 'item') {
        const where = this.state.items[instance.bearer.id]?.where
        const keeper = where?.at === 'carried' ? where.creature : where?.at === 'in' && where.container === BAG ? this.state.party[0]?.creature : undefined
        if (keeper !== undefined && this.state.creatures[keeper]) collect({ feature: this.content.feature(instance.feature), instance, bearer: keeper, owner: keeper, item: instance.bearer.id, zone: null })
      }
    }
    found.sort((a, b) =>
      BANDS.indexOf(a.listener.band) - BANDS.indexOf(b.listener.band)
      || compare(a.active.bearer, b.active.bearer) || compare(a.active.instance.id, b.active.instance.id))
    cache.listeners.set(moment, found)
    return found
  }
  private runHandler(moment: Moment, listener: Listener, active: Active, event: unknown): void {
    const { depth } = this.run
    if (depth.length >= MAX_DEPTH) throw new RuleError(`features keep triggering each other: ${depth.slice(-6).join(' → ')}`)
    const handler = this.content.handlers.get(listener.handler)
    if (handler?.type !== 'moment') throw new RuleError(`there is no handler "${listener.handler}"`)
    depth.push(`${active.feature.name} (${moment})`)
    try {
      const ctx = this.extend<HandlerContext>({
        self: active.bearer, params: handler.params.parse(listener.params), feature: active.feature, instance: active.instance, item: active.item, zone: active.zone,
        value: this.valueFor((expr) => this.value(expr, active)),
        note: (text: string, data: Record<string, Json> = {}) => this.log({ type: 'note', who: active.bearer, feature: active.feature.id, text, data }),
        each: (who: string = active.bearer) => memoryOf(this, active.instance, who),
      })
      handler.run(ctx, event, moment)
      if (this.run.question) throw new QuestionSignal(this.run.question)
    } finally {
      depth.pop()
    }
  }
  /** `value` of a handler: short for its own feature or action. Whoever says for what it is worked out, as the world does for the features it asks, gets just that. */
  valueFor(own: (expr: Expr) => number): World['value'] {
    return (expr, ...forWhat) => (forWhat.length > 0 ? this.value(expr, ...forWhat) : own(expr))
  }
  /** This world plus some fields of its own. All shared data sits in `state` and `run`, so nothing is copied. */
  extend<T extends World>(fields: Omit<T, keyof World> & Partial<World>): T {
    return Object.assign(Object.create(this) as T, fields)
  }

  // ---- events, dice, questions ----

  log(event: EventBody): void {
    this.mustWrite('log')
    this.run.events.push({ ...event, seq: this.run.events.length })
  }
  mustWrite(what: string): void {
    if (this.run.question) throw new QuestionSignal(this.run.question)
    if (this.run.readOnly) throw new RuleError(`${what}: not possible while something is only being calculated`)
  }
  newId(prefix: string): string {
    this.mustWrite('new id')
    return `${prefix}-${++this.state.counter}`
  }
  /** One plain die, without anybody interfering. */
  die(sides: number, roller: string | null = null): number {
    this.mustWrite('dice')
    return rollDie(this.state.dice, sides, roller === null ? null : (this.state.creatures[roller]?.side ?? null))
  }
  /**
   * Rolls something like 2d6+3 and logs it. `purpose` is the name of what is behind it, `more.use` what the dice are for.
   * `more.bonus` is added to the result and stands beside the dice, under the name `more.label`.
   */
  roll(dice: string, roller: string, purpose: string, times = 1, more: { use?: RollUse; bonus?: number; label?: string; /** Which ability it takes from. */ ability?: Ability } = {}): number {
    const { count, sides, bonus } = parseDice(dice)
    const results = Array.from({ length: count * Math.max(0, times) }, () => this.die(sides))
    const total = results.reduce((sum, n) => sum + n, 0) + bonus * Math.max(0, times) + (more.bonus ?? 0)
    const parts = ([[dice, bonus * times], [more.label ?? 'bonus', more.bonus ?? 0]] as const).flatMap(([label, value]) => (value === 0 ? [] : [{ value, type: 'untyped' as const, label, source: `roll/${label}`, counts: true }]))
    if (results.length > 0) this.log({ type: 'roll', roller, purpose, die: `d${sides}`, results, bonus: bonus * times + (more.bonus ?? 0), total, parts, use: more.use ?? 'other', ...(more.ability ? { ability: more.ability } : {}) })
    return total
  }
  /** What somebody who tries out the game wants this roll to show. Rolls that nobody hears of don't use it up. */
  private arranged(roller: string): number | null {
    const { arranged } = this.state
    if (!arranged || this.run.unseen || this.state.creatures[roller]?.side !== arranged.side) return null
    this.mustWrite('dice')
    if (!arranged.keep) delete this.state.arranged
    return arranged.natural
  }
  /** A d20 roll that features may replace, repeat or reinterpret. */
  d20(roller: string, purpose: string, tags: string[] = []): { natural: number; bonus: number } {
    const before = this.emit('roll.before', { roller, purpose, tags, count: 1, keep: 'high', forced: null })
    const forced = before.forced ?? this.arranged(roller)
    const rolled = forced === null ? Array.from({ length: Math.max(1, before.count) }, () => this.die(20, roller)) : [forced]
    const natural = before.keep === 'high' ? Math.max(...rolled) : Math.min(...rolled)
    const after = this.emit('roll.after', { roller, purpose, tags, natural, countsAs: natural, bonus: 0 })
    return { natural: after.countsAs, bonus: after.bonus }
  }
  /**
   * Asks a player (or the AI). If the answer isn't known yet, the command stops here and is run again from
   * its beginning once it is; everything before this line then happens in exactly the same way.
   */
  ask(question: { kind: string; decider: string; prompt: string; options: Option[]; about?: Record<string, Json>; offers?: ReactionOffer[] }): string {
    this.mustWrite('question')
    if (question.options.length === 0) throw new RuleError('a question needs options')
    // A question would give the secret away. The last option is the one that does nothing.
    if (this.run.unseen) return question.options.at(-1)!.id
    const standing = this.creature(question.decider).policies[question.kind]
    if (standing !== undefined && question.options.some((o) => o.id === standing)) return standing
    const id = `${this.run.asked++}:${question.kind}`
    const answer = this.run.answers[this.run.asked - 1]
    if (answer) {
      if (answer.question !== id || !question.options.some((o) => o.id === answer.choice)) {
        throw new RuleError(`the answer "${answer.choice}" to "${answer.question}" does not fit the question "${id}"`)
      }
      // What was set anew while this question was open counts from here on.
      if (answer.settings) { useSettings(this.state, answer.settings); this.touch() }
      return answer.choice
    }
    const { about = {}, ...rest } = question
    this.run.question = { id, about, ...rest }
    throw new QuestionSignal(this.run.question)
  }
  askYesNo(kind: string, decider: string, prompt: string, about: Record<string, Json> = {}): boolean {
    return this.ask({ kind, decider, prompt, about, options: [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }] }) === 'yes'
  }

  // ---- resources ----

  usesLeft(id: string, resource: string): number {
    if (this.rule(id, `unlimited.${resource}`)) return Infinity
    const max = this.stat(id, `resource.${resource}`).total
    const count = this.creature(id).resources[resource] ?? 0
    return this.fills(id, resource) ? Math.min(max, count) : max - count
  }
  /** Whether a resource begins empty. Then the state counts what is there, otherwise what is spent. */
  private fills(id: string, resource: string): boolean {
    return this.actives(id).some((active) => active.feature.resources[resource]?.empty)
  }
  /** Adds uses, up to the maximum. */
  gain(id: string, resource: string, amount = 1): void {
    this.mustWrite('gain')
    const { resources } = this.creature(id)
    const left = Math.min(this.stat(id, `resource.${resource}`).total, this.usesLeft(id, resource) + amount)
    if (left <= this.usesLeft(id, resource)) return
    resources[resource] = this.fills(id, resource) ? left : (resources[resource] ?? 0) - (left - this.usesLeft(id, resource))
    this.touch()
    this.log({ type: 'spent', who: id, resource, left })
  }
  /** Calls off the command: nothing has happened, and the reason is shown. */
  refuse(reason: string): never {
    throw new Refusal(reason)
  }
  /** Spends uses; false if there are not enough. */
  spend(id: string, resource: string, amount = 1): boolean {
    this.mustWrite('spend')
    const event = this.emit('resource.spending', { who: id, resource, amount })
    if (this.usesLeft(id, resource) < event.amount) return false
    const { resources } = this.creature(id)
    resources[resource] = this.fills(id, resource) ? this.usesLeft(id, resource) - event.amount : (resources[resource] ?? 0) + event.amount
    this.touch()
    const left = this.usesLeft(id, resource)
    this.log({ type: 'spent', who: id, resource, left: Number.isFinite(left) ? left : -1 })
    return true
  }

  // ---- skills ----

  /** Why a creature cannot even try a skill, or null. Without a DC: whether it could try something easy. `query`: whom it is about, and what for. */
  skillProblem(id: string, name: string, dc = -Infinity, query: Query = {}): string | null {
    const kind = checkKind(this.content, name)
    if (!kind) return `this game has no skill "${name}"`
    if (!this.isUp(id) || !this.rule(id, 'can-act')) return 'cannot do anything now'
    return kind.skill && this.lacksTraining(id, name, dc, query) ? `needs training in ${kind.skill.name}` : null
  }
  /** Whether a creature would first have to learn a skill, also while it lies on the ground. */
  lacksTraining(id: string, name: string, dc = -Infinity, query: Query = {}): boolean {
    const kind = checkKind(this.content, name)
    if (!kind?.skill || kind.skill.untrained === true || skillRanks(this, id, name) > 0 || this.rule(id, 'untrained', { ...query, tags: [...kind.tags, ...(query.tags ?? [])] })) return false
    const other = this.skillBy(id, kind.id, { tags: kind.tags })
    if (other && skillRanks(this, id, other.id) > 0) return false
    return kind.skill.untrained === false || dc > kind.skill.untrained
  }
  /**
   * A check with a skill or a bare ability against a DC. Unlike with saves, a natural 20 is no automatic success and a 1 no failure, unless `twenty` or `one` says so.
   * Whoever cannot even try fails without a roll. `unseen`: writes nothing to the log and asks nothing.
   */
  skillCheck(actor: string, name: string, dc: number, options: { target?: string; tags?: string[]; unseen?: boolean; one?: boolean; twenty?: boolean; /** What else counts this time, such as a tool. */ extra?: readonly Part[]; /** Takes 10 instead of rolling. */ ten?: boolean } = {}): CheckResult {
    const kind = checkKind(this.content, name)
    if (!kind || this.skillProblem(actor, name, dc, { target: options.target, tags: options.tags ?? [] })) return { success: false, natural: null, bonus: 0, total: 0, dc, parts: [] }
    const { target = null, one = false, twenty = false } = options
    const { id, skill } = kind
    const tags = [...kind.tags, ...(options.tags ?? [])]
    const wasUnseen = this.run.unseen
    this.run.unseen ||= options.unseen ?? false
    try {
      const before: Moments['check.before'] = { actor, target, skill: id, dc, bonus: 0, tags, automatic: null }
      if (skill) this.runOwn(skill, 'check.before', before)
      this.emit('check.before', before)
      const own = this.stat(actor, id, { tags, ...(target === null ? {} : { target }) })
      const stat = options.extra?.length ? stack([...own.parts, ...options.extra]) : own
      const roll = before.automatic !== null ? null : options.ten ? { natural: 10, bonus: 0 } : this.d20(actor, id, tags)
      const bonus = stat.total + before.bonus + (roll?.bonus ?? 0)
      const total = (roll?.natural ?? 0) + bonus
      const after: Moments['check.after'] = { actor, target, skill: id, dc: before.dc, tags, natural: roll?.natural ?? 0, total, success: before.automatic ?? (one && roll?.natural === 1 ? false : twenty && roll?.natural === 20 ? true : total >= before.dc) }
      this.emit('check.after', after)
      if (skill) this.runOwn(skill, 'check.after', after)
      const parts = before.bonus ? [...stat.parts, { value: before.bonus, type: 'untyped' as const, label: 'situation', source: 'situation', counts: true }] : stat.parts
      const result = { success: after.success, natural: roll?.natural ?? null, bonus, total, dc: before.dc, parts }
      if (!this.run.unseen) this.log({ type: 'check', actor, ...(target === null ? {} : { target }), check: id, ...result, natural: roll?.natural ?? 0, faces: roll && !options.ten ? facesOf({ goal: before.dc, bonus, one, twenty }) : '' })
      return result
    } finally {
      this.run.unseen = wasUnseen
    }
  }
  /** Code of a definition that nobody carries, such as a skill or a leaning. It works for whoever plays the role. */
  private runOwn<M extends Moment>(owner: Skill | Leaning, moment: M, event: Moments[M]): void {
    const { roles } = MOMENTS[moment]
    const who = event as unknown as Record<string, unknown>
    for (const listener of asList<Listener>((owner.on as Partial<Record<string, Listener | Listener[]>>)[moment] ?? [])) {
      const bearer = who[listener.as === undefined || listener.as === 'anyone' ? roles[0]! : listener.as]
      if (typeof bearer !== 'string' || !this.state.creatures[bearer]) continue
      const active = standIn(owner, bearer)
      const other = roles.map((r) => who[r]).find((id): id is string => typeof id === 'string' && id !== bearer && this.state.creatures[id] !== undefined)
      if (this.holds(listener.when, active, { tags: (who['tags'] as string[] | undefined) ?? [], ...(other === undefined ? {} : { target: other }) })) this.runHandler(moment, listener, active, event)
    }
  }

  // ---- leanings ----

  /** Moves somebody along a leaning, such as towards good (more) or evil (less). Gives back the new value. */
  lean(who: string, id: string, by: number, source = who): number {
    this.mustWrite('lean')
    const leaning = this.content.leaning(id)
    const creature = this.creature(who)
    if (creature.dead) return leanOf(creature, leaning).value
    const event = this.emit('leaning.changing', { who, source, leaning: id, by })
    // A listener may have moved it, too.
    const last = leanOf(creature, leaning)
    const { entered, left, ...now } = movedTo(leaning, last, last.value + event.by)
    const moved = now.value - last.value
    if (moved === 0) return last.value
    const alignment = alignmentAt(leaning, now.value, creature.alignment)
    const changed = alignment !== creature.alignment
    creature.leanings[id] = now
    creature.alignment = alignment
    this.touch()
    if (entered.length + left.length > 0) syncFeatures(this, who)
    this.log({ type: 'leaning', who, source, leaning: id, by: moved, value: now.value, entered, left, alignment: changed ? alignment : null })
    this.emit('leaning.changed', { who, source, leaning: id, by: moved, value: now.value, entered, left })
    // Every move that gets here has changed the value, so an end is only told on arrival.
    if (now.value === leaning.min || now.value === leaning.max) this.emit('leaning.ended', { who, source, leaning: id, end: now.value === leaning.max ? 'high' : 'low', main: this.state.party[0]?.creature === who })
    return now.value
  }

  // ---- saves ----

  save(saver: string, type: 'fort' | 'ref' | 'will', dc: number, options: { source: string; against: string; tags?: string[]; /** It is on them already, and a success ends it. */ ends?: boolean }): boolean {
    const tags = [type, ...(options.tags ?? [])]
    const before = this.emit('save.before', { saver, source: options.source, type, dc, tags, automatic: null })
    const stat = this.stat(saver, `save.${type}`, { tags, target: options.source })
    let natural = 0
    let bonus = stat.total
    let success = before.automatic ?? false
    if (before.automatic === null) {
      const roll = this.d20(saver, `save.${type}`, tags)
      natural = roll.natural
      bonus += roll.bonus
      const decided = natural === 1 && this.rule(saver, 'natural-one-misses') ? false : natural === 20 && this.rule(saver, 'natural-twenty-hits') ? true : null
      success = decided ?? natural + bonus >= before.dc
    }
    const after = this.emit('save.after', { saver, source: options.source, type, dc: before.dc, tags, total: natural + bonus, success })
    this.log({ type: 'save', saver, source: options.source, save: type, natural, bonus, total: natural + bonus, dc: before.dc, success: after.success, against: options.against, parts: stat.parts, ...(options.ends ? { ends: true } : {}),
      faces: natural === 0 ? '' : facesOf({ goal: before.dc, bonus, one: Boolean(this.rule(saver, 'natural-one-misses')), twenty: Boolean(this.rule(saver, 'natural-twenty-hits')) }) })
    return after.success
  }
  /** Base save from classes or stat block, without abilities. */
  baseSave(id: string, type: 'fort' | 'ref' | 'will'): number {
    return saveBase(this, this.creature(id), type)
  }

  // ---- damage and healing ----

  damage(options: { target: string; source: string; parts: DamagePart[]; tags?: string[]; weapon?: string | null; critical?: boolean; half?: boolean; touches?: boolean }): number {
    return dealDamage(this, options)
  }
  heal(target: string, amount: number, source: string): number {
    this.mustWrite('heal')
    const creature = this.creature(target)
    if (creature.dead) return 0
    const event = this.emit('healing.applying', { target, source, amount })
    const healed = Math.min(creature.damage, Math.max(0, Math.floor(event.amount)))
    creature.damage -= healed
    if (healed > 0) creature.stable = true
    this.log({ type: 'heal', target, source, amount: healed, hp: this.hp(target) })
    this.wakeUp(target)
    return healed
  }
  private wakeUp(id: string): void {
    const hp = this.hp(id)
    if (hp >= 0 && this.has(id, 'feature.dying')) {
      this.removeFeature(id, 'feature.dying', 'healed')
      rollAside(this, id)
    }
    if (hp > 0) this.removeFeature(id, 'feature.disabled', 'healed')
    if (hp > 0) this.cheerUp(id)
  }
  temporaryHp(target: string, amount: number): void {
    this.mustWrite('temporary hit points')
    const creature = this.creature(target)
    creature.temporary = Math.max(creature.temporary, Math.floor(amount))
  }
  abilityDamage(target: string, ability: Ability, amount: number, source: string): void {
    this.mustWrite('ability damage')
    const creature = this.creature(target)
    if (creature.scores[ability] === null || this.rule(target, 'immune.ability-damage')) return this.log({ type: 'immune', target, to: 'ability damage' })
    const event = this.emit('ability-damage.applying', { target, source, ability, amount })
    if (event.amount <= 0) return
    creature.abilityDamage[ability] = (creature.abilityDamage[ability] ?? 0) + event.amount
    this.log({ type: 'ability-damage', target, source, ability, amount: event.amount })
    if (this.stat(target, `score.${ability}`).total <= 0) {
      if (ability === 'con') this.kill(target, source)
      else this.applyFeature(target, 'feature.collapsed', { source })
    }
    this.checkDown(target, source, null)
  }
  negativeLevels(target: string, count: number, source: string): void {
    this.mustWrite('negative levels')
    if (this.rule(target, 'immune.negative-levels')) return this.log({ type: 'immune', target, to: 'negative levels' })
    const creature = this.creature(target)
    creature.negativeLevels = Math.max(0, creature.negativeLevels + count)
    if (this.stat(target, 'level').total <= 0) this.kill(target, source)
    this.checkDown(target, source, null)
  }
  /**
   * What the damage is about to do to somebody: at `damage.dealt` it counts already, but they still stand. Null: they stay up, or lie there anyway.
   * Whatever rolls after a blow asks this first, or a die falls for somebody who is dead.
   */
  aboutTo(who: string): 'die' | 'drop' | null {
    const hp = this.hp(who)
    if (hp > 0 || !this.isUp(who)) return null
    if (this.rule(who, 'gives-up')) return 'drop'
    if (this.deadly(who, hp) && this.mayDie(who)) return 'die'
    return this.deadly(who, hp) || (hp < 0 && !this.rule(who, 'fights-below-zero')) ? 'drop' : null
  }
  /** Are so few hit points the end of them? */
  private deadly(who: string, hp: number): boolean {
    return Boolean(this.rule(who, 'dies-at-zero')) || (diesAtOnce(this, who) && !this.rule(who, 'fights-below-zero')) || (hp <= -this.stat(who, 'death-point').total && Boolean(this.rule(who, 'death-threshold')))
  }
  /** Falls, dies or stays up, depending on the current hit points. */
  checkDown(who: string, by: string, weapon: string | null): void {
    const creature = this.creature(who)
    if (creature.dead) return
    const hp = this.hp(who)
    if (hp > 0 || this.giveUp(who, by, weapon)) return
    if (this.deadly(who, hp)) {
      this.kill(who, by, weapon)
      // If something has kept it alive, it may still go down.
      if (creature.dead || this.hp(who) > 0 || this.has(who, 'feature.dying')) return
    }
    if (hp === 0) {
      this.applyFeature(who, 'feature.disabled', { source: who })
      return
    }
    if (this.rule(who, 'fights-below-zero') || this.has(who, 'feature.dying')) return
    if (this.emit('creature.dropping', { who, by, prevented: false, weapon }).prevented) return
    creature.stable = false
    this.applyFeature(who, 'feature.dying', { source: who })
    this.log({ type: 'dropped', who, by })
    this.emit('creature.dropped', { who, by, weapon })
  }
  kill(who: string, by: string, weapon: string | null = null): void {
    this.mustWrite('kill')
    const creature = this.creature(who)
    if (creature.dead || this.giveUp(who, by, weapon)) return
    if (!this.mayDie(who)) return this.fall(who, by, weapon)
    if (this.emit('creature.dying', { who, by, prevented: false, weapon }).prevented) return
    const wasUp = !this.has(who, 'feature.dying')
    creature.dead = true
    this.touch()
    if (wasUp) this.emit('creature.dropped', { who, by, weapon })
    this.log({ type: 'died', who, by })
    countBeaten(this, who)
    this.emit('creature.died', { who, by, weapon })
    for (const other of Object.values(this.state.creatures)) {
      if (other.link?.to === who && other.link.as === 'summon') this.leave(other.id)
    }
  }
  /** Whether a blow can kill this one. In most games the party only falls. */
  mayDie(id: string): boolean {
    const { encounter, party } = this.state
    if (!encounter || encounter.partyCanDie) return true
    const { link } = this.creature(id)
    return !party.some((m) => m.creature === id || (link?.as === 'pet' && m.creature === link.to))
  }
  /** Has had enough instead of falling, whatever it was: see the rule gives-up. False for everybody else. */
  private giveUp(who: string, by: string, weapon: string | null): boolean {
    const feature = String(this.rule(who, 'gives-up'))
    if (feature === '') return false
    const creature = this.creature(who)
    this.leaveOne(who)
    // One point of healing is enough to win them over again.
    creature.damage = this.stat(who, 'hp').total
    creature.stable = true
    this.touch()
    if (this.gaveUp(who)) return true
    this.applyFeature(who, feature, { source: who })
    this.emit('creature.dropped', { who, by, weapon })
    return true
  }
  private cheerUp(id: string): void {
    for (const { feature } of this.actives(id).filter((it) => it.feature.tags.includes(OUT_OF_IT))) this.removeFeature(id, feature.id, 'healed')
  }
  /** What would have killed them only puts them on the ground: no deeper than where they would have died, and bleeding no more. */
  private fall(who: string, by: string, weapon: string | null): void {
    const creature = this.creature(who)
    this.leaveOne(who)
    creature.damage = Math.min(creature.damage, this.stat(who, 'hp').total + this.stat(who, 'death-point').total)
    creature.stable = true
    if (this.has(who, 'feature.dying')) return
    this.applyFeature(who, 'feature.dying', { source: who })
    this.log({ type: 'dropped', who, by })
    this.emit('creature.dropped', { who, by, weapon })
  }
  /** At least one point of each ability and one level are left. */
  private leaveOne(id: string): void {
    const creature = this.creature(id)
    for (const [ability, lost] of Object.entries(creature.abilityDamage) as [Ability, number][]) {
      if (creature.scores[ability] !== null) creature.abilityDamage[ability] = Math.max(0, lost - Math.max(0, 1 - this.stat(id, `score.${ability}`).total))
    }
    creature.negativeLevels = Math.max(0, creature.negativeLevels - Math.max(0, 1 - this.stat(id, 'level').total))
    this.touch()
  }
  /** Back on their feet with a single hit point, after the fight. Whatever forbids healing does not count. True if they had been lying there. */
  getUp(id: string): boolean {
    this.mustWrite('get up')
    const creature = this.creature(id)
    if (creature.dead) return false
    const lay = !this.isUp(id) || this.has(id, 'feature.collapsed')
    if (!lay && this.hp(id) > 0) return false
    this.leaveOne(id)
    if (this.hp(id) < 1) this.heal(id, 1 - this.hp(id), id)
    if (this.hp(id) < 1) creature.damage = this.stat(id, 'hp').total - 1
    creature.stable = true
    for (const feature of ['feature.dying', 'feature.disabled', 'feature.collapsed']) this.removeFeature(id, feature, 'healed')
    this.cheerUp(id)
    this.touch()
    return lay
  }
  /** Takes a creature out of the fight and the game (summons that vanish). */
  leave(id: string): void {
    this.mustWrite('leave')
    const { encounter } = this.state
    if (encounter) {
      const index = encounter.order.findIndex((entry) => entry.creature === id)
      if (index >= 0) {
        encounter.order.splice(index, 1)
        if (index < encounter.current || (index === encounter.current && index === encounter.order.length)) encounter.current = Math.max(-1, encounter.current - 1)
      }
      delete encounter.positions[id]
      delete encounter.turns[id]
      delete encounter.casting[id]
    }
    this.log({ type: 'left', who: id })
    for (const instance of Object.values(this.state.instances)) if (instance.bearer.id === id) delete this.state.instances[instance.id]
    for (const item of this.worn(id)) delete this.state.items[item.id]
    this.creature(id).dead = true
    this.touch()
  }

  // ---- applying and removing features ----

  applyFeature(target: string, featureId: string, options: { source: string; duration?: Duration; ends?: Ends[]; state?: Record<string, Json>; query?: Query; active?: Active; silent?: boolean }): string | null {
    this.mustWrite('apply')
    if (this.creature(target).dead) return null
    const event = this.emit('feature.applying', { target, source: options.source, feature: featureId, tags: this.content.feature(featureId).tags, prevented: false })
    featureId = event.feature
    const feature = this.content.feature(featureId)
    const immuneTo = feature.tags.find((tag) => this.rule(target, `immune.${tag}`))
    if (event.prevented || immuneTo) {
      this.log({ type: 'immune', target, to: immuneTo ?? feature.name })
      return null
    }
    const ends = options.ends ?? this.endsFor(options.duration ?? 'permanent', options.source, options.query, options.active)
    const existing = Object.values(this.state.instances).find((i) => i.feature === featureId && i.bearer.kind === 'creature' && i.bearer.id === target)
    if (existing && feature.stacking === 'ignore') return existing.id
    if (existing && (feature.stacking === 'refresh' || feature.stacking === 'strongest')) {
      if (existing.source === 'build') return existing.id
      existing.ends = longer(existing.ends, ends)
      for (const [key, next] of Object.entries(options.state ?? {})) {
        const old = existing.state[key]
        if (feature.stacking !== 'strongest' || typeof old !== 'number' || typeof next !== 'number' || next > old) existing.state[key] = next
      }
      this.touch()
      return existing.id
    }
    if (feature.kind === 'stance') this.makeRoomForStance(target, feature)
    const id = this.addInstance({ id: this.newId(featureId.slice('feature.'.length)), feature: featureId, bearer: { kind: 'creature', id: target }, source: options.source, ends, state: { ...structuredClone(feature.state), ...options.state } })
    if (!options.silent) this.log({ type: 'applied', target, source: options.source, feature: featureId, instance: id })
    this.emit('feature.applied', { target, source: options.source, feature: featureId, instance: id })
    return this.state.instances[id] ? id : null
  }
  addInstance(instance: Instance): string {
    this.mustWrite('add')
    this.state.instances[instance.id] = instance
    for (const granted of broughtBy(this.content, instance.feature, instance.state['choice'])) {
      const definition = this.content.feature(granted)
      this.addInstance({ id: `${instance.id}>${granted.slice('feature.'.length)}`, feature: granted, bearer: instance.bearer, source: instance.source, ends: [], state: { ...structuredClone(definition.state), ...(instance.state['$weapon'] === undefined ? {} : { $weapon: instance.state['$weapon'] }) } })
    }
    this.touch()
    return instance.id
  }
  private makeRoomForStance(target: string, feature: Feature): void {
    for (const tag of feature.tags) {
      const active = this.own(target).filter((a) => a.feature.kind === 'stance' && a.feature.tags.includes(tag) && a.feature.id !== feature.id)
      const slots = Number(this.rule(target, `stance-slots.${tag}`))
      for (const old of active.slice(0, Math.max(0, active.length - slots + 1))) this.removeInstance(old.instance.id, 'replaced')
    }
  }
  endsFor(duration: Duration, source: string, query: Query = {}, active?: Active): Ends[] {
    if (duration === 'permanent') return []
    if (duration === 'combat') return [{ on: 'combat-end' }]
    if (duration === 'rest') return [{ on: 'rest' }]
    if (duration === 'concentration') return [{ on: 'concentration', creature: source }]
    const [amount, factor] = 'rounds' in duration ? [duration.rounds, 1] : 'minutes' in duration ? [duration.minutes, 10] : [duration.hours, 600]
    return [{ on: 'rounds', left: Math.max(1, Math.floor(this.value(amount, active, query, source) * factor)), creature: source }]
  }
  removeInstance(id: string, reason: string): void {
    this.mustWrite('remove')
    const instance = this.state.instances[id]
    if (!instance || this.run.ending.has(id)) return
    if (instance.feature.startsWith('ground.')) return endGround(this, instance, reason)
    if (instance.bearer.kind === 'creature' && this.state.creatures[instance.bearer.id]) {
      this.run.ending.add(id)
      this.emit('feature.ending', { target: instance.bearer.id, source: instance.source, feature: instance.feature, reason })
      this.run.ending.delete(id)
      if (!this.state.instances[id]) return
    }
    for (const key of Object.keys(this.state.instances)) if (key === id || key.startsWith(`${id}>`)) delete this.state.instances[key]
    this.touch()
    if (instance.bearer.kind === 'zone') {
      const zone = this.state.zones[instance.bearer.id]
      if (zone) {
        delete this.state.zones[zone.id]
        this.log({ type: 'zone', zone: zone.id, name: zone.name, squares: zone.squares, gone: true })
      }
      return
    }
    if (instance.bearer.kind !== 'creature' || !this.state.creatures[instance.bearer.id]) return
    if (instance.feature === 'feature.summoned') return this.leave(instance.bearer.id)
    this.log({ type: 'removed', target: instance.bearer.id, feature: instance.feature, reason })
    // Hit points that were only lent are gone with it.
    if (lends(this.content, instance.feature)) this.checkDown(instance.bearer.id, instance.bearer.id, null)
  }
  /** Removes every active copy of a feature that isn't part of the creature's build. */
  removeFeature(target: string, feature: string, reason: string): boolean {
    const found = Object.values(this.state.instances).filter((i) => i.feature === feature && i.bearer.kind === 'creature' && i.bearer.id === target && i.source !== 'build')
    found.forEach((instance) => this.removeInstance(instance.id, reason))
    return found.length > 0
  }
  removeWhere(test: (ends: Ends, instance: Instance) => boolean, reason: string): void {
    for (const instance of Object.values(this.state.instances)) {
      if (this.state.instances[instance.id] && instance.ends.some((ends) => test(ends, instance))) this.removeInstance(instance.id, reason)
    }
  }
  /** Counts down everything that lasts for rounds and belongs to `creature`. */
  countDown(rounds: number, belongs: (creature: string) => boolean): void {
    // Ground may turn into other ground, which has a time of its own. After a while nothing of that goes on any more.
    const single = rounds > 1 && Object.keys(this.state.zones).length > 0 ? Math.min(rounds - 1, 20) : 0
    for (let i = 0; i < single; i++) this.#oneCount(1, belongs)
    this.#oneCount(rounds - single, belongs)
  }
  #oneCount(rounds: number, belongs: (creature: string) => boolean): void {
    const creeping = creepingGround(this, belongs)
    for (const instance of Object.values(this.state.instances)) {
      for (const ends of instance.ends) if (ends.on === 'rounds' && belongs(ends.creature)) ends.left -= rounds
    }
    for (const { id, trap } of Object.values(this.state.zones)) {
      if (trap?.back == null || !belongs(NOBODY)) continue
      trap.back -= rounds
      if (trap.back <= 0) setTrap(this, id, 'armed')
    }
    this.removeWhere((ends) => ends.on === 'rounds' && ends.left <= 0, 'over')
    for (const it of creeping) touchGround(this, it)
  }
  /** What lies and hangs where: to look at, to pour, to touch. */
  get ground(): Grounds {
    return groundsOf(this)
  }
  /** Traps: to look at, to lay, to arm and to disarm. */
  get traps(): Traps {
    return trapsOf(this)
  }
}

export type { AttackSlot }

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** The natural attacks a feature brings are called natural:<feature>/<index>. */
export const naturalRef = (feature: string): string => `natural:${feature.slice('feature.'.length)}`

const TOUCH_IGNORES = new Set(['armor', 'shield', 'natural-armor', 'armor-enhancement', 'shield-enhancement', 'natural-armor-enhancement'])
function countsForAc(name: string, part: Part, tags: string[]): boolean {
  if (name !== 'ac') return true
  if (tags.includes('touch') && TOUCH_IGNORES.has(part.type)) return false
  if (tags.includes('flat-footed') && (part.type === 'dodge' || part.source === 'base/dex') && part.value > 0) return false
  return true
}

function longer(old: Ends[], fresh: Ends[]): Ends[] {
  if (old.length === 0 || fresh.length === 0) return []
  const rounds = (ends: Ends[]) => ends.find((e) => e.on === 'rounds')?.left ?? -1
  return rounds(old) > rounds(fresh) ? old : fresh
}

// Imported last: these modules use the class above.
import { dealDamage } from './damage.ts'
import { climbedBy } from './pits.ts'
import { creepingGround, endGround, groundsOf, groundsUnder, makerOf, memoryOf, heardOn, NOBODY, touchGround, type GroundIndex, type Grounds } from './ground.ts'
import { countBeaten } from './lore.ts'
import { setTrap, trapsOf, type Traps } from './traps.ts'
import { distanceBetween, rollAside } from './space.ts'
