// A conversation, ready to be shown: who speaks, what was said, what one can answer, and how good the chances are.
import type { Answer, Odds, Pages, RollAhead } from '@fukuro/game'
import { signed } from '@fukuro/ui'
import type { OptionView } from '@fukuro/story'
import type { Studio } from '../studio.ts'
import { turnsOf, type Tale } from '../story/tale.ts'
import { reactionsOf, regardsAt } from './regards.ts'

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

const rollersOf = (tale: Tale, option: OptionView, hand: string | null): Answer['rollers'] => {
  const rollers = option.check ? tale.rollers(option.check) : []
  return rollers.length < 2 ? [] : rollers.flatMap((r) => { const who = tale.creatureOf(r.roller); return who ? [{ id: r.roller, who, name: nameOf(tale, r.roller), chance: percent(r.chance), because: r.because ?? null, chosen: r.roller === hand }] : [] })
}
/** The roll the player is deciding about. */
export function rollOf(tale: Tale): RollAhead | null {
  const { trial, rolling } = tale
  if (!trial || !rolling) return null
  const { option, view } = rolling
  const { failed, kept } = trial
  const by = (who: string | null) => (who === null ? 'From the bag' : nameOf(tale, who))
  const told = view.chance !== undefined && view.dc !== undefined
  const names = view.given.map((it) => it.name)
  const speaker = speakerOf(tale)
  return {
    answer: option.id, text: option.text, skill: tale.skillName(view.skill), goal: view.dc ?? null,
    failed: failed && { word: failed.critical ? 'Critical failure' : 'Failure', sum: `${failed.natural} ${failed.bonus < 0 ? '−' : '+'} ${Math.abs(failed.bonus)} = ${failed.total}${view.dc === undefined ? '' : ` against ${view.dc}`}` },
    roller: { id: view.roller, who: tale.creatureOf(view.roller), name: nameOf(tale, view.roller) }, rollers: failed ? [] : rollersOf(tale, option, view.roller),
    bonus: view.bonus === undefined ? null : signed(view.bonus), chance: percent(view.chance), faces: told ? tale.coatsOf(option, view.roller)?.at(-1)?.faces ?? null : null,
    minds: view.notices.length > 0 ? speaker?.name ?? 'Somebody' : null, because: view.because ?? null,
    helps: view.offers.map((it) => {
      const others = (which: (gain: number) => boolean) => it.others.filter((o) => which(o.gain))
      return {
        id: it.id, name: it.name, text: it.text, who: it.by === null ? null : tale.creatureOf(it.by), by: by(it.by), gain: signed(it.gain), lasts: it.lasts, price: it.price, cost: it.cost, left: it.left, on: it.on, spent: kept.includes(it.id),
        worth: it.more === undefined ? null : `+${percent(it.more)}`, idle: it.more !== undefined && Math.round(it.more * 100) <= 0, noticed: it.noticed, drawback: it.drawback,
        same: others((gain) => gain >= it.gain).map((o) => (o.name === it.name ? by(o.by) : `${o.name} (${by(o.by)})`)), weaker: others((gain) => gain < it.gain).map((o) => `${o.name}${o.by === null ? '' : ` (${by(o.by)})`}`),
      }
    }),
    parts: view.bonus === undefined ? [] : tale.partsAhead.filter((p) => p.value !== 0).map((p) => ({ name: p.label, value: signed(p.value), counts: p.counts, free: p.counts && names.includes(p.label) })),
    points: view.again, quick: view.with.length > kept.length ? 'none' : view.choice.some((it) => !kept.includes(it)) ? 'best' : null, refused: trial.refused,
  }
}
export function talkOf({ tale: open }: Studio): Pages['talk'] {
  const tale = open!
  const { talk, asking, busy } = tale
  const options = talk?.view.options ?? []
  const minded = talk && !busy ? tale.foreseen(talk) : {}
  const speaker = speakerOf(tale)
  const find = (id: string) => options.find((o) => o.id === id)
  const answerOf = (option: OptionView): Answer => {
    const { check } = option
    const locked = option.state === 'locked'
    const hand = handOf(tale, option)
    const rollers = check && !locked ? tale.rollers(check) : []
    const chosen = rollers.find((r) => r.roller === hand) ?? rollers[0]
    const view = check && !locked && !busy ? tale.helpFor(option, tale.rollerOf(option)) : null
    const best = view?.best !== undefined && Math.round(view.best * 100) > Math.round((view.chance ?? 0) * 100) ? percent(view.best) : null
    const odds: Odds | null = check && !locked && hand !== null && check.bonus !== undefined ? { goal: check.dc ?? null, roller: nameOf(tale, hand), twenty: Boolean(check.twenty), one: Boolean(check.one) } : null
    return {
      id: option.id, text: option.text, skill: check ? tale.skillName(check.skill) : null, label: option.label ?? null, locked, because: locked ? option.because : null, plain: option.id === 'continue' || option.id === 'leave', deed: option.deed ?? false, chance: percent(chosen?.chance), best, odds, by: hand !== null && !locked ? { name: nameOf(tale, hand), bonus: chosen?.bonus === undefined ? null : signed(chosen.bonus) } : null,
      rollers: locked ? [] : rollersOf(tale, option, hand),
      minded: (minded[option.id] ?? []).flatMap(({ who, state, good }) => { const id = tale.creatureOf(who); return id ? [{ id, name: nameOf(tale, who), what: tale.story.content.find('state', state)?.name ?? '', good }] : [] }),
    }
  }
  return {
    data: {
      moment: momentOf(tale), speaker: speaker && { ...speaker, regards: regardsAt(tale, 'talk', speaker.id) }, reactions: reactionsOf(tale), busy, count: tale.lines.length,
      turns: turnsOf(tale.lines).map((lines) => ({ id: lines[0].id, name: lines[0].kind === 'aside' ? null : lines[0].name, kind: lines[0].kind, good: lines[0].good ?? null, lines: lines.map(({ id, text, deed }) => ({ id, text, ...(deed ? { deed } : {}) })) })),
      question: asking && { text: asking.question.text, options: asking.question.options.map(({ id, text }) => ({ id, text })) },
      answers: asking ? [] : options.map(answerOf), roll: busy ? null : rollOf(tale),
    },
    orders: {
      say: (id) => { const option = find(id); if (option) void tale.choose(option) }, answer: (id) => void tale.answer(id), hand: (id, roller) => { const option = find(id); if (option) tale.setRoller(option, roller) },
      help: (id) => tale.toggleHelp(id), helpBest: () => tale.bestHelp(), throw: () => void tale.throwDie(), back: () => void tale.holdDie(),
      unread: () => tale.firstUnread()?.id ?? null, readOn: (run) => { tale.readOn = run },
    },
  }
}
