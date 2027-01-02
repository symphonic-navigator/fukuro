// Conditions only read, and always say why.
import type { StoryContent } from './content.ts'
import type { Host } from './host.ts'
import type { LogIndex } from './log.ts'
import { keyOf, type Json } from './names.ts'
import { secondsOf, type Condition, type EventQuery, type FateName, type QuestStatus, type StateDef, type Test } from './schema.ts'
import type { StoryEvent, StoryState } from './state.ts'
import { pairOf, partsOf, stepName, stepsAt } from './steps.ts'

/** Whom "speaker", "roller" and "owner" stand for. */
export interface Asker { speaker?: string | null; roller?: string | null; owner?: string | null; player?: string | null }
/** One picture of story and world, to be asked. */
export interface Reader<W> { content: StoryContent; host: Host<W>; story: StoryState; world: W; index: LogIndex; asker: Asker }

/** The answer to a condition: whether it is met, and what was looked at. */
export interface Explanation {
  met: boolean
  /** The first word of the condition, or what was in the way. */
  code: string
  values: { [name: string]: Json }
  parts?: Explanation[]
  /** Set for secret things: all that a player may read. */
  hint?: string
}

export const DEFAULT_PLAYER = 'player'

export function startValue(def: StateDef): Json {
  if (def.start !== undefined) return def.start
  switch (def.kind) {
    case 'flag': return false
    case 'number': return Math.min(Math.max(0, def.range?.[0] ?? 0), def.range?.[1] ?? 0)
    case 'stage': return def.values?.[0] ?? ''
    case 'set': return []
    case 'time': return null
  }
}
/** Everybody a subject stands for. Empty if there is nobody, as with "speaker" outside of a conversation. */
export function subjects<W>(r: Reader<W>, of: string): string[] {
  switch (of) {
    case 'speaker': return r.asker.speaker ? [r.asker.speaker] : []
    case 'roller': return r.asker.roller ? [r.asker.roller] : []
    case 'owner': return r.asker.owner ? [r.asker.owner] : []
    case 'player': return [r.asker.player ?? DEFAULT_PLAYER]
    case 'main': return [r.host.party(r.world).main]
    case 'anyone': case 'everyone': return r.host.party(r.world).present
    default: return [of]
  }
}
/** Where it begins for this owner. */
export function startOf<W>(r: Reader<W>, def: StateDef, owner: string): Json {
  if (def.starts.length === 0) return startValue(def)
  const { of, toward } = partsOf(owner)
  return def.starts.find((s) => subjects(r, s.of).includes(of) && toward !== null && subjects(r, s.toward).includes(toward))?.is ?? startValue(def)
}
/** Under which names the values of a state are kept. */
export function ownersOf<W>(r: Reader<W>, def: StateDef, of: string | undefined, toward?: string): string[] {
  if (def.owner === 'pair') return of === undefined || toward === undefined ? [] : subjects(r, of).flatMap((a) => subjects(r, toward).filter((b) => b !== a).map((b) => pairOf(a, b)))
  if (def.owner === 'world' || def.owner === 'party') return [def.owner]
  if (def.owner === 'player') return of === undefined || of === 'player' || of === 'anyone' || of === 'everyone' ? [r.asker.player ?? DEFAULT_PLAYER] : subjects(r, of)
  return of === undefined ? [] : subjects(r, of)
}
export function valueOf<W>(r: Reader<W>, def: StateDef, owner: string): Json {
  if (def.when) return holds(def.when, { ...r, asker: { ...r.asker, owner } })
  return r.story.values[owner]?.[def.id] ?? startOf(r, def, owner)
}
/** The steps a number stands on. */
export function stepsOf<W>(r: Reader<W>, def: StateDef, owner: string): string[] {
  if (def.steps.length === 0) return []
  const kept = r.story.steps[owner]?.[def.id]
  return kept ? kept.filter((id) => def.steps.some((s) => s.id === id)) : stepsAt(def, valueOf(r, def, owner))
}
function passes(value: Json, test: Test, on: readonly string[] = []): boolean {
  let asked = false
  if (test.step !== undefined) {
    asked = true
    if (!on.includes(test.step)) return false
  }
  if (test.is !== undefined) {
    asked = true
    if (!(Array.isArray(test.is) ? test.is.some((v) => v === value) : test.is === value)) return false
  }
  if (test['at-least'] !== undefined) {
    asked = true
    if (typeof value !== 'number' || value < test['at-least']) return false
  }
  if (test['at-most'] !== undefined) {
    asked = true
    if (typeof value !== 'number' || value > test['at-most']) return false
  }
  if (test.includes !== undefined) {
    asked = true
    if (!Array.isArray(value) || !value.includes(test.includes)) return false
  }
  return asked || (value !== false && value !== null)
}
const wants = (test: Test): { [name: string]: Json } => Object.fromEntries((['is', 'at-least', 'at-most', 'includes', 'step'] as const).filter((k) => test[k] !== undefined).map((k) => [k, test[k]!]))

