// Effects change the working copy and nothing else.
import { sayBark } from './bark.ts'
import { ownersOf, startOf, stepsOf, subjects, totals, valueOf, type Asker } from './conditions.ts'
import type { StoryContent } from './content.ts'
import type { Draft } from './draft.ts'
import { canonical, kindOf, type Json } from './names.ts'
import { completeObjective, doQuest } from './quests.ts'
import type { Effect, FateName, StateDef } from './schema.ts'
import { partsOf, stepsAt, type Whose } from './steps.ts'

export interface EffectContext {
  /** The deed that somebody minds. */
  deed?: string
  /** Who can hear it: characters and groups. Without it, everybody on the spot. */
  hears?: readonly string[] | undefined
  /** What to blame if something is wrong. */
  source: string
  asker: Asker
  /** Set if a character of the player does this. Then others may take offence. */
  by?: string
}

function write<W>(draft: Draft<W>, id: string, { of, toward }: Whose, ctx: EffectContext, next: (now: Json, def: StateDef) => Json | undefined): void {
  const def = draft.content.get('state', id)
  if (def.when) return draft.problem('derived-written', `${id} is a derived state. It cannot be written.`, ctx.source)
  const reader = draft.reader(ctx.asker)
  const owners = ownersOf(reader, def, of, toward)
  if (owners.length === 0) draft.problem('nobody', `${id} needs to know whose. "${of ?? 'of'}" is nobody here.`, ctx.source)
  for (const owner of owners) {
    let value = next(valueOf(reader, def, owner), def)
    if (value === undefined) continue
    if (def.kind === 'time' && value === 'now') value = draft.host.clock(draft.world)
    if (def.kind === 'number') {
      if (typeof value !== 'number') return draft.problem('no-such-value', `${id} is a number, not ${JSON.stringify(value)}.`, ctx.source)
      if (def.range) value = Math.min(Math.max(value, def.range[0]), def.range[1])
    }
    const members = Array.isArray(value) ? value : [value]
    if ((def.kind === 'set') !== Array.isArray(value) || (def.kind === 'flag' && typeof value !== 'boolean') || (def.values && members.some((v) => !def.values!.includes(String(v))))) {
      return draft.problem('no-such-value', `${id} cannot be ${JSON.stringify(value)}.${def.values ? ` Possible: ${def.values.join(', ')}.` : ''}`, ctx.source)
    }
    const before = stepsOf(reader, def, owner)
    const was = valueOf(reader, def, owner)
    keep(draft.story.values, owner, id, canonical(value) === canonical(startOf(reader, def, owner)) ? undefined : value)
    const after = stepsAt(def, value, before)
    // Only what somebody shows needs a memory: why it has moved.
    if (def.show.length > 0 && def.kind === 'number' && value !== was) draft.log('moved', { state: id, owner, by: (value as number) - (was as number), value, source: ctx.source, ...(ctx.deed === undefined ? {} : { deed: ctx.deed }), ...(after.join() === before.join() ? {} : { crossed: true }) })
    if (def.steps.length === 0) continue
    keep(draft.story.steps, owner, id, canonical(after) === canonical(stepsAt(def, value)) ? undefined : after)
    const tell = (step: string, is: string) => draft.log('step', { state: id, ...partsOf(owner), step, is })
    for (const { id: step } of def.steps) if (before.includes(step) && !after.includes(step)) tell(step, 'left')
    for (const { id: step } of def.steps) if (!before.includes(step) && after.includes(step)) tell(step, 'reached')
  }
}

function keep<T>(all: Record<string, Record<string, T>>, owner: string, id: string, value: T | undefined): void {
  const mine = (all[owner] ??= {})
  if (value === undefined) delete mine[id]
  else mine[id] = value
  if (Object.keys(mine).length === 0) delete all[owner]
}

/** Gives a character a fate, here and in the world. Whoever cannot be killed falls unconscious. */
export function setFate<W>(draft: Draft<W>, character: string, wanted: FateName, by: string | null, cause: string | null, witnesses?: string[]): void {
  const is = wanted === 'dead' && !draft.content.killable(character) ? 'unconscious' : wanted
  const was = draft.story.fates[character]?.is ?? 'alive'
  if (is !== was) {
    // Asked while the victim still stands.
    const seen = witnesses ?? (is === 'dead' || is === 'unconscious' ? draft.host.witnesses(draft.world, character) : [])
    if (is === 'alive') delete draft.story.fates[character]
    else draft.story.fates[character] = { is, at: draft.host.clock(draft.world), by, cause }
    draft.log('fate', { character, is, was, by, cause, witnesses: seen })
    if (by !== null && (is === 'dead' || is === 'unconscious')) takeOffence(draft, character, by, seen)
  }
  // The host may have reported something else.
  draft.world = draft.host.setFate(draft.world, character, is)
}

export function setHostile<W>(draft: Draft<W>, character: string, now: boolean): boolean {
  const already = draft.story.hostile.includes(character)
  if (already !== now) {
    draft.story.hostile = now ? [...draft.story.hostile, character].sort() : draft.story.hostile.filter((c) => c !== character)
    draft.log('hostile', { character, now })
  }
  draft.world = draft.host.setHostile(draft.world, character, now)
  return already !== now
}

const canFight = <W>(draft: Draft<W>, character: string): boolean => (draft.story.fates[character]?.is ?? 'alive') === 'alive' && draft.host.here(draft.world).includes(character)

