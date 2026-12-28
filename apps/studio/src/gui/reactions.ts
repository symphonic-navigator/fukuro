// What the page of reactions shows and does. The words for costs and modes are those of the window in the fight.
import type { Pages, ReactionRow } from '@fukuro/game'
import { look, reactionSetting, reactionsOf, type Reaction } from '@fukuro/rules'
import { costOfReaction, nameOfMode, nextMode } from '../game/reacting.ts'
import type { Studio } from '../studio.ts'

export function reactionsSheet({ desk: open, session: playing }: Studio): Pages['reactions'] {
  const desk = open!
  const session = playing!
  const { content } = session
  const { state, shown } = session.snapshot
  const { party } = desk
  const who = desk.everybody ? null : desk.selected
  const has = new Map(party.map((id) => [id, look(shown, content, (w) => reactionsOf(w, id))]))
  const some = new Set([...has.values()].flat().map((it) => it.id))
  const list = who === null ? content.ofKind('reaction').filter((it) => some.has(it.id)) : (has.get(who) ?? [])
  const valueOf = ({ limit }: Reaction, from: number | null) => limit?.steps.find((it) => it.from === from)?.name ?? limit?.steps[0]?.name ?? ''
  const wordsOf = (reaction: Reaction, id: string | null): string => {
    const { mode, from } = reactionSetting(state, content, id, reaction.id)
    return reaction.limit && mode !== 'never' ? `${nameOfMode(mode)}, ${reaction.limit.name.toLowerCase()} ${valueOf(reaction, from)}` : nameOfMode(mode)
  }
  const rowOf = (reaction: Reaction): ReactionRow => {
    const { id, name, text = '', glyph = 'guard', cue, limit } = reaction
    const { mode, from, own } = reactionSetting(state, content, who, id)
    return {
      id, name, text, glyph, when: cue, costs: costOfReaction(reaction, content), mode, limit: limit ? { name: limit.name, value: valueOf(reaction, from) } : null, own, usual: wordsOf(reaction, null),
      apart: who === null ? party.filter((it) => has.get(it)!.some((r) => r.id === id) && reactionSetting(state, content, it, id).own).map((it) => ({ id: it, name: shown.creatures[it]!.name, words: wordsOf(reaction, it) })) : [],
    }
  }
  const reactions = list.map(rowOf)
  const about = (to: string | null) => {
    const { chosen } = desk
    if (to !== null) desk.select(to)
    desk.everybody = to === null
    desk.choose(null)
    desk.choose(chosen ?? reactions[0]?.id ?? null)
  }
  const modeOf = (id: string) => reactionSetting(state, content, who, id)
  return {
    data: { who, name: who === null ? 'Everybody' : shown.creatures[who]!.name, reactions, now: reactions.find((it) => it.id === desk.chosen?.replace(/ limit$/, '')) ?? reactions[0] ?? null },
    orders: {
      about,
      turnWho: (by) => { const all = [null, ...party]; about(all[(all.indexOf(who) + by + all.length) % all.length] ?? null) },
      set: (id, mode) => session.setReaction(who, id, { mode }),
      turnMode: (id, by) => session.setReaction(who, id, { mode: nextMode(modeOf(id).mode, by) }),
      turnLimit: (id, by) => {
        const steps = content.reaction(id).limit?.steps ?? []
        const to = steps[Math.max(0, Math.min(steps.length - 1, steps.findIndex((it) => it.from === modeOf(id).from) + by))]
        if (to) session.setReaction(who, id, { from: to.from })
      },
      reset: (id) => { if (who !== null) session.setReaction(who, id, null) },
    },
  }
}
