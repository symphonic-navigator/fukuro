// Steps on a number, such as a friend at 25: reached at one value, and kept until another. And who can stand where.
import type { StoryContent } from './content.ts'
import { kindOf, type Json } from './names.ts'
import type { Condition, Effect, EventQuery, StateDef, StepDef } from './schema.ts'
import { allDefinitions, sitesOf } from './sites.ts'

/** Between the two in the name of whoever has a value towards somebody. */
export const TOWARD = '>'
export const pairOf = (of: string, toward: string): string => `${of}${TOWARD}${toward}`
export const partsOf = (owner: string): { of: string; toward: string | null } => {
  const at = owner.indexOf(TOWARD)
  return at < 0 ? { of: owner, toward: null } : { of: owner.slice(0, at), toward: owner.slice(at + 1) }
}

/** On a step one stays until the value is clearly back, so nobody flickers at its edge. */
const stands = ({ from, until }: StepDef, value: number, already: boolean): boolean => {
  const line = already ? until : from
  return from > until ? value >= line : value <= line
}
/** The steps a value stands on, after it has stood on others. */
export const stepsAt = (def: StateDef, value: Json, before: readonly string[] = []): string[] =>
  typeof value !== 'number' ? [] : def.steps.filter((s) => stands(s, value, before.includes(s.id))).map((s) => s.id)
/** What the player reads: the step that is farthest out, or what lies between them. */
export function stepName(def: StateDef, on: readonly string[]): string | undefined {
  const mine = def.steps.filter((s) => on.includes(s.id)).sort((a, b) => (a.from > a.until ? b.from - a.from : a.from - b.from))
  return mine[0]?.name ?? def.between
}
/** One value for each combination of steps somebody can stand on. */
export function zonesOf(def: StateDef): number[] {
  const all = def.steps.map((s) => s.id)
  const [low, high] = def.range ?? [-Infinity, Infinity]
  const edges = [...new Set([low, high, ...def.steps.flatMap((s) => [s.from, s.until])])].filter((v) => Number.isFinite(v) && v >= low && v <= high).sort((a, b) => a - b)
  const values = [...edges, ...edges.slice(1).map((v, i) => (v + edges[i]!) / 2)]
  const zones = new Map<string, number>()
  // First those that are clear, whatever was before.
  const clear = (v: number) => stepsAt(def, v).join() === stepsAt(def, v, all).join()
  for (const v of [...values.filter(clear), ...values.filter((v) => !clear(v))]) {
    const key = stepsAt(def, v).join()
    if (!zones.has(key)) zones.set(key, v)
  }
  return [...zones.values()]
}

// ---- what the content asks and does ----

export interface Whose { of?: string | undefined; toward?: string | undefined }
const parts = (c: Condition): Condition[] => ['all', 'any', 'none', 'count'].flatMap((head) => { const list = (c as Record<string, unknown>)[head]; return Array.isArray(list) ? (list as Condition[]) : [] })
const word = (value: Json | undefined): string | undefined => (typeof value === 'string' ? value : undefined)
export interface Asked extends Whose { state: string; /** Undefined: any of them, or a bare value. */ step?: string | undefined; bare: boolean }
/** Every question about a state in a condition, also those about its steps in the log. */
export function askedOf(c: Condition): Asked[] {
  const query = (q: EventQuery): Asked[] => (q.happened === 'step' && typeof q.with?.['state'] === 'string' ? [{ state: q.with['state'], of: word(q.with['of']), toward: word(q.with['toward']), step: word(q.with['step']), bare: false }] : [])
  return [
    ...parts(c).flatMap(askedOf),
    ...('state' in c ? [{ state: c.state, of: c.of, toward: c.toward, step: c.step, bare: c.step === undefined || c.is !== undefined || c['at-least'] !== undefined || c['at-most'] !== undefined }] : []),
    ...('happened' in c ? [...query(c), ...(c.before ? query(c.before) : [])] : []),
    ...('since' in c && typeof c.since !== 'string' ? query(c.since) : []),
  ]
}
/** `endless`: can be done again and again. `always`: and nothing stands in the way of it. */
export interface Source extends Whose { by?: number; to?: number; endless: boolean; always: boolean }
export function sourcesOf(content: StoryContent, state: string): Source[] {
  const found: Source[] = []
  for (const def of allDefinitions(content)) for (const site of sitesOf(def)) {
    if (site.is !== 'effect') continue
    const e: Effect = site.value
    const minds = 'deed' in e ? mindedBy(content, e.deed).filter((m) => m.state === state) : []
    const mine = 'change' in e ? e.change === state : 'set' in e && e.set === state
    if (!mine && minds.length === 0) continue
    const holder: { leave?: unknown; once?: unknown; check?: unknown; when?: unknown } = site.path.slice(0, -2).reduce<unknown>((it, key) => (it as Record<PropertyKey, unknown>)[key], def) as object
    const option = kindOf(def.id) === 'dialogue' || kindOf(def.id) === 'contribution' ? 'leave' in holder : false
    const endless = option ? (holder.once ?? (holder.check ? 'ever' : 'no')) !== 'ever'
      : kindOf(def.id) === 'reaction' ? holder.once !== true
        : kindOf(def.id) === 'quest' ? (def as { reopens: boolean }).reopens : true
    const always = option && endless && !holder.when && !holder.check
    found.push(...minds.map(({ of, by }) => ({ of, by, endless, always })))
    const { of, toward } = e as Whose
    if (mine) found.push({ of, toward, endless, always, ...('change' in e ? { by: e.by } : typeof (e as { to: Json }).to === 'number' ? { to: (e as { to: number }).to } : {}) })
  }
  for (const hook of content.hooks.values()) if (hook.writes.includes(state)) for (const by of [Infinity, -Infinity]) found.push({ by, endless: true, always: false })
  return found
}
/** What a deed can write: the numbers of everybody who minds it. */
export const mindedBy = (content: StoryContent, deed: string): { of: string; state: string; by: number }[] =>
  content.all('character').flatMap((c) => Object.entries(c.minds).flatMap(([state, deeds]) => (deeds[deed] ? [{ of: c.id, state, by: deeds[deed] }] : [])))
/** Whether both can mean the same. Words such as "speaker" can be anybody. */
export const mayBe = (a: Whose, b: Whose): boolean => {
  const same = (x: string | undefined, y: string | undefined) => x === undefined || y === undefined || x === y || kindOf(x) !== 'character' || kindOf(y) !== 'character'
  return same(a.of, b.of) && same(a.toward, b.toward)
}
/** The lowest and the highest that all of it together can come to. */
export function boundsOf(def: StateDef, whose: Whose, sources: readonly Source[]): [number, number] {
  const mine = sources.filter((s) => mayBe(s, whose))
  const begins = [typeof def.start === 'number' && def.starts.length === 0 ? def.start : null, ...def.starts.filter((s) => mayBe(s, whose)).map((s) => s.is), ...mine.map((s) => s.to ?? null)].filter((v): v is number => typeof v === 'number')
  if (begins.length === 0 || (typeof def.start !== 'number' && def.starts.length === 0)) begins.push(startNumber(def))
  const sum = (sign: 1 | -1) => mine.reduce((all, s) => all + (s.by !== undefined && s.by * sign > 0 ? (s.endless ? sign * Infinity : s.by) : 0), 0)
  return [Math.min(...begins) + sum(-1), Math.max(...begins) + sum(1)]
}
export const startNumber = (def: StateDef): number => (typeof def.start === 'number' ? def.start : Math.min(Math.max(0, def.range?.[0] ?? 0), def.range?.[1] ?? 0))
