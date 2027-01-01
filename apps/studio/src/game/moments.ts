// Which deeds of a fight are worth seeing again. Plain data in, plain data out.
import type { GameEvent } from '@fukuro/rules'
import type { Fight } from './reel.ts'

export interface Moment {
  /** Which deed of the fight it is. */
  beat: number
  /** How much it is worth seeing. 0: nothing has happened in it that counts. */
  weight: number
  title: string
  sub: string
  round: number
  who: string | null
  /** Whom it has hit. Null: nobody else. */
  whom: string | null
  /** A critical hit, or the end of a boss. */
  great: boolean
}
/** How many at most, however long the fight was. */
export const MOST = 4
type Of<T extends GameEvent['type']> = Extract<GameEvent, { type: T }>
const only = <T extends GameEvent['type']>(events: readonly GameEvent[], type: T): Of<T>[] => events.filter((e): e is Of<T> => e.type === type)
const lands = (e: Of<'attack'>): boolean => e.outcome === 'hit' || e.outcome === 'critical'

export function momentsOf(fight: Fight): Moment[] {
  const { beats, names, bosses } = fight
  const known = (id: string) => names[id] !== undefined
  const name = (id: string) => names[id] ?? 'Somebody'
  const ours = (id: string) => fight.party.includes(id)
  const hurts = (events: readonly GameEvent[]) => only(events, 'damage').filter((e) => e.amount > 0)
  const falls = (events: readonly GameEvent[]) => [...new Set([...only(events, 'dropped'), ...only(events, 'died')].map((e) => e.who))]
  // What somebody has taken by the end says how much one blow was worth.
  const taken: Record<string, number> = {}
  for (const beat of beats) for (const d of hurts(beat.events)) taken[d.target] = (taken[d.target] ?? 0) + d.amount
  // A scratch is no great moment, even if it is all that somebody has got.
  const hardest = Math.max(1, ...beats.flatMap((b) => hurts(b.events).map((d) => d.amount)))
  const first = beats.findIndex((b) => hurts(b.events).some((d) => !ours(d.target)))
  const last = beats.findLastIndex((b) => falls(b.events).some((id) => !ours(id)))
  return beats.flatMap((beat, index): Moment[] => {
    const [hits, fell] = [hurts(beat.events), falls(beat.events)]
    if (hits.length === 0 && fell.length === 0) return []
    const blows = only(beat.events, 'attack').filter(lands)
    const critical = blows.find((b) => b.outcome === 'critical') ?? null
    const opening = blows.find((b) => b.opportunity) ?? null
    const harder = hits.toSorted((a, b) => b.amount - a.amount)
    // A great blow belongs to whoever has struck it, whoever had the turn.
    const who = critical?.attacker ?? (beat.who !== null && hits.some((d) => d.source === beat.who && d.target !== beat.who) ? beat.who : opening?.attacker ?? harder.find((d) => known(d.source))?.source ?? beat.who)
    const struck = harder.find((d) => d.source === who && d.target !== who)
    const whom = critical?.target ?? fell.find((id) => id !== who && hits.some((d) => d.source === who && d.target === id)) ?? struck?.target ?? null
    const boss = fell.find((id) => bosses.has(id))
    const foes = fell.filter((id) => !ours(id))
    const charge = beat.events.some((e) => e.type === 'moved' && e.kind === 'charge' && e.who === who)
    const weight = hits.reduce((sum, d) => sum + (4 * d.amount) / Math.max(taken[d.target]!, hardest), 0) + (critical ? 6 : 0) + (boss ? 10 : 4 * foes.length) + 8 * fell.filter(ours).length
      + (opening ? 3 : 0) + (charge ? 2 : 0) + (index === first ? 4 : 0) + (index === last ? 5 : 0)
    const felled = fell.find((id) => id === whom)
    const title = who === null || !known(who) ? (fell.length > 0 ? `${name(fell[0]!)} goes down` : `${name(harder[0]!.target)} is hurt`)
      : boss && boss === whom ? `${name(who)} brings down ${name(boss)}`
        : whom === null ? (fell.includes(who) ? `${name(who)} goes down` : `${name(harder[0]?.target ?? who)} is hurt`)
          : index === last && ours(who) && felled ? `${name(who)} ends it`
            : critical ? `${name(who)}: critical hit`
              : index === first && ours(who) ? `${name(who)} strikes first`
                : opening?.attacker === who && beat.who !== who ? `${name(who)} takes the opening`
                  : felled ? `${name(who)} fells ${name(felled)}`
                    : charge ? `${name(who)} charges at ${name(whom)}` : `${name(who)} hits ${name(whom)}`
    const done = (whom === null ? hits : hits.filter((d) => d.target === whom)).reduce((sum, d) => sum + d.amount, 0)
    const sub = done === 0 ? '' : `${critical && !title.includes('critical') ? 'Critical hit, ' : ''}${done} damage`
    return [{ beat: index, weight, title, sub, round: beat.round, who, whom, great: critical !== null || (boss !== undefined && boss === whom) }]
  })
}
/** The best of them, in the order in which they happened. Whoever of the party has done something worth seeing is in it once at least, as long as there is room. */
export function pick(all: readonly Moment[], party: readonly string[], most = MOST): Moment[] {
  const best = all.toSorted((a, b) => b.weight - a.weight)
  const own = party.flatMap((id) => best.find((m) => m.who === id) ?? []).sort((a, b) => b.weight - a.weight)
  // The best of all is never left out for the sake of fairness.
  return [...new Set([...best.slice(0, 1), ...own, ...best])].slice(0, Math.max(most, 1)).toSorted((a, b) => a.beat - b.beat)
}
/** Every deed that can be seen, those that count with their own words. */
export function wholeOf(fight: Fight, all: readonly Moment[]): Moment[] {
  return fight.beats.flatMap((beat, i): Moment[] => {
    if (!beat.steps.some((step) => step.some((c) => c.type === 'strike' || c.type === 'move' || c.type === 'cast'))) return []
    const known = all.find((m) => m.beat === i)
    if (known) return [known]
    const tried = beat.events.some((e) => e.type === 'attack')
    return [{ beat: i, weight: 0, title: beat.who === null ? 'Meanwhile' : fight.names[beat.who] ?? 'Somebody', sub: tried ? 'misses' : beat.events.some((e) => e.type === 'cast') ? 'casts a spell' : beat.events.some((e) => e.type === 'moved') ? 'moves' : '', round: beat.round, who: beat.who, whom: null, great: false }]
  })
}
/** A boss has fallen. */
export const hadBoss = ({ beats, bosses }: Fight): boolean => beats.some((b) => b.events.some((e) => (e.type === 'dropped' || e.type === 'died') && bosses.has(e.who)))