export const totals = <W>(r: { host: Host<W>; world: W }): Map<string, number> => {
  const sum = new Map<string, number>()
  for (const { item, count } of r.host.holdings(r.world)) sum.set(item, (sum.get(item) ?? 0) + count)
  return sum
}
const itemsOf = (content: StoryContent, ids: string | string[]): string[] => [...new Set([ids].flat().flatMap((id) => content.members(id)))]

/** Words in a question that mean somebody else whenever somebody else asks. */
const ASKERS = ['speaker', 'main', 'owner', 'anyone']
/** Entries that fit: every field that is asked for has the value, or belongs to the group. */
export function eventsLike<W>(r: Reader<W>, query: EventQuery): readonly StoryEvent[] {
  const depends = query.with !== undefined && Object.values(query.with).some((wanted) => ASKERS.includes(wanted as string))
  return depends ? findEvents(r, query, r.index) : r.index.answer(query, query.happened, r.content, (index) => findEvents(r, query, index))
}
function findEvents<W>(r: Reader<W>, query: EventQuery, index: LogIndex): readonly StoryEvent[] {
  const fields = Object.entries(query.with ?? {}).map(([name, wanted]) => {
    const values = typeof wanted !== 'string' ? [wanted] : ASKERS.includes(wanted) ? subjects(r, wanted) : r.content.members(wanted)
    return [name, values.map((v) => (typeof v === 'string' ? keyOf(v) : v))] as const
  })
  const words = fields.find(([, values]) => values.every((v) => typeof v === 'string'))
  const found = words ? words[1].flatMap((word) => index.with(query.happened, words[0], word as string)) : index.ofType(query.happened)
  // One entry can hold several of the words.
  const candidates = words && words[1].length > 1 ? [...new Set(found)].sort((a, b) => a.n - b.n) : found
  return candidates.filter((event) => fields.every(([name, values]) => {
    const value = event[name] ?? null
    if (Array.isArray(value)) return value.some((v) => values.includes(typeof v === 'string' ? keyOf(v) : v))
    return values.includes(typeof value === 'string' ? keyOf(value) : value)
  }))
}
export const fateOf = (story: StoryState, character: string): FateName => story.fates[character]?.is ?? 'alive'
export const isHere = <W>(r: Reader<W>, character: string): boolean => fateOf(r.story, character) === 'alive' && r.host.here(r.world).includes(character)

const evaluating = new Set<string>()
export function objectiveStatus<W>(r: Reader<W>, id: string): 'open' | 'done' | 'passed' {
  const home = r.content.objective(id)
  if (!home) return 'open'
  const quest = r.story.quests[home.quest.id]
  const known = quest?.objectives[keyOf(id)]
  if (known && !(home.objective['must-hold'] && quest!.status === 'active')) return known
  if (known === 'passed' || quest?.status !== 'active') return known ?? 'open'
  // Within a conversation it reads as done at once, although it only sticks at the commit.
  if (evaluating.has(id)) return 'open'
  evaluating.add(id)
  try {
    return holds(home.objective.done, { ...r, asker: { player: r.asker.player ?? null } }) ? 'done' : 'open'
  } finally {
    evaluating.delete(id)
  }
}

