// A conversation, ready to be shown: who speaks, what was said, what one can answer, and how good the chances are.
import type { Answer, Odds, Pages } from '@fukuro/game'
import type { OptionView } from '@fukuro/story'
import type { Studio } from '../studio.ts'
import { turnsOf, type Tale } from '../story/tale.ts'

const percent = (chance: number | undefined) => (chance === undefined ? null : `${Math.round(chance * 100)}%`)
const nameOf = (tale: Tale, character: string) => { const id = tale.creatureOf(character); return id ? tale.nameOf(id) : character }
/** Changes as soon as something else can be answered. */
export const momentOf = ({ talk, lines }: Tale): string => (talk ? `${talk.view.dialogue} ${talk.view.node} ${lines.length}` : 'question')
/** Who is in the picture, and whether it is their turn: the others step back a little. */
export function speakerOf(tale: Tale): { id: string; name: string; speaks: boolean } | null {
  const { talk, now: { world: { game: { creatures } } } } = tale
  const mine = talk ? tale.creatureOf(talk.speaker) : null
  const shown = (talk?.view.voice ? tale.creatureOf(talk.view.voice) : null) ?? mine
  if (!shown || !creatures[shown]) return null
  const last = tale.lines.findLast((l) => l.kind === 'mine' || l.kind === 'said')
  return { id: shown, name: tale.nameOf(shown), speaks: !mine || mine === shown || !creatures[mine] || last?.kind !== 'mine' }
}
/** Whoever would roll now. */
export const handOf = (tale: Tale, option: OptionView) => tale.rollerOf(option) ?? option.check?.roller ?? null

export function talkOf({ tale: open }: Studio): Pages['talk'] {
  const tale = open!
  const { talk, asking, busy } = tale
  const options = talk?.view.options ?? []
  const find = (id: string) => options.find((o) => o.id === id)
  const answerOf = (option: OptionView): Answer => {
    const { check } = option
    const locked = option.state === 'locked'
    const hand = handOf(tale, option)
    const rollers = check && !locked ? tale.rollers(check) : []
    const chosen = rollers.find((r) => r.roller === hand) ?? rollers[0]
    const odds: Odds | null = check && !locked && hand !== null && check.bonus !== undefined ? { goal: check.dc ?? null, roller: nameOf(tale, hand), twenty: Boolean(check.twenty), one: Boolean(check.one) } : null
    return {
      id: option.id, text: option.text, skill: check ? tale.skillName(check.skill) : null, label: option.label ?? null, locked, because: locked ? option.because : null, plain: option.id === 'continue' || option.id === 'leave', chance: percent(chosen?.chance), odds,
      rollers: rollers.length < 2 ? [] : rollers.flatMap((r) => { const who = tale.creatureOf(r.roller); return who ? [{ id: r.roller, who, name: nameOf(tale, r.roller), chance: percent(r.chance), because: r.because ?? null, chosen: r.roller === hand }] : [] }),
    }
  }
  return {
    data: {
      moment: momentOf(tale), speaker: speakerOf(tale), busy, count: tale.lines.length,
      turns: turnsOf(tale.lines).map((lines) => ({ id: lines[0].id, name: lines[0].kind === 'aside' ? null : lines[0].name, kind: lines[0].kind, good: lines[0].good ?? null, lines: lines.map(({ id, text }) => ({ id, text })) })),
      question: asking && { text: asking.question.text, options: asking.question.options.map(({ id, text }) => ({ id, text })) },
      answers: asking ? [] : options.map(answerOf),
    },
    orders: {
      say: (id) => { const option = find(id); if (option) void tale.choose(option) }, answer: (id) => void tale.answer(id), hand: (id, roller) => { const option = find(id); if (option) tale.setRoller(option, roller) },
      unread: () => tale.firstUnread()?.id ?? null, readOn: (run) => { tale.readOn = run },
    },
  }
}
