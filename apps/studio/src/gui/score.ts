// The score, ready to be shown: names, percent and ropes instead of commands. The page is parts/score.tsx, what it stands for is game/score.ts.
import type { Pages, ScoreNote, ScoreOffer, ScoreRope } from '@fukuro/game'
import { ON_BREAK, Score, type Written } from '../game/score.ts'
import { symbolOf } from '../game/symbols.ts'
import type { Studio } from '../studio.ts'

const signed = (n: number, more = '') => `${n < 0 ? '−' : '+'}${Math.abs(n)}${more}`
/** A side of the die is five percent. */
const SIDE = 5
const worthOf = (it: { sides: number; harm: number; opens: boolean; helps?: boolean }): string =>
  (it.opens && it.helps !== false ? 'possible' : it.sides ? signed(it.sides * SIDE, '%') : it.harm ? signed(it.harm) : 'in the way')

export function scoreOf(studio: Studio): Pages['score'] {
  const session = studio.session!
  const { score, content } = session
  const { state } = session.real
  const nameOf = (id: string): string => state.creatures[id]?.name ?? 'Somebody'
  const written = score.notes
  const signOf = ({ ability, note: { command } }: Pick<Written, 'ability' | 'note'>) => {
    if (!ability) return { glyph: command.type === 'move' ? 'step' : 'rise', color: '#f0c35a' }
    const { glyph, color } = symbolOf(ability, state, content)
    return { glyph, color }
  }
  const noteOf = (n: Written): ScoreNote => {
    const { actor } = n.note.command
    return {
      id: n.note.id, who: actor, title: n.title, ...signOf(n), target: n.target === null || n.target === actor ? null : nameOf(n.target), beat: n.beat,
      die: n.die === null ? null : n.die.who === actor ? 'own' : 'theirs', sure: n.sure && n.ability !== null && n.target !== null, good: n.good, harm: n.harm, heal: n.heal, problem: n.problem, wins: n.wins, fate: n.fate,
    }
  }
  const ropes = written.flatMap((to) => Score.between(written, to).filter(({ note }) => note.fate !== 'spared' && to.fate !== 'spared').map(({ note, sides, harm, helps, opens }): ScoreRope => {
    // Whoever has failed gives nothing, whatever was hoped for.
    const broken = note.fate === 'badly'
    return { from: note.note.id, to: to.note.id, sides: broken ? 0 : sides, harm: broken ? 0 : harm, helps: helps && !broken, worth: broken ? 'broken' : worthOf({ sides, harm, helps, opens }), state: broken ? 'broken' : note.fate === 'well' ? 'holds' : 'open' }
  }))
  const offers = score.offers?.map((it): ScoreOffer => ({
    who: it.command.actor, name: nameOf(it.command.actor), title: it.title, ...signOf({ ability: it.ability, note: { id: 0, command: it.command } }),
    works: it.die ? `works ${it.good * SIDE}% of the time` : it.sure ? 'always works' : 'works if it gets through', worth: worthOf(it), more: it.sides > 0 && it.harm > 0 ? `${signed(it.harm)} damage` : null,
  })) ?? null
  const { writer, lines, later, broken, gathering: plan } = score
  const chance = score.chance
  const past = lines.filter((l) => l.turns && l.round <= state.encounter!.round).length
  const round = state.encounter?.round ?? 1
  const tell = (n: Written) => `${nameOf(n.note.command.actor)}: ${n.title}`
  return {
    data: {
      voices: score.voices.map((id) => ({ id, name: nameOf(id), writes: !score.playing && writer?.who === id })),
      notes: written.map(noteOf), ropes, lines: lines.map((l) => ({ beat: l.beat, round: l.turns ? l.round : null, idle: l.idle.map(nameOf) })), round: round - past,
      later: (writer?.bar ?? 0) > 0,
      next: later && { who: later.who, name: nameOf(later.who), round: score.roundAt(later.bar) },
      beats: score.beats, chance: chance === null ? null : Math.round(chance * 100), playing: score.playing, trying: score.trying,
      picked: score.looking ? score.selected : null, fresh: score.looking ? null : score.selected, message: score.message, offers,
      broken: broken && `${broken.by ? `${tell(broken.by)} failed. ` : ''}${tell(broken.who)} ${broken.now.problem !== null ? `is not possible any more: ${broken.now.problem}.` : broken.now.die && broken.now.good !== broken.who.good ? `now works ${broken.now.good * SIDE}% of the time instead of ${broken.who.good * SIDE}%.` : 'is worth less now.'}`,
      onBreak: score.onBreak, endTurns: score.endTurns, apart: score.apart,
      gather: plan && { at: nameOf(plan.at), waits: plan.waits.map(nameOf), first: plan.first.map(nameOf), late: plan.late.map(nameOf) }, meeting: score.meeting && plan !== null,
    },
    orders: {
      pick: (id) => { if (!score.playing) score.select(id) },
      move: (id, beat) => score.move(id, beat),
      remove: (id) => score.remove(id),
      ask: (id) => score.ask(id),
      accept: (at) => score.accept(at),
      forget: () => void score.forget(),
      turnTo(who) {
        const all = score.seats.filter((s) => s.who === who)
        const now = all.findIndex((s) => s.who === writer?.who && s.bar === writer.bar)
        const to = now < 0 ? null : all[(now + 1) % all.length]!
        if (to ? score.turnTo(who, to.bar) : score.turnTo(who)) studio.desk?.select(who)
      },
      goOn() { if (later && score.turnTo(later.who, later.bar)) studio.desk?.select(later.who) },
      play: () => void score.play(),
      change: () => score.change(),
      setOnBreak(to) { if (ON_BREAK.includes(to)) studio.set({ onBreak: to }) },
      setEndTurns: (to) => studio.set({ endTurns: to }),
      close: () => void score.close(),
      meet: (asks) => score.meet(asks),
      gather: () => score.gather(),
    },
  }
}
