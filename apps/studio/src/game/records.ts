// What everybody has done in a fight, counted from what the rules said, and who holds which record. Plain data in, plain data out.
import type { Fight } from './reel.ts'

export interface Deeds {
  id: string
  dealt: number
  taken: number
  healed: number
  attacks: number
  hits: number
  crits: number
  felled: number
  /** Attacks of opportunity that have hit. */
  openings: number
  /** So far they have walked, as the rulebook counts it. */
  feet: number
  /** The deeds of the fight that show it best. */
  shown: { best?: { amount: number; beat: number; whom: string }; worst?: { amount: number; beat: number }; crit?: { amount: number; beat: number; whom: string }; healed?: { amount: number; beat: number }; felled?: number; opening?: number; way?: { feet: number; beat: number } }
}
/** Nobody has walked there. */
const BY_FOOT: ReadonlySet<string> = new Set(['move', 'step', 'charge', 'withdraw', 'climbs'])
const FEET = 5

export function deedsOf(fight: Fight): Record<string, Deeds> {
  const all: Record<string, Deeds> = {}
  /** Traps and fires are nobody. */
  const of = (id: string): Deeds | null => (fight.names[id] === undefined ? null : (all[id] ??= { id, dealt: 0, taken: 0, healed: 0, attacks: 0, hits: 0, crits: 0, felled: 0, openings: 0, feet: 0, shown: {} }))
  for (const id of fight.party) of(id)
  for (const { id } of fight.last) of(id)
  const against = (a: string, b: string) => fight.party.includes(a) !== fight.party.includes(b)
  fight.beats.forEach((beat, index) => {
    const ways: Record<string, { feet: number; slants: number }> = {}
    const fell = new Set<string>()
    for (const e of beat.events) {
      if (e.type === 'attack') {
        const it = of(e.attacker)
        if (!it) continue
        it.attacks++
        if (e.outcome !== 'hit' && e.outcome !== 'critical') continue
        it.hits++
        if (e.opportunity) (it.openings++, it.shown.opening = index)
        if (e.outcome === 'critical') it.crits++
      } else if (e.type === 'damage') {
        const [by, to] = [of(e.source), of(e.target)]
        if (to) {
          to.taken += e.amount
          if (e.amount > (to.shown.worst?.amount ?? 0)) to.shown.worst = { amount: e.amount, beat: index }
        }
        // Whoever hurts their friends gets no record for it.
        if (!by || !against(e.source, e.target)) continue
        by.dealt += e.amount
        const it = { amount: e.amount, beat: index, whom: e.target }
        if (e.amount > (by.shown.best?.amount ?? 0)) by.shown.best = it
        if (e.critical && e.amount > (by.shown.crit?.amount ?? 0)) by.shown.crit = it
      } else if (e.type === 'heal') {
        const by = of(e.source)
        if (!by) continue
        by.healed += e.amount
        if (e.amount > (by.shown.healed?.amount ?? 0)) by.shown.healed = { amount: e.amount, beat: index }
      } else if (e.type === 'died' || e.type === 'dropped') {
        // Falling and dying in one deed is one enemy less, not two.
        const by = fell.has(e.who) ? null : of(e.by)
        fell.add(e.who)
        if (by && against(e.by, e.who)) (by.felled++, by.shown.felled = index)
      } else if (e.type === 'moved' && BY_FOOT.has(e.kind)) {
        const way = (ways[e.who] ??= { feet: 0, slants: 0 })
        const [dx, dy] = [Math.abs(e.to.x - e.from.x), Math.abs(e.to.y - e.from.y)]
        const slant = Math.min(dx, dy)
        // Every second diagonal costs ten feet.
        way.feet += FEET * (Math.max(dx, dy) + Math.floor((way.slants + slant) / 2) - Math.floor(way.slants / 2))
        way.slants += slant
      }
    }
    for (const [id, { feet }] of Object.entries(ways)) {
      const it = of(id)
      if (!it) continue
      it.feet += feet
      if (feet > (it.shown.way?.feet ?? 0)) it.shown.way = { feet, beat: index }
    }
  })
  return all
}

/** A record: who holds it, and with what. */
export interface FightRecord { id: string; kind: 'dealt' | 'taken' | 'crits' | 'felled' | 'openings' | 'healed' | 'way' | 'unhurt' | 'hits'; name: string; who: string; value: string; note: string; /** The deed that shows it. */ beat: number | null }

export function recordsOf(fight: Fight, all = deedsOf(fight)): FightRecord[] {
  const party = fight.party.flatMap((id) => all[id] ?? [])
  const name = (id: string) => fight.names[id] ?? 'somebody'
  const list: FightRecord[] = []
  const add = (kind: FightRecord['kind'], words: string, of: (d: Deeds) => number, value: (n: number) => string, note: (d: Deeds) => string, beat: (d: Deeds) => number | undefined) => {
    const it = party.toSorted((a, b) => of(b) - of(a))[0]
    if (it && of(it) > 0) list.push({ id: kind, kind, name: words, who: it.id, value: value(of(it)), note: note(it), beat: beat(it) ?? null })
  }
  add('dealt', 'Most damage dealt', (d) => d.dealt, String, (d) => (d.attacks > 0 ? `${d.hits} of ${d.attacks} attacks hit` : ''), (d) => d.shown.best?.beat)
  add('taken', 'Most damage received', (d) => d.taken, String, (d) => (d.shown.worst && d.shown.worst.amount < d.taken ? `${d.shown.worst.amount} at once` : ''), (d) => d.shown.worst?.beat)
  add('crits', 'Critical hits', (d) => d.crits, String, (d) => (d.shown.crit ? `${d.shown.crit.amount} damage to ${name(d.shown.crit.whom)}` : ''), (d) => d.shown.crit?.beat)
  add('felled', 'Most enemies felled', (d) => d.felled, String, () => '', (d) => d.shown.felled)
  add('healed', 'Most wounds healed', (d) => d.healed, String, () => '', (d) => d.shown.healed?.beat)
  add('openings', 'Openings taken', (d) => d.openings, String, () => 'attacks of opportunity that hit', (d) => d.shown.opening)
  add('way', 'Longest way', (d) => d.feet, (n) => `${n} ft`, (d) => (d.shown.way && d.shown.way.feet < d.feet ? `${d.shown.way.feet} ft in one go` : ''), (d) => d.shown.way?.beat)
  // Nobody goes away empty-handed.
  for (const d of party) if (!list.some((it) => it.who === d.id)) list.push(d.taken === 0
    ? { id: `unhurt ${d.id}`, kind: 'unhurt', name: 'Without a scratch', who: d.id, value: '0', note: 'damage received', beat: d.shown.best?.beat ?? null }
    : { id: `hits ${d.id}`, kind: 'hits', name: 'Hits', who: d.id, value: String(d.hits), note: `of ${d.attacks} attacks`, beat: d.shown.best?.beat ?? d.shown.worst?.beat ?? null })
  return list
}