/** Whose value a condition about a state looks at, and which of them fit. */
function stateOf<W>(c: Extract<Condition, { state: string }>, r: Reader<W>) {
  const def = r.content.get('state', c.state)
  const owners = ownersOf(r, def, c.of, c.toward)
  const values = owners.map((owner) => valueOf(r, def, owner))
  const on = owners.map((owner) => (c.step === undefined ? [] : stepsOf(r, def, owner)))
  const fits = values.map((value, i) => passes(value, c, on[i]))
  const met = fits.length > 0 && (c.of === 'everyone' || c.toward === 'everyone' ? fits.every(Boolean) : fits.some(Boolean))
  return { def, owners, values, on, fits, met }
}
/** Whether a condition is met, and no word why. Stops at the first part that decides, so ask this wherever nobody reads the explanation. */
export function holds<W>(c: Condition, r: Reader<W>): boolean {
  if ('all' in c) return c.all.every((part) => holds(part, r))
  if ('any' in c) return c.any.some((part) => holds(part, r))
  if ('none' in c) return !c.none.some((part) => holds(part, r))
  if ('state' in c) return stateOf(c, r).met
  return evaluate(c, r).met
}

export function evaluate<W>(condition: Condition, r: Reader<W>): Explanation {
  const c = condition
  if ('all' in c || 'any' in c || 'none' in c || 'count' in c) {
    const code = 'all' in c ? 'all' : 'any' in c ? 'any' : 'none' in c ? 'none' : 'count'
    const parts = ('all' in c ? c.all : 'any' in c ? c.any : 'none' in c ? c.none : c.count).map((part) => evaluate(part, r))
    const met = parts.filter((p) => p.met).length
    const needs = 'all' in c ? parts.length : 'count' in c ? c['at-least'] : 1
    return { met: 'none' in c ? met === 0 : met >= needs, code, values: { met, needs: 'none' in c ? 0 : needs, of: parts.length }, parts }
  }
  if ('state' in c) {
    const { def, owners, values, on, fits, met } = stateOf(c, r)
    const best = values[Math.max(0, fits.indexOf(true))] ?? null
    return {
      met, code: 'state', values: { state: c.state, ...(c.of === undefined ? {} : { of: c.of }), ...(c.toward === undefined ? {} : { toward: c.toward }), value: best, ...wants(c), ...(c.step === undefined ? {} : { on: on[Math.max(0, fits.indexOf(true))] ?? [] }) },
      ...(def.when && owners.length > 0 ? { parts: [evaluate(def.when, { ...r, asker: { ...r.asker, owner: owners[Math.max(0, fits.indexOf(true))]! } })] } : {}),
      ...(def.secret ? { hint: def.hint } : {}),
    }
  }
  if ('fact' in c) {
    const who = subjects(r, c.of)
    const values = who.map((character) => r.host.fact(r.world, c.fact, character))
    const fits = values.map((value) => passes(value, c))
    return { met: fits.length > 0 && (c.of === 'everyone' ? fits.every(Boolean) : fits.some(Boolean)), code: 'fact', values: { fact: c.fact, of: c.of, value: values[Math.max(0, fits.indexOf(true))] ?? null, ...wants(c) } }
  }
  if ('held' in c || 'obtained' in c) {
    const ids = 'held' in c ? c.held : c.obtained
    const now = totals(r)
    const count = itemsOf(r.content, ids).reduce((sum, item) => sum + Math.max(now.get(item) ?? 0, 'held' in c ? 0 : r.index.most(item)), 0)
    const needs = c['at-least'] ?? 1
    return { met: count >= needs, code: 'held' in c ? 'held' : 'obtained', values: { item: ids, count, needs } }
  }
  if ('option' in c) {
    const is = r.index.chosen(c.option) ? 'chosen' : r.index.offered(c.option) ? 'refused' : 'never-offered'
    return { met: is === c.was, code: 'option', values: { option: c.option, is, was: c.was } }
  }
  if ('since' in c) {
    const needs = secondsOf(c['at-least'])
    const def = typeof c.since === 'string' ? r.content.get('state', c.since) : null
    const from = def ? valueOf(r, def, def.owner === 'party' ? 'party' : 'world') : (eventsLike(r, c.since as EventQuery).at(-1)?.at ?? null)
    const passed = typeof from === 'number' ? r.host.clock(r.world) - from : null
    return { met: passed !== null && passed >= needs, code: 'since', values: { since: typeof c.since === 'string' ? c.since : { happened: c.since.happened, with: c.since.with ?? {} }, passed, needs } }
  }
  if ('happened' in c) {
    const found = eventsLike(r, c)
    const needs = c['at-least'] ?? 1
    const first = found[0]
    const other = c.before ? eventsLike(r, c.before)[0] : undefined
    return { met: found.length >= needs && (!c.before || (first !== undefined && (other === undefined || first.n < other.n))), code: 'happened', values: { happened: c.happened, with: c.with ?? {}, count: found.length, needs, ...(c.before ? { before: { happened: c.before.happened, with: c.before.with ?? {} } } : {}) } }
  }
  if ('quest' in c) {
    const quest = r.story.quests[c.quest]
    const status: QuestStatus = quest?.status ?? 'unknown'
    const met = (c.is === undefined || [c.is].flat().includes(status)) && (c.outcome === undefined || (quest?.outcome != null && keyOf(quest.outcome) === keyOf(c.outcome)))
    return { met, code: 'quest', values: { quest: c.quest, status, ...(c.is === undefined ? {} : { is: c.is }), ...(c.outcome === undefined ? {} : { outcome: c.outcome }) } }
  }
  if ('objective' in c) {
    const status = objectiveStatus(r, c.objective)
    return { met: status === c.is, code: 'objective', values: { objective: c.objective, status, is: c.is } }
  }
  if ('fate' in c) {
    const fate = fateOf(r.story, c.fate)
    return { met: [c.is].flat().includes(fate), code: 'fate', values: { character: c.fate, fate, is: c.is } }
  }
  if ('hostile' in c) return { met: r.story.hostile.includes(c.hostile), code: 'hostile', values: { character: c.hostile } }
  if ('in-party' in c) return { met: r.host.party(r.world).present.includes(c['in-party']), code: 'in-party', values: { character: c['in-party'] } }
  return { met: isHere(r, c.here), code: 'here', values: { character: c.here } }
}

