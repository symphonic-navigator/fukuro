// What conditions and effects mention. The validator, hooks and "why" live from this.
import { kindOf, type Json } from './names.ts'
import type { Condition, Effect, EventQuery } from './schema.ts'

export type RefKind = 'state' | 'character' | 'group' | 'item' | 'place' | 'dialogue' | 'quest' | 'merchant' | 'bark' | 'node' | 'option' | 'objective' | 'fact' | 'event' | 'action' | 'effect' | 'unknown'
export interface Ref { kind: RefKind; id: string; path: PropertyKey[]; writes: boolean; /** Whose fact it is. */ of?: string; /** Only whose value it is. What becomes of them does not change it. */ owner?: boolean }
type Path = readonly PropertyKey[]
const words = new Set(['speaker', 'roller', 'main', 'anyone', 'everyone', 'owner', 'player'])

const thing = (id: string, path: Path, writes = false): Ref => ({ kind: (kindOf(id) as RefKind | undefined) ?? 'unknown', id, path: [...path], writes })
const whom = (of: string | undefined, path: Path, word = 'of'): Ref[] => (of === undefined || words.has(of) ? [] : [thing(of, [...path, word])])
const owners = (it: { of?: string | undefined; toward?: string | undefined }, path: Path): Ref[] => [...whom(it.of, path), ...whom(it.toward, path, 'toward')].map((r) => ({ ...r, owner: true }))
/** Every ID inside of parameters. Other words are left alone. */
function inside(value: Json | undefined, path: Path): Ref[] {
  if (typeof value === 'string') return /^[a-z]+\.[a-z0-9-]+$/.test(value) && kindOf(value) ? [thing(value, path)] : []
  if (Array.isArray(value)) return value.flatMap((v, i) => inside(v, [...path, i]))
  return value !== null && typeof value === 'object' ? Object.entries(value).flatMap(([k, v]) => inside(v, [...path, k])) : []
}
function query(q: EventQuery, path: Path): Ref[] {
  const named = q.happened === 'chosen' ? 'option' as const : q.happened === 'said' ? 'node' as const : null
  const id = named && q.with?.[named]
  const inner: Ref[] = named && typeof id === 'string' ? [{ kind: named, id, path: [...path, 'with', named], writes: false }] : []
  return [{ kind: 'event', id: q.happened, path: [...path, 'happened'], writes: false }, ...inner, ...inside(q.with ?? {}, [...path, 'with']).map((r) => (q.happened === 'step' && r.path.at(-1) !== 'state' ? { ...r, owner: true } : r))]
}
export function refsOf(c: Condition, path: Path = []): Ref[] {
  for (const head of ['all', 'any', 'none', 'count'] as const) {
    const parts = (c as Record<string, Condition[] | undefined>)[head]
    if (Array.isArray(parts)) return parts.flatMap((part, i) => refsOf(part, [...path, head, i]))
  }
  if ('state' in c) return [thing(c.state, [...path, 'state']), ...owners(c, path), ...inside(c.is, [...path, 'is']), ...inside(c.includes, [...path, 'includes'])]
  if ('fact' in c) return [{ kind: 'fact', id: c.fact, path: [...path, 'fact'], writes: false, of: c.of }, ...whom(c.of, path)]
  if ('held' in c || 'obtained' in c) {
    const head = 'held' in c ? 'held' : 'obtained'
    return ('held' in c ? [c.held] : [c.obtained]).flat().map((id) => thing(id, [...path, head]))
  }
  if ('option' in c) return [{ kind: 'option', id: c.option, path: [...path, 'option'], writes: false }]
  if ('since' in c) return typeof c.since === 'string' ? [thing(c.since, [...path, 'since'])] : query(c.since, [...path, 'since'])
  if ('happened' in c) return [...query(c, path), ...(c.before ? query(c.before, [...path, 'before']) : [])]
  if ('quest' in c) return [thing(c.quest, [...path, 'quest'])]
  if ('objective' in c) return [{ kind: 'objective', id: c.objective, path: [...path, 'objective'], writes: false }]
  for (const head of ['fate', 'hostile', 'in-party', 'here'] as const) if (head in c) return [thing((c as Record<string, string>)[head]!, [...path, head])]
  return []
}
export function refsOfEffect(e: Effect, path: Path = []): Ref[] {
  for (const head of ['set', 'change', 'add', 'remove', 'give', 'take', 'fate', 'hostile', 'calm', 'quest'] as const) {
    if (!(head in e)) continue
    const it = e as Record<string, Json> & { of?: string; toward?: string }
    return [thing(it[head] as string, [...path, head], true), ...owners(it, path), ...inside(it['value'], [...path, 'value']), ...inside(it['to'], [...path, 'to'])]
  }
  if ('objective' in e) return [{ kind: 'objective', id: e.objective, path: [...path, 'objective'], writes: true }]
  if ('say' in e) return [thing(e.say, [...path, 'say'])]
  if ('start' in e) return [kindOf(e.start) ? thing(e.start, [...path, 'start']) : { kind: 'action', id: e.start, path: [...path, 'start'], writes: true }, ...inside(e.with, [...path, 'with'])]
  return 'with' in e ? [{ kind: 'effect', id: e.do, path: [...path, 'do'], writes: true }, ...inside(e.with, [...path, 'with'])] : []
}
