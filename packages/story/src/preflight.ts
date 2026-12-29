// Before anything happens between the party and the world: may it? Asking changes nothing.
import { evaluate, fateOf, refusal, type Explanation } from './conditions.ts'
import { filler } from './fill.ts'
import type { Draft } from './draft.ts'
import { kindOf } from './names.ts'
import { runHook } from './run-hook.ts'
import type { HookReader, VerdictInput } from './hooks.ts'
import { AskSchema, type Ask } from './schema.ts'

export interface Interaction {
  /** talk, open, pick-up, use, trade, enter, or a kind the game adds. */
  on: string
  with: string
  /** Where it leads, such as another scene. Rules may name it with "with", too. */
  to?: string
  /** The character of the player who does it. Without it, the main character. */
  by?: string
  player?: string
}
export type Verdict =
  | { verdict: 'allow'; by?: string }
  | { verdict: 'forbid'; reason: Explanation; because: string; by?: string }
  | { verdict: 'redirect'; dialogue: string; by: string }
  /** Only for what the host lists under "asks". */
  | { verdict: 'ask'; ask: Ask; by: string }

export const INTERACTIONS = ['talk', 'open', 'pick-up', 'use', 'trade', 'enter'] as const
const forbid = (code: string, because: string, by?: string): Verdict => ({ verdict: 'forbid', reason: refusal(code, because, by === undefined ? {} : { by }), because, ...(by === undefined ? {} : { by }) })

export function decide<W>(draft: Draft<W>, it: Interaction): Verdict {
  const { content, host, story, world } = draft
  const speaker = it.by ?? host.party(world).main
  const reader = draft.reader({ speaker, player: it.player ?? null })
  const other = kindOf(it.with) === 'dialogue' ? (content.find('dialogue', it.with)?.voice ?? null) : kindOf(it.with) === 'merchant' ? (content.find('merchant', it.with)?.character ?? null) : it.with
  const refused: { code: string; because: string }[] = []
  if ((it.on === 'talk' || it.on === 'trade') && other !== null && kindOf(other) === 'character') {
    const name = content.nameOf(other)
    const fate = fateOf(story, other)
    if (fate !== 'alive') refused.push({ code: fate, because: fate === 'departed' ? `${name} is gone.` : `${name} is ${fate}.` })
    else if (!host.here(world).includes(other)) refused.push({ code: 'away', because: `${name} is not here.` })
    if (story.hostile.includes(other)) refused.push({ code: 'hostile', because: `${name} is hostile.` })
  }
  const about = new Set([it.with, ...(it.to === undefined ? [] : [it.to]), ...(other === null ? [] : [other, ...(content.find('character', other)?.groups ?? [])]), ...(content.find('item', it.with)?.groups ?? [])])
  for (const c of content.ranked().reverse()) {
    const rule = c.preflight
    if (!rule || rule.on !== it.on || (rule.with !== undefined && !about.has(rule.with))) continue
    // Where the engine refuses, only a rule made for exactly that may speak.
    if (!refused.every((r) => (rule['even-if'] as string[]).includes(r.code))) continue
    if (c.when && !evaluate(c.when, reader).met) continue
    let answer: VerdictInput = rule.allow ? { allow: true } : rule.forbid !== undefined ? { forbid: rule.forbid } : rule.redirect !== undefined ? { redirect: rule.redirect } : rule.ask ? { ask: rule.ask } : null
    if (rule.hook) answer = runHook(draft, rule.hook, 'preflight', reader, (hook, base: HookReader<any>) => (hook.at === 'preflight' ? hook.run({ ...base, on: it.on, with: it.with, to: it.to ?? null }) : null))
    if (!answer) continue
    if ('allow' in answer) return { verdict: 'allow', by: c.id }
    if ('forbid' in answer) return forbid('forbidden', filler(host, content, world, speaker)(answer.forbid), c.id)
    if ('ask' in answer) {
      if (!host.vocabulary.asks?.includes(it.on)) { draft.problem('cannot-ask', `${c.id} asks before "${it.on}", which cannot wait for an answer.`, c.id); continue }
      const fill = filler(host, content, world, speaker)
      const { text, yes, no } = AskSchema.parse(answer.ask)
      return { verdict: 'ask', ask: { text: fill(text), yes: fill(yes), no: fill(no) }, by: c.id }
    }
    if (content.has(answer.redirect)) return { verdict: 'redirect', dialogue: answer.redirect, by: c.id }
    draft.problem('unknown-dialogue', `${c.id} redirects to ${answer.redirect}, which does not exist.`, c.id)
  }
  return refused[0] ? forbid(refused[0].code, refused[0].because) : { verdict: 'allow' }
}
