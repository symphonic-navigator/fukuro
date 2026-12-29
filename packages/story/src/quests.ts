// Quests observe. They are judged against one picture of the world, and only then changed.
import { evaluate, fateOf, objectiveStatus, type Reader } from './conditions.ts'
import { pick } from './content.ts'
import type { Draft } from './draft.ts'
import { applyEffect, type EffectContext } from './effects.ts'
import { keyOf } from './names.ts'
import type { Effect, QuestDef, QuestStatus, StageDef } from './schema.ts'
import { newQuest, type QuestState } from './state.ts'

/** What becomes of a quest at a commit. */
export interface Verdict {
  quest: QuestDef
  start?: { stage: string }
  objectives: Record<string, 'done' | 'passed' | 'open'>
  stage?: string
  close?: Closing
  /** It has another name from now on. */
  name?: string
}
/** "effects" are those of a lock-out. An outcome has its own. */
interface Closing { status: QuestStatus; outcome: string | null; because: string | null; effects?: readonly Effect[] | undefined }
const FINAL: readonly QuestStatus[] = ['completed', 'failed', 'abandoned', 'missed']
export const isFinal = (status: QuestStatus): boolean => FINAL.includes(status)

/** Every way on from a stage, whatever the conditions say. */
export function waysOn(quest: QuestDef, stage: StageDef): { stage?: StageDef; outcome?: string }[] {
  if (stage.then) return stage.then.map((b) => (b.stage !== undefined ? { stage: pick(quest.stages, b.stage)! } : { outcome: b.outcome! })).filter((w) => w.stage !== undefined || w.outcome !== undefined)
  const next = quest.stages[quest.stages.indexOf(stage) + 1]
  return [next ? { stage: next } : { outcome: quest.outcomes.find((o) => o.status === 'completed')?.id ?? quest.outcomes[0]!.id }]
}

/** The first character the quest needs and no longer has. */
function gone<W>(r: Reader<W>, quest: QuestDef, stage: StageDef | null): { because: string; otherwise: string | undefined } | null {
  for (const need of quest.needs) {
    const fate = fateOf(r.story, need.character)
    const hostile = r.story.hostile.includes(need.character)
    const why = fate === 'dead' ? 'is dead' : fate === 'departed' ? 'is gone for good' : hostile && !need['even-if'].includes('hostile') ? 'is an enemy now' : null
    if (!why) continue
    const other = need.otherwise === undefined ? undefined : pick(quest.stages, need.otherwise)
    // Once the quest has gone the other way, it no longer needs them.
    if (other && stage && quest.stages.indexOf(stage) >= quest.stages.indexOf(other)) continue
    return { because: need.because ?? `${r.content.nameOf(need.character)} ${why}.`, otherwise: other?.id }
  }
  return null
}

/** What the player knows it as. */
export const questName = (story: { quests: Record<string, QuestState> }, quest: QuestDef): string => story.quests[quest.id]?.called.at(-1) ?? quest.name

