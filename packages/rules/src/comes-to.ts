// What a feature comes to for one hero: "+2 attacks of opportunity per round, from Dexterity bonus +2". Nothing of it is written down anywhere: it is read from the
// same values by which the feature works. What a stat or a rule is called stands in registry.ts as `word`. Recipe: docs/cookbook/say-what-a-feature-comes-to.md
import { castingOf, choiceCalled, splitChoice, syncFeatures } from './build.ts'
import { broughtBy, type Amounts, type Content } from './content.ts'
import { exprNames, parseDice, type Expr } from './expr.ts'
import { lookupName } from './registry.ts'
import { ABILITIES, type Ability, type Action, type Duration, type Listener, type When } from './schema.ts'
import { copyState } from './state.ts'
import { ABILITY_NAMES } from './stats.ts'
import { World, type Active } from './world.ts'

export interface ComesTo {
  /** What it is a number of, such as "attacks of opportunity per round". The same before and after a level. */
  what: string
  value: string
  /** Both, as it is read. */
  text: string
  /** When it counts, or for which ability, such as "melee" or "Fire Bolt". */
  when: string
  /** Where the number comes from, such as "Dexterity bonus +2". */
  from: string[]
}
/** As one line: what always counts first, and where the numbers come from behind them. Null: nothing in it depends on them. */
export function comesToWords(all: readonly ComesTo[]): string | null {
  const groups = new Map<string, Map<string, string[]>>()
  for (const { when, text, from } of all) {
    const mine = groups.get(listed(from)) ?? new Map<string, string[]>()
    groups.set(listed(from), mine.set(when, [...(mine.get(when) ?? []), text]))
  }
  const said = (mine: Map<string, string[]>) => [...mine].sort(([a], [b]) => Number(a !== '') - Number(b !== '')).map(([when, texts]) => (when ? `${when}: ${listed(texts)}` : texts.join(', '))).join(', ')
  return all.length === 0 ? null : [...groups].map(([from, mine]) => `${said(mine)}${from ? `, from ${from}` : ''}`).join('; ')
}