const WHO: Record<string, string> = { speaker: 'the one who talks', roller: 'the one who rolls', main: 'the main character', anyone: 'anyone in the party', everyone: 'everyone in the party', owner: 'the character', player: 'the player' }
/**
 * An explanation in words. Players read hints in place of secrets, and only what is missing;
 * authors read everything. A game with other languages renders the codes and values itself.
 */
export function say(e: Explanation, content: StoryContent, reader: 'player' | 'author' = 'player'): string {
  if (reader === 'player' && e.hint !== undefined) return e.hint
  const v = e.values
  const name = (id: Json | undefined): string => (Array.isArray(id) ? id.map(name).join(' or ') : typeof id !== 'string' ? String(id) : id in WHO ? WHO[id]! : reader === 'player' ? content.nameOf(id) : id)
  const range = (): string => ('is' in v ? (Array.isArray(v['is']) ? v['is'].join(' or ') : String(v['is'])) : 'at-least' in v ? `at least ${v['at-least']}` : 'at-most' in v ? `at most ${v['at-most']}` : 'includes' in v ? `with ${name(v['includes'])}` : 'yes')
  const mark = reader === 'author' ? (e.met ? '✓ ' : '✗ ') : ''
  const event = (q: Json | undefined): string => {
    const { happened, with: fields } = q as { happened: string; with: Record<string, Json> }
    return `${happened}${Object.keys(fields).length > 0 ? ` (${Object.entries(fields).map(([k, x]) => `${k} ${name(x)}`).join(', ')})` : ''}`
  }
  switch (e.code) {
    case 'all': case 'any': case 'none': case 'count': {
      const all = e.parts ?? []
      const shown = reader === 'author' || e.met ? all : e.code === 'none' ? all.filter((p) => p.met) : all.filter((p) => !p.met)
      const words = [...new Set(shown.map((p) => say(p, content, reader)))]
      if (e.code === 'none') return `${mark}none of: ${words.join('; ')}`
      if (e.code === 'count') return `${mark}at least ${v['needs']} of: ${words.join('; ')}`
      return words.length === 1 && reader === 'player' ? words[0]! : reader === 'player' ? words.join(e.code === 'any' ? ', or ' : ', and ') : `${mark}${e.code}(${words.join('; ')})`
    }
    case 'state': {
      const title = `${name(v['state'])}${'of' in v && !(reader === 'player' && ['speaker', 'owner'].includes(String(v['of']))) ? ` of ${name(v['of'])}` : ''}${'toward' in v ? ` toward ${name(v['toward'])}` : ''}`
      if (reader === 'player' && e.parts) return say(e.parts[0]!, content, reader)
      if ('step' in v) {
        const def = content.find('state', String(v['state']))
        const wanted = def?.steps.find((s) => s.id === v['step'])?.name ?? String(v['step'])
        const is = def && stepName(def, v['on'] as string[])
        return `${mark}${title}: needs ${wanted}${is === undefined ? '' : `, is ${is}`}${reader === 'author' ? ` (${JSON.stringify(v['value'])})` : ''}`
      }
      return `${mark}${title}: needs ${range()}, is ${JSON.stringify(v['value'])}${e.parts ? ` because ${say(e.parts[0]!, content, reader)}` : ''}`
    }
    case 'fact': return `${mark}${v['fact']} of ${name(v['of'])}: needs ${range()}${v['value'] === null ? '' : `, is ${Array.isArray(v['value']) ? v['value'].join(', ') : v['value']}`}`
    case 'held': return `${mark}needs ${v['needs'] === 1 ? '' : `${v['needs']} × `}${name(v['item'])}${reader === 'author' ? `, has ${v['count']}` : ''}`
    case 'obtained': return `${mark}must have had ${v['needs'] === 1 ? '' : `${v['needs']} × `}${name(v['item'])}`
    case 'option': return reader === 'player' ? 'depends on what was said before' : `${mark}${v['option']} must be ${v['was']}, is ${v['is']}`
    case 'since': return `${mark}so much time must have passed since ${typeof v['since'] === 'string' ? name(v['since']) : event(v['since'])}: ${v['needs']} seconds${reader === 'author' ? `, is ${v['passed']}` : ''}`
    case 'happened': return `${mark}must have happened: ${event(v as Json)}${'before' in v ? ` before ${event(v['before'])}` : ''}`
    case 'quest': if (reader === 'player') return v['status'] === 'unknown' ? 'depends on something you have not heard of' : `depends on the quest "${name(v['quest'])}"`
      return `${mark}${name(v['quest'])}: needs ${'outcome' in v ? String(v['outcome']) : [v['is']].flat().join(' or ')}, is ${v['status']}`
    case 'objective': return `${mark}${reader === 'player' ? (content.objective(String(v['objective']))?.objective.text ?? 'an objective') : v['objective']}: needs ${v['is']}, is ${v['status']}`
    case 'fate': return `${mark}${name(v['character'])} must be ${[v['is']].flat().join(' or ')}, is ${v['fate']}`
    case 'hostile': return `${mark}${name(v['character'])} must be hostile`
    case 'in-party': return `${mark}${name(v['character'])} must be in the party`
    case 'here': return `${mark}${name(v['character'])} must be here`
    default: return String(v['because'] ?? e.code)
  }
}
export const refusal = (code: string, because: string, more: { [name: string]: Json } = {}): Explanation => ({ met: false, code, values: { because, ...more } })
