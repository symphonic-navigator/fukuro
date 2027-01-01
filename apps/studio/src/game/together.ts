// What friends make possible, in words and as marks on the ground. What it is the rules find out: packages/rules/src/together.ts
import { FLANKING, type Boon, type Together } from '@fukuro/rules'

/** One line on a card. `lost`: it would be over. */
export interface TeamLine { kind: 'flanking' | 'team' | 'lost' | 'threat'; text: string }

const STATS: Record<string, string> = { attack: 'to hit', damage: 'damage', ac: 'AC', cmd: 'CMD', cmb: 'to maneuvers', 'save.fort': 'Fortitude', 'save.ref': 'Reflex', 'save.will': 'Will' }
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)
const amounts = ({ bonuses }: Boon): string => bonuses.map((b) => `${b.dice ? `+${b.dice}` : signed(b.value)} ${STATS[b.stat] ?? b.stat}`).join(', ')
const list = (names: string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)
const same = (a: Boon, b: Boon) => a.who === b.who && a.target === b.target && a.source === b.source

/** `before`: what there is where they stand now, for what would be lost by going. `counts`: which of their own gains are worth a word. What is lost always is. */
export function teamLines({ own: all, others, flankedBy }: Together, nameOf: (id: string) => string, before: Together | null = null, counts: (boon: Boon) => boolean = () => true): TeamLine[] {
  const own = all.filter(counts)
  const names = (ids: string[]) => list(ids.map(nameOf))
  // What comes of flanking stands behind it, on the same line.
  const behind = (flank: Boon, all: Boon[]) => all.filter((it) => it.source !== FLANKING && it.who === flank.who && it.target === flank.target)
  const flanks = (all: Boon[]) => all.filter((it) => it.source === FLANKING)
  const loose = (all: Boon[]) => all.filter((it) => it.source !== FLANKING && !flanks(all).some((flank) => behind(flank, all).includes(it)))
  const flanking = (flank: Boon, all: Boon[], text: string): TeamLine =>
    ({ kind: 'flanking', text: `${text}: ${[amounts(flank), ...behind(flank, all).map((it) => `${it.name} ${amounts(it).replace(/ damage$/, '')}`)].join(', ')}` })
  const team = (boon: Boon, text: string): TeamLine => ({ kind: 'team', text: [text, amounts(boon)].filter(Boolean).join(': ') })
  // Against several at once it is one line.
  const gathered = loose(own).reduce<{ boon: Boon; against: string[] }[]>((all, boon) => {
    const old = all.find(({ boon: b }) => b.source === boon.source && b.with.join() === boon.with.join() && amounts(b) === amounts(boon))
    if (old && boon.target) old.against.push(boon.target)
    else all.push({ boon, against: boon.target ? [boon.target] : [] })
    return all
  }, [])
  return [
    ...flanks(own).map((boon) => flanking(boon, own, `Flanks ${nameOf(boon.target!)} with ${names(boon.with)}`)),
    ...gathered.map(({ boon, against }) => team(boon, [boon.name, ...(boon.with.length > 0 ? [`with ${names(boon.with)}`] : []), ...(against.length > 0 ? [`against ${names(against)}`] : [])].join(' '))),
    ...flanks(others).map((boon) => flanking(boon, others, `${nameOf(boon.who)} too`)),
    ...loose(others).map((boon) => team(boon, `${nameOf(boon.who)}: ${boon.name}`)),
    ...[...flanks(before?.others ?? []), ...loose(before?.others ?? [])].filter((old) => !others.some((boon) => same(old, boon))).map((old): TeamLine => ({ kind: 'lost', text: old.source === FLANKING ? `${nameOf(old.who)} no longer flanks ${nameOf(old.target!)}` : `${nameOf(old.who)} loses ${old.name}` })),
    // Against one enemy it changes with every step. What holds against everybody is the reach of a friend.
    ...loose(before?.own ?? []).filter((old) => old.target === null && !all.some((boon) => same(old, boon))).map((old): TeamLine => ({ kind: 'lost', text: [`Loses ${old.name}`, amounts(old)].filter(Boolean).join(': ') })),
    ...(flankedBy.length > 0 ? [{ kind: 'threat' as const, text: `Flanked by ${names(flankedBy)}` }] : []),
  ]
}
/** Who works together with whom, as pairs: one's own flanks, and friends one gives something to or gets something from. `head`: at an enemy. */
export function pairsOf({ own, others }: Together, who: string): { from: string; to: string; head: boolean }[] {
  const pairs = new Map<string, { from: string; to: string; head: boolean }>()
  const add = (from: string, to: string, head: boolean) => { if (from !== to && !pairs.has(`${to} ${from}`)) pairs.set(`${from} ${to}`, { from, to, head }) }
  for (const boon of [...own, ...others]) {
    if (boon.target && boon.source === FLANKING) for (const one of [boon.who, ...boon.with]) add(one, boon.target, true)
    // What comes of flanking has its arrows already.
    else if (!boon.target) for (const one of boon.with) add(one, boon.who, false)
  }
  return [...pairs.values()].filter(({ from, to, head }) => head || from === who || to === who)
}