export function judge<W>(r: Reader<W>, quest: QuestDef): Verdict | null {
  const verdict = course(r, quest)
  const now = r.story.quests[quest.id]
  if (quest.names.length === 0 || !now || now.status === 'unknown') return verdict
  const name = quest.names.find((it) => evaluate(it.when, r).met)?.name ?? quest.name
  return name === now.called.at(-1) ? verdict : { ...(verdict ?? { quest, objectives: {} }), name }
}
/** How it goes on. */
function course<W>(r: Reader<W>, quest: QuestDef): Verdict | null {
  const now: QuestState = r.story.quests[quest.id] ?? newQuest()
  const verdict: Verdict = { quest, objectives: {} }
  const lockOut = () => quest['lock-outs'].find((l) => evaluate(l.when, r).met)
  const main = quest['part-of'] === undefined ? undefined : r.content.find('quest', quest['part-of'])
  const above = main && (r.story.quests[main.id]?.status ?? 'unknown')
  const over = above !== undefined && isFinal(above) ? `“${questName(r.story, main!)}” is over.` : null
  if (now.status === 'unknown') {
    const missing = gone(r, quest, null)
    const locked = lockOut()
    if ((missing && missing.otherwise === undefined) || locked) return { ...verdict, close: { status: 'missed', outcome: null, because: locked?.because ?? missing!.because, effects: locked?.effects } }
    if (over !== null) return { ...verdict, close: { status: 'missed', outcome: null, because: over } }
    if (quest.start && (above === undefined || above === 'active') && evaluate(quest.start, r).met) return { ...verdict, start: { stage: missing?.otherwise ?? quest.stages[0]!.id } }
    return null
  }
  if (now.status !== 'active') return null

  const at = now.stage === null ? quest.stages[0]! : (pick(quest.stages, now.stage) ?? quest.stages[0]!)
  const missing = gone(r, quest, at)
  const status = new Map<string, 'open' | 'done' | 'passed'>()
  for (const { objectives } of quest.stages) for (const o of objectives) {
    const is = objectiveStatus(r, o.id)
    status.set(o.id, is)
    if (is !== (now.objectives[keyOf(o.id)] ?? 'open')) verdict.objectives[o.id] = is
  }
  const complete = (s: StageDef) => s.objectives.every((o) => o.optional || status.get(o.id) === 'done')
  let current = at
  let outcome: string | undefined
  const seen = new Set<StageDef>()
  while (outcome === undefined) {
    // The furthest stage that is done closes everything on the way to it.
    const from = new Map<StageDef, StageDef | null>([[current, null]])
    for (const stage of from.keys()) for (const way of waysOn(quest, stage)) if (way.stage && !from.has(way.stage)) from.set(way.stage, stage)
    const done = [...from.keys()].filter((s) => complete(s) && !seen.has(s)).sort((a, b) => quest.stages.indexOf(b) - quest.stages.indexOf(a))[0]
    if (!done) break
    seen.add(done)
    const branch = done.then ? done.then.find((b) => !b.when || evaluate(b.when, r).met) : null
    if (branch === undefined) break // done, but no way on fits yet
    for (let s: StageDef | null | undefined = done; s; s = from.get(s)) for (const o of s.objectives) {
      if (status.get(o.id) !== 'open') continue
      status.set(o.id, 'passed')
      verdict.objectives[o.id] = 'passed'
    }
    const way: { stage?: StageDef | undefined; outcome?: string | undefined } = branch === null ? waysOn(quest, done)[0]! : branch.stage !== undefined ? { stage: pick(quest.stages, branch.stage) } : { outcome: branch.outcome }
    if (way.stage) current = way.stage
    else outcome = way.outcome ?? quest.outcomes[0]!.id
  }
  if (outcome !== undefined) {
    const def = pick(quest.outcomes, outcome) ?? quest.outcomes[0]!
    return { ...verdict, close: { status: def.status, outcome: def.id, because: null } }
  }
  if (missing) {
    if (missing.otherwise === undefined) return { ...verdict, close: { status: 'failed', outcome: null, because: missing.because } }
    const target = pick(quest.stages, missing.otherwise)!
    if (quest.stages.indexOf(target) > quest.stages.indexOf(current)) {
      for (const s of quest.stages.slice(0, quest.stages.indexOf(target))) for (const o of s.objectives) if (status.get(o.id) === 'open') verdict.objectives[o.id] = 'passed'
      current = target
    }
  }
  const locked = lockOut()
  if (locked) return { ...verdict, close: { status: 'failed', outcome: null, because: locked.because, effects: locked.effects } }
  if (over !== null) return { ...verdict, close: { status: 'abandoned', outcome: null, because: over } }
  if (keyOf(current.id) !== keyOf(at.id) || now.stage === null) verdict.stage = current.id
  return verdict.stage !== undefined || Object.keys(verdict.objectives).length > 0 ? verdict : null
}

const stateOf = <W>(draft: Draft<W>, id: string): QuestState => (draft.story.quests[id] ??= newQuest())