/** An attack by the party: the victim and everybody of their own who saw it turn hostile. */
export function takeOffence<W>(draft: Draft<W>, victim: string, by: string, witnesses: string[]): void {
  const { present, reserve } = draft.host.party(draft.world)
  const ours = [...present, ...reserve]
  if (!ours.includes(by) || ours.includes(victim) || kindOf(victim) !== 'character') return
  const groups = (draft.content.find('character', victim)?.groups ?? []).filter((g) => draft.content.aggro(g))
  const friends = witnesses.filter((w) => !ours.includes(w) && draft.content.find('character', w)?.groups.some((g) => groups.includes(g)))
  const turned = [victim, ...friends].filter((c) => setHostile(draft, c, true)).filter((c) => canFight(draft, c))
  const fighting = draft.story.running?.start === 'fight' || draft.story.staged.some((s) => s.start === 'fight')
  if (turned.length > 0 && !fighting) stage(draft, 'fight', { against: turned })
}

export function stage<W>(draft: Draft<W>, start: string, params: Record<string, Json>): number {
  const id = ++draft.story.counter
  draft.story.staged.push({ id, start, with: params })
  return id
}

/** Whom a deed would move right now, and by how much. */
export function mindersOf<W>(draft: Pick<Draft<W>, 'content' | 'host' | 'world' | 'story'>, deed: string, who: string, hears?: readonly string[]): { character: string; state: string; by: number }[] {
  const near = new Set([who, ...draft.host.party(draft.world).present, ...draft.host.witnesses(draft.world, who)])
  const named = hears && new Set(hears.flatMap((id) => draft.content.members(id)))
  return draft.content.all('character').filter((c) => near.has(c.id) && (!named || named.has(c.id)) && (draft.story.fates[c.id]?.is ?? 'alive') === 'alive')
    .flatMap((c) => Object.entries(c.minds).flatMap(([state, deeds]) => (deeds[deed] ? [{ character: c.id, state, by: deeds[deed] }] : [])))
}
export function doDeed<W>(draft: Draft<W>, deed: string, ctx: EffectContext): void {
  const { main } = draft.host.party(draft.world)
  const who = ctx.asker.speaker ?? main
  const moved = mindersOf(draft, deed, who, ctx.hears)
  draft.log('deed', { deed, who, heard: [...new Set(moved.map((m) => m.character))] })
  for (const { character, state, by } of moved) applyEffect(draft, mindEffect(draft.content, state, character, draft.content.settings.blame === 'doer' ? who : main, by), { ...ctx, deed })
}
export const mindEffect = (content: StoryContent, state: string, of: string, toward: string, by: number): Effect => ({ change: state, of, ...(content.find('state', state)?.owner === 'pair' ? { toward } : {}), by })

export function applyEffect<W>(draft: Draft<W>, e: Effect, ctx: EffectContext): void {
  if ('deed' in e) doDeed(draft, e.deed, ctx)
  else if ('set' in e) {
    write(draft, e.set, e, ctx, () => e.to)
    if (!draft.writes) return
    const key = `${e.set} ${ownersOf(draft.reader(ctx.asker), draft.content.get('state', e.set), e.of, e.toward).join()}`
    const before = draft.writes.get(key)
    const value = canonical(e.to)
    if (before && before.value !== value && before.source !== ctx.source) draft.problem('conflict', `${before.source} and ${ctx.source} set ${e.set} to different values at the same moment. The later one wins.`, ctx.source, 'warning')
    draft.writes.set(key, { value, source: ctx.source })
  } else if ('change' in e) write(draft, e.change, e, ctx, (now) => (typeof now === 'number' ? now + e.by : undefined))
  else if ('add' in e) write(draft, e.add, e, ctx, (now) => (Array.isArray(now) ? [...new Set([...(now as string[]), e.value])].sort() : [e.value]))
  else if ('remove' in e) write(draft, e.remove, e, ctx, (now) => (Array.isArray(now) ? now.filter((v) => v !== e.value) : undefined))
  else if ('give' in e) draft.world = draft.host.give(draft.world, e.give, e.count)
  else if ('take' in e) {
    let missing = e.count
    for (const item of draft.content.members(e.take)) {
      const count = Math.min(missing, totals(draft).get(item) ?? 0)
      if (count > 0) draft.world = draft.host.take(draft.world, item, count)
      missing -= count
    }
    if (missing > 0) draft.problem('too-little', `There should be ${e.count} × ${e.take} to take, but ${missing} are missing.`, ctx.source)
  } else if ('fate' in e) setFate(draft, e.fate, e.becomes, ctx.by ?? null, ctx.source)
  else if ('hostile' in e) for (const c of draft.content.members(e.hostile)) { if (kindOf(c) === 'character') setHostile(draft, c, true) }
  else if ('calm' in e) for (const c of draft.content.members(e.calm)) { if (kindOf(c) === 'character') setHostile(draft, c, false) }
  else if ('quest' in e) doQuest(draft, e, ctx)
  else if ('objective' in e) completeObjective(draft, e.objective)
  else if ('say' in e) sayBark(draft, e.say, ctx.asker)
  else if ('start' in e) stage(draft, e.start, resolved(draft, e.with, ctx))
  else {
    const params = resolved(draft, e.with, ctx)
    draft.world = draft.host.apply(draft.world, { do: e.do, with: params }, ctx.asker.speaker ?? null)
    const tells = draft.host.vocabulary.effects[e.do]?.tells
    if (tells !== undefined) draft.log(tells, params)
  }
}
/** Words such as "speaker" stand for somebody, in parameters too. */
const resolved = <W>(draft: Draft<W>, params: Record<string, Json>, ctx: EffectContext): Record<string, Json> =>
  Object.fromEntries(Object.entries(params).map(([k, v]) => [k, typeof v === 'string' && ['speaker', 'roller', 'main'].includes(v) ? (subjects(draft.reader(ctx.asker), v)[0] ?? v) : v]))