const listed = (words: readonly string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`)
const signed = (n: number): string => (n < 0 ? String(n) : `+${n}`)
const large = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`
const asList = <T>(it: T | readonly T[]): readonly T[] => (Array.isArray(it) ? it : [it as T])
const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`

/** Values that belong to whoever has the feature. Others belong to a moment, such as how many friends stand beside them. */
const OWN = new Set(['level', 'bab', 'ranks', 'mod', 'score', 'class', 'path', 'stat', 'leaning', 'mythic', 'casting', 'casting-mod'])
const isOwn = (name: string): boolean => OWN.has(name.split('.')[0]!)

/** What an ability or a handler hands on to another feature, by the name under which it is read there. `known`: worked out, and from where. */
type Lent = Record<string, { value: number; from: string[] }>

class Teller {
  readonly list: ComesTo[] = []
  readonly w: World
  readonly id: string
  readonly #seen = new Set<string>()
  constructor(w: World, id: string) { this.w = w; this.id = id }

  /** Null: it does not depend on them, or nobody can say it now. */
  number(expr: Expr | undefined, active: Active, lent: Lent, tags: string[] = []): { value: number; from: string[] } | null {
    if (expr === undefined) return null
    const names = [...new Set(exprNames(expr))]
    if (names.length === 0 || !names.every((name) => isOwn(name) || (name.startsWith('state.') && name.slice(6) in lent))) return null
    const from = names.flatMap((name) => (name.startsWith('state.') ? lent[name.slice(6)]!.from : this.source(name, active, tags)))
    return { value: this.w.value(expr, active, { tags }), from: [...new Set(from)] }
  }
  /** The same, or the plain number if it is one. */
  #plain(expr: Expr | undefined, active: Active, lent: Lent, usual: number): { value: number; from: string[] } | null {
    if (expr === undefined) return { value: usual, from: [] }
    return exprNames(expr).length === 0 ? { value: this.w.value(expr, active), from: [] } : this.number(expr, active, lent)
  }
  source(name: string, active: Active, tags: string[]): string[] {
    const { w, id } = this
    const { content } = w
    const [family, ...rest] = name.split('.')
    const key = rest.join('.')
    const n = w.value(name, active, { tags })
    if (family === 'mod') return [`${large(ABILITY_NAMES[key as Ability])} bonus ${signed(n)}`]
    if (family === 'casting-mod') { const ability = castingOf(content, key, w.creature(id).progressions.find((p) => p.id === key)?.archetypes ?? [])?.ability; return ability ? [`${large(ABILITY_NAMES[ability])} bonus ${signed(n)}`] : [] }
    if (family === 'score') return [`${large(ABILITY_NAMES[key as Ability])} ${n}`]
    if (family === 'class' || family === 'path') return [`${content.progression(name).name} level ${n}`]
    if (name === 'level') return [`level ${n}`]
    if (name === 'bab') return [`base attack bonus ${signed(n)}`]
    if (name === 'ranks') return [count(n, 'rank')]
    if (family === 'leaning') return [`${content.leaning(name).name} ${n}`]
    if (name === 'casting') return [`level as a caster ${n}`]
    if (name === 'mythic.tier') return [`mythic tier ${n}`]
    const word = this.called(w.content.stats, key, 1)
    return [`${word?.replace(/^on /, '') ?? key} ${n}`]
  }
  /** What a stat or a rule is called. Of a family, such as resist.fire, `{}` is its last part. */
  called(table: Content['stats'], name: string, n = 0): string | null {
    const word = lookupName(table, name)?.word
    if (word === undefined) return null
    const text = typeof word === 'string' ? word : word[Math.abs(n) === 1 ? 0 : 1]
    const key = name.slice(name.indexOf('.') + 1)
    const { content } = this.w
    return text.replace('{}', ABILITY_NAMES[key as Ability] ? large(ABILITY_NAMES[key as Ability]) : content.skill(name)?.name ?? key.replaceAll('-', ' '))
  }
  /** Whether it can hold for them, and what has to be so at the moment. `theirs`: the feature works for them, and not for somebody they give it to. */
  condition(when: When | undefined, active: Active, lent: Lent, theirs: boolean): { can: boolean; words: string[]; tags: string[]; from: string[] } {
    const all = { can: true, words: [] as string[], tags: [] as string[], from: [] as string[] }
    if (!when) return all
    const join = (more: typeof all) => { all.can &&= more.can; all.words.push(...more.words); all.tags.push(...more.tags); all.from.push(...more.from) }
    const { content } = this.w
    for (const it of when.all ?? []) join(this.condition(it, active, lent, theirs))
    if (when.any) { const some = when.any.map((it) => this.condition(it, active, lent, theirs)).filter((it) => it.can); if (some.length === 0) all.can = false; else if (some.every((it) => it.words.length > 0)) { all.words.push(some.map((it) => it.words.join(' and ')).join(' or ')); all.tags.push(...some.flatMap((it) => it.tags)) } }
    // Only what stays as it is can rule something out. What is not so at the moment would only make the line longer.
    if (when.not && settled(when.not) && theirs && this.w.holds(when.not, active, {})) all.can = false
    if (when.tag !== undefined) {
      const choice = active.instance.state['choice']
      const tags = asList(when.tag).flatMap((tag) => (tag !== '$choice' ? [tag] : typeof choice === 'string' ? [choice] : []))
      if (tags.length === 0) all.can = false
      all.tags.push(...tags)
      const words = tags.filter((tag) => !tag.startsWith('class.')).map((tag) => (content.skill(tag) && tag.startsWith('skill.') ? content.skill(tag)!.name : content.find(tag)?.name ?? tag.replaceAll('-', ' ').replace(/^(two|one|off) /, '$1-')))
      if (words.length > 0) all.words.push(words.join(' or '))
    }
    if (when['target-is'] !== undefined) {
      const choice = active.instance.state['choice']
      const words = asList(when['target-is']).filter((it) => it !== '$source').flatMap((it) => (it !== '$choice' ? [it] : typeof choice === 'string' ? [choiceCalled(content, active.feature.id, choice)] : []))
      if (words.length > 0) all.words.push(`against ${words.join(' or ')}`)
    }
    if (theirs && when.has !== undefined && !this.w.holds({ has: when.has }, active, {})) all.can = false
    if (theirs && when.is !== undefined && !this.w.holds({ is: when.is }, active, {})) all.can = false
    if (when['at-least']) {
      const names = when['at-least'].flatMap(exprNames)
      if (names.every(isOwn)) {
        if (!this.w.holds({ 'at-least': when['at-least'] }, active, {})) all.can = false
        else all.from.push(...names.flatMap((name) => this.source(name, active, [])))
      }
    }
    return all
  }
  add(one: Omit<ComesTo, 'text'> & { text?: string }): void {
    const it = { ...one, text: one.text ?? `${one.value} ${one.what}` }
    if (!this.list.some((other) => other.text === it.text && other.when === it.when)) this.list.push(it)
  }

  feature(id: string, choice: string | null, subject = '', lent: Lent = {}, theirs = true): void {
    const key = `${id} ${subject}`
    if (this.#seen.has(key)) return
    this.#seen.add(key)
    const { w } = this
    const { content } = w
    const feature = content.feature(id)
    const state = { ...feature.state, ...(choice === null ? {} : { choice }), ...Object.fromEntries(Object.entries(lent).map(([name, { value }]) => [name, value])) }
    const active: Active = { feature, instance: { id: '', feature: id, bearer: { kind: 'creature', id: this.id }, source: 'build', ends: [], state }, bearer: this.id, owner: this.id, item: null, zone: null }
    const whole = this.condition(feature.when, active, lent, theirs)
    if (!whole.can) return
    const under = (words: readonly string[]) => [subject, words.join(' and ')].filter(Boolean).join(', ')

    const told: { what: string; text: string | null; n: number; words: string[]; from: string[] }[] = []
    for (const { stat, value, when } of feature.modifiers) {
      const so = this.condition(when, active, lent, theirs)
      if (!so.can) continue
      const skills = stat === 'skill.all' ? so.tags.filter((tag) => tag.startsWith('skill.') && content.skill(tag)) : []
      for (const skill of skills.length > 0 ? skills : [null]) {
        const found = this.number(value, active, lent, skill ? [skill] : so.tags) ?? (so.from.length > 0 && typeof value === 'number' ? { value, from: [] } : null)
        if (!found) continue
        const name = skill ?? stat
        told.push({ what: this.called(content.stats, name) ?? name.replaceAll(/[.-]/g, ' '), text: this.called(content.stats, name, found.value), n: found.value, words: skill ? [] : so.words, from: [...found.from, ...so.from] })
      }
    }
    // The same on every ability is said once.
    for (const one of told.filter((it) => it.what === this.called(content.stats, `ability-check.${ABILITIES[0]}`))) {
      const same = ABILITIES.map((a) => told.find((it) => it.what === this.called(content.stats, `ability-check.${a}`) && it.n === one.n && it.words.join() === one.words.join()))
      if (same.every((it) => it !== undefined)) { told.splice(told.indexOf(one), 1, { ...one, what: 'on ability checks', text: null }); for (const it of same) if (it !== one) told.splice(told.indexOf(it), 1) }
    }
    // What always counts comes before what counts only sometimes.
    const order = [...new Set(told.map((it) => it.what))]
    for (const { what, text, n, words, from } of told.sort((a, b) => order.indexOf(a.what) - order.indexOf(b.what) || a.words.length - b.words.length)) this.add({ what, value: signed(n), text: `${signed(n)} ${text ?? what}`, when: under(words), from: [...new Set(from)] })

    for (const { rule, add, set, when } of feature.rules) {
      const so = this.condition(when, active, lent, theirs)
      if (!so.can) continue
      const { each, instead } = lookupName(content.rules, rule) ?? {}
      const found = this.number(each && add !== undefined ? `(${add}) * ${each}` : add, active, lent, so.tags)
      const many = this.called(content.rules, rule) ?? rule.replaceAll(/[.-]/g, ' ')
      if (found) this.add({ what: many, value: signed(found.value), text: `${signed(found.value)} ${this.called(content.rules, rule, found.value) ?? many}`, when: under(so.words), from: [...found.from, ...so.from] })
      if (set === true && instead) { const [by, usual] = instead.map((name) => this.source(name, active, [])[0]!); this.add({ what: 'bonus', value: by!, text: `${by} in place of ${usual}`, when: under([]), from: [] }) }
      // One skill stands in for others.
      if (rule === 'skill-by' && typeof set === 'string' && content.skill(set)) for (const tag of so.tags) {
        const skill = content.skill(tag)
        if (!skill) continue
        const [better, own] = [w.stat(this.id, set, { ownSkill: true }).total, w.stat(this.id, skill.id, { ownSkill: true }).total]
        this.add({ what: skill.name, value: signed(better), text: `${signed(better)} in place of ${signed(own)}`, when: under([skill.name]), from: [] })
      }
    }
    for (const { amount } of feature.reductions) { const found = this.number(amount, active, lent); if (found) this.add({ what: 'damage reduction', value: String(found.value), text: `damage reduction ${found.value}`, when: subject, from: found.from }) }

    const actions = feature.actions.map((it) => content.action(it))
    for (const [name, { max, per }] of Object.entries(feature.resources)) {
      const found = this.number(max, active, lent)
      if (!found) continue
      // Something else can raise it, too.
      const n = Math.max(0, theirs ? w.stat(this.id, `resource.${name}`).total : found.value)
      const user = actions.find((it) => it.uses === name)
      const rounds = content.ofKind('action').some((it) => it.uses === name && it.toggle !== undefined)
      const time = { rest: 'a day', combat: 'a fight', round: 'a round' }[per]
      const what = `${rounds ? 'rounds' : 'times'} ${time}`
      this.add({ what, value: String(n), ...(n === 1 ? { text: `${rounds ? '1 round' : 'once'} ${time}` } : {}), when: user && user.name !== feature.name ? user.name : subject, from: found.from })
    }
    for (const action of actions) this.action(action, active, action.name === feature.name ? subject : action.name, lent)
    for (const it of Object.values(feature.on).flatMap((all) => asList<Listener>(all))) {
      const handler = content.handlers.get(it.handler)
      if (handler?.type === 'moment' && handler.amounts && this.condition(it.when, active, lent, theirs).can) this.#amounts(handler.amounts(handler.params.parse(it.params)), active, subject, lent)
    }
    if (feature.brings) { const found = this.number(feature.brings.level, active, lent); if (found && found.value > 0) this.add({ what: 'level of the companion', value: String(found.value), text: `a companion of level ${found.value}`, when: subject, from: feature.brings.level.toString().startsWith('stat.') ? [] : found.from }) }
    for (const other of broughtBy(content, id, choice)) this.feature(other, null, subject, {}, theirs)
    if (feature.aura && feature.aura.feature !== id) this.feature(feature.aura.feature, choice, subject, lent, false)
  }
  #amounts(all: readonly Amounts[], active: Active, subject: string, lent: Lent): void {
    for (const it of all) {
      if ('adds' in it) { const found = this.number(it.adds, active, lent); if (found) this.add({ what: it.to, value: signed(found.value), when: subject, from: found.from }) }
      else if ('lasts' in it) this.#lasts({ rounds: it.lasts }, active, subject, lent)
      else if ('gives' in it) this.#give(it.gives, it.state ?? {}, active, subject, lent)
      else this.#dice(it.is, it, active, subject, lent)
      if ('dc' in it) this.#dc(it.dc, active, subject, lent)
    }
  }
  #dice(what: string, { dice, times, bonus }: { dice?: string | undefined; times?: Expr | undefined; bonus?: Expr | undefined }, active: Active, subject: string, lent: Lent): void {
    const [often, more] = [this.#plain(times, active, lent, 1), this.#plain(bonus, active, lent, 0)]
    if (!often || !more || often.from.length + more.from.length === 0) return
    const { count: n, sides, bonus: fixed } = dice ? parseDice(dice) : { count: 0, sides: 0, bonus: 0 }
    const sum = fixed * often.value + more.value
    const value = n * often.value > 0 && sides > 0 ? `${n * often.value}d${sides}${sum ? signed(sum) : ''}` : String(sum)
    this.add({ what, value, when: subject, from: [...new Set([...often.from, ...more.from])] })
  }
  #dc(dc: Expr | undefined, active: Active, subject: string, lent: Lent): void {
    const found = this.number(dc, active, lent)
    if (found) this.add({ what: 'save DC', value: String(found.value), text: `save DC ${found.value}`, when: subject, from: found.from })
  }
  /** Somebody gets a feature, with numbers of this hero in its state. */
  #give(feature: string, state: Record<string, Expr>, active: Active, subject: string, lent: Lent): void {
    const mine = Object.fromEntries(Object.entries(state).flatMap(([name, expr]) => { const found = this.#plain(expr, active, lent, 0); return found ? [[name, found]] : [] }))
    this.feature(feature, null, subject, mine, false)
  }
  #lasts(duration: Duration, active: Active, subject: string, lent: Lent): void {
    if (typeof duration === 'string') return
    for (const [unit, expr] of Object.entries(duration)) { const found = this.number(expr, active, lent); if (found) { const value = count(found.value, unit.slice(0, -1)); this.add({ what: 'how long it lasts', value, text: `lasts ${value}`, when: subject, from: found.from }) } }
  }
  action(action: Action, active: Active, subject: string, lent: Lent): void {
    for (const it of action.damage) this.#dice('damage', it, active, subject, lent)
    if (action.heal) this.#dice('hit points healed', action.heal, active, subject, lent)
    this.#dc(action.save?.dc, active, subject, lent)
    for (const [what, expr, text] of [['missiles', action.shots, null], ['targets', action.target.count, (n: number) => `up to ${count(n, 'target')}`], ['feet wide', action.target.size, null], ['feet of range', typeof action.target.range === 'string' && ['touch', 'weapon'].includes(action.target.range) ? undefined : action.target.range, null]] as const) {
      const found = this.number(expr, active, lent)
      if (found) this.add({ what, value: String(found.value), ...(text ? { text: text(found.value) } : {}), when: subject, from: found.from })
    }
    for (const it of action.apply) { this.#lasts(it.duration, active, subject, lent); this.#give(it.feature, it.state, active, subject, lent) }
    if (action.zone) { this.#lasts(action.zone.duration, active, subject, lent); this.feature(action.zone.feature, null, subject, {}, false) }
    if (action.toggle) this.feature(action.toggle, null, subject, {})
    const handler = action.handler === undefined ? undefined : this.w.content.handlers.get(action.handler)
    if (handler?.type === 'action' && handler.amounts) this.#amounts(handler.amounts(handler.params.parse(action.params)), active, subject, lent)
  }
}
/** Nothing in it is about a single moment. */
const settled = (when: When): boolean => Object.entries(when).every(([key, value]) => (key === 'all' || key === 'any' ? (value as When[]).every(settled) : key === 'not' ? settled(value as When) : key === 'has' || key === 'is' || key === 'at-least'))

/** What a feature comes to for somebody, whether they have it or only think about it. `pick`: with what it is chosen for, such as "feature.skill-focus:skill.stealth". */
export function comesTo(w: World, id: string, pick: string): ComesTo[] {
  const [feature, choice] = splitChoice(pick)
  let at = w
  if (!w.has(id, feature)) {
    at = new World(copyState(w.state), w.content)
    at.creature(id).feats.push(pick)
    at.touch()
    syncFeatures(at, id)
  }
  const teller = new Teller(at, id)
  teller.feature(feature, choice)
  return teller.list
}
/** Whether any value of a feature, or of an ability that comes with it, leans on whoever has it. */
export function leansOnHero(content: Content, id: string): boolean {
  const feature = content.feature(id)
  const leans = (it: unknown): boolean => (typeof it === 'string' ? /(^|[^\w.-])(level|bab|ranks|(mod|casting-mod|class|path|stat|score)\.[a-z.-]+)($|[^\w.-])/.test(it) && !/^(class|path)\.[a-z-]+$/.test(it) : Array.isArray(it) ? it.some(leans) : typeof it === 'object' && it !== null && Object.values(it).some(leans))
  const { modifiers, rules, resources, on, reductions } = feature
  return leans([modifiers, rules, resources, reductions, Object.values(on)]) || feature.actions.some((it) => { const { damage, heal, save, apply, params } = content.action(it); return leans([damage, heal ?? null, save ?? null, apply, params]) })
}
