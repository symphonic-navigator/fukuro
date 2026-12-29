// The end of a transaction: the working copy becomes the game, and everything that follows from it happens.
import { evaluate, eventsLike, totals } from './conditions.ts'
import type { Draft } from './draft.ts'
import { applyEffect, setFate } from './effects.ts'
import type { Deed } from './host.ts'
import { sameId } from './names.ts'
import { mayWrite, runHook } from './run-hook.ts'
import type { Problem } from './problems.ts'
import { applyVerdict, judge } from './quests.ts'
import { EffectSchema, secondsOf, type Effect, type HookUse, type ReactionDef } from './schema.ts'
import { queriesOf } from './slice.ts'
import type { Game, StoryEvent } from './state.ts'
import { callsOf } from './wanting.ts'

/** "problems" are faults of the content that the engine survived. Players need not see them. */
export interface Commit<W> { game: Game<W>; events: StoryEvent[]; problems: Problem[] }

/** "quiet" catches up after an update of the content: reactions take note without firing, nothing new is staged. */
export function commit<W>(draft: Draft<W>, quiet = false): Commit<W> {
  const { content, story } = draft
  let had = totals({ host: draft.host, world: draft.base.world })
  const count = () => {
    const now = totals(draft)
    for (const item of [...new Set([...had.keys(), ...now.keys()])].sort()) {
      const [before, have] = [had.get(item) ?? 0, now.get(item) ?? 0]
      if (have !== before) draft.log(have > before ? 'gained' : 'lost', { item, count: Math.abs(have - before), have })
    }
    had = now
  }
  const until = secondsOf(content.settings['unconscious-for'])
  for (const [character, fate] of Object.entries(story.fates)) {
    if (fate.is === 'unconscious' && draft.host.clock(draft.world) >= fate.at + until) setFate(draft, character, 'alive', null, 'woke up')
  }
  count()

  const staged = story.staged.length
  const last = draft.base.story.log.length
  const held = new Set(story.held)
  const fired = new Set<string>()
  const looping = new Set<string>()
  for (let round = 0; ; round++) {
    // Everybody looks at the same picture first.
    const reader = draft.reader()
    const verdicts = content.all('quest').flatMap((quest) => judge(reader, quest) ?? [])
    const calls = callsOf(reader)
    const due: ReactionDef[] = []
    for (const reaction of content.all('reaction')) {
      const met = evaluate(reaction.when, reader).met
      if (reaction.again) {
        if (met && !quiet && !fired.has(reaction.id) && queriesOf(reaction.when).some((q) => (eventsLike(reader, q).at(-1)?.n ?? 0) > last)) due.push(reaction)
        continue
      }
      const before = held.has(reaction.id)
      if (met) held.add(reaction.id)
      else held.delete(reaction.id)
      if (!met || before || quiet) continue
      if (reaction.once && reader.index.ofType('reacted').some((e) => e['reaction'] === reaction.id)) continue
      if (fired.has(reaction.id)) looping.add(reaction.id)
      else due.push(reaction)
    }
    if (verdicts.length === 0 && due.length === 0 && calls.length === 0) break
    if (round >= 200) {
      draft.problem('endless', 'This commit does not come to an end. Quests open each other again and again.')
      break
    }
    draft.writes = new Map()
    for (const verdict of verdicts) applyVerdict(draft, verdict)
    for (const { type, ...about } of calls) draft.log(type, about)
    for (const reaction of due) {
      fired.add(reaction.id)
      draft.log('reacted', { reaction: reaction.id })
      for (const effect of reaction.effects) applyEffect(draft, effect, { source: reaction.id, asker: {} })
      for (const use of reaction.hooks) runReaction(draft, reaction, use)
    }
  }
  draft.writes = null
  count()
  for (const id of looping) draft.problem('reaction-loop', `${id} became true a second time in the same commit. It was not fired again.`, id)
  if (quiet) story.staged.length = Math.min(story.staged.length, staged)
  story.held = [...held].sort()
  if (!quiet && draft.host.follow) for (const deed of deedsOf(draft)) draft.world = draft.host.follow(draft.world, deed)
  return { game: draft.finish(), events: draft.events, problems: draft.problems }
}

/** Code has its say. If it goes wrong, nothing of it happens. */
function runReaction<W>(draft: Draft<W>, reaction: ReactionDef, use: HookUse): void {
  const reader = draft.reader({ speaker: draft.by ?? draft.host.party(draft.world).main })
  const event = queriesOf(reaction.when).flatMap((q) => eventsLike(reader, q).at(-1) ?? []).sort((a, b) => b.n - a.n)[0] ?? null
  const effects = runHook(draft, use, 'reaction', reader, (hook, base) => {
    const wanted: Effect[] = []
    if (hook.at === 'reaction') hook.run({ ...base, reaction: reaction.id, event, effect: (effect) => void wanted.push(EffectSchema.parse(effect)) })
    mayWrite(draft.content, hook, wanted)
    return wanted
  })
  for (const effect of effects ?? []) applyEffect(draft, effect, { source: use.hook, asker: {} })
}

function deedsOf<W>({ content, events }: Draft<W>): Deed[] {
  return events.flatMap((e): Deed[] => {
    if (e.type === 'check' && e['success'] === true) {
      const id = String(e['check'])
      return [{ what: 'check', id, outcome: null, worth: content.option(id)?.option.check?.worth ?? 1 }]
    }
    if (e.type !== 'quest' || e['is'] !== 'completed') return []
    const [id, outcome] = [String(e['quest']), String(e['outcome'])]
    return [{ what: 'quest', id, outcome, worth: content.get('quest', id).outcomes.find((o) => sameId(o.id, outcome))?.worth ?? 1 }]
  })
}