export function applyVerdict<W>(draft: Draft<W>, v: Verdict): void {
  const quest = stateOf(draft, v.quest.id)
  if (v.name !== undefined) {
    const before = quest.called.at(-1)
    // Nobody has to know what a secret was called.
    quest.called = quest.known ? [...quest.called, v.name] : [v.name]
    if (before !== undefined && quest.known) draft.log('renamed', { quest: v.quest.id, name: v.name, before })
  }
  if (v.start) return begin(draft, v.quest, v.start.stage)
  for (const [id, is] of Object.entries(v.objectives)) {
    if (is === 'open') delete quest.objectives[keyOf(id)]
    else quest.objectives[keyOf(id)] = is
    draft.log('objective', { objective: id, quest: v.quest.id, is })
  }
  if (v.stage !== undefined) quest.stage = v.stage
  if (v.close) close(draft, v.quest, v.close)
}

function begin<W>(draft: Draft<W>, def: QuestDef, stage: string): void {
  const quest = stateOf(draft, def.id)
  Object.assign(quest, { status: 'active', known: quest.known || def.visibility === 'normal', stage, outcome: null, because: null })
  draft.log('quest', { quest: def.id, is: 'active', outcome: null })
}
let depth = 0
function close<W>(draft: Draft<W>, def: QuestDef, { effects: more = [], ...end }: Closing): void {
  const quest = stateOf(draft, def.id)
  Object.assign(quest, end)
  // A surprise reveals itself when it succeeds, at the latest.
  if (def.visibility === 'surprise' && end.status === 'completed') quest.known = true
  draft.log('quest', { quest: def.id, is: end.status, outcome: end.outcome })
  const effects = end.outcome === null ? more : (pick(def.outcomes, end.outcome)?.effects ?? [])
  if (depth > 20) return draft.problem('quest-loop', `The outcomes of quests around ${def.id} start each other without end.`, def.id)
  depth++
  try {
    for (const effect of effects) applyEffect(draft, effect, { source: def.id, asker: {} })
  } finally {
    depth--
  }
}

/** A quest that ends by an effect, or begins with one. What makes no sense is reported and changes nothing. */
export function doQuest<W>(draft: Draft<W>, e: Extract<Effect, { quest: string }>, ctx: EffectContext): void {
  const def = draft.content.get('quest', e.quest)
  const status = draft.story.quests[def.id]?.status ?? 'unknown'
  if (e.do === 'reveal') {
    stateOf(draft, def.id).known = true
    return
  }
  if (e.do === 'reopen') {
    if (!def.reopens) return draft.problem('stays-closed', `${def.id} cannot be opened again: it lacks "reopens: true".`, ctx.source)
    if (!isFinal(status)) return
    Object.assign(stateOf(draft, def.id), { objectives: {}, stage: null })
    return begin(draft, def, def.stages[0]!.id)
  }
  if (e.do === 'start') {
    // Taking up a quest twice, or one that is over, simply does nothing.
    if (status === 'unknown') begin(draft, def, gone(draft.reader(), def, null)?.otherwise ?? def.stages[0]!.id)
    return
  }
  if (isFinal(status)) return
  if (e.do === 'complete') {
    const outcome = e.outcome === undefined ? def.outcomes.find((o) => o.status === 'completed') : pick(def.outcomes, e.outcome)
    if (!outcome) return draft.problem('no-such-outcome', `${def.id} has no outcome "${e.outcome}".`, ctx.source)
    return close(draft, def, { status: outcome.status, outcome: outcome.id, because: e.because ?? null })
  }
  const outcome = e.outcome === undefined ? undefined : pick(def.outcomes, e.outcome)
  close(draft, def, { status: status === 'unknown' ? 'missed' : e.do === 'fail' ? 'failed' : 'abandoned', outcome: outcome?.id ?? null, because: e.because ?? null })
}
export function completeObjective<W>(draft: Draft<W>, id: string): void {
  const home = draft.content.objective(id)
  if (!home) return draft.problem('unknown-objective', `There is no objective ${id}.`)
  const quest = stateOf(draft, home.quest.id)
  if (isFinal(quest.status) || quest.objectives[keyOf(id)] === 'done') return
  quest.objectives[keyOf(id)] = 'done'
  draft.log('objective', { objective: home.objective.id, quest: home.quest.id, is: 'done' })
}
