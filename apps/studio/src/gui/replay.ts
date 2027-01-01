// The page after a fight, ready to be shown: who has done what. What it does: game/replay.ts.
import { coins } from '@fukuro/crpg'
import type { Pages } from '@fukuro/game'
import type { Studio } from '../studio.ts'
import { thingOf } from './things.ts'

/** So many things stand on the page. The others are only counted. */
const SHOWN = 4

export function replayOf(studio: Studio): Pages['replay'] {
  const { recap: replay, tale, session } = studio
  const { fight, deeds, records, tab, hero } = replay
  const { content } = session!
  const name = (id: string) => fight?.names[id] ?? 'Somebody'
  const party = fight?.party ?? []
  const [fell] = (fight?.beats ?? []).flatMap(({ events, round }) => events.flatMap((e) => ((e.type === 'dropped' || e.type === 'died') && fight!.bosses.has(e.who) ? [{ who: e.who, round }] : []))).slice(-1)
  const rounds = fight?.rounds ?? 0
  const counted = `${rounds} ${rounds === 1 ? 'round' : 'rounds'}`
  const goods = tale?.goods && !tale.goods.trades ? tale.goods : null
  const lines = goods?.lines('there') ?? []
  const all = Object.values(deeds).sort((a, b) => Number(party.includes(b.id)) - Number(party.includes(a.id)))
  return {
    data: {
      title: studio.wonWords, tab, hero, party: party.map((id) => ({ id, name: name(id) })),
      sub: `${fell ? `${name(fell.who)} fell in round ${fell.round} of ${rounds}.` : `It took ${counted}.`}${fight?.whole === false ? ' This tells what has happened since the game was loaded.' : ''}`,
      records: records.map(({ id, kind, name: words, who, value, note, beat }) => ({ id, kind, name: words, who, whose: name(who), value, note, watch: beat !== null })),
      everybody: all.map(({ id, dealt, taken, healed, attacks, hits, crits, felled }) => ({ id, name: name(id), ours: party.includes(id), dealt, taken, healed, attacks, hits, crits, felled })),
      loot: !goods || (lines.length === 0 && goods.there === 0) ? null : {
        things: lines.slice(0, SHOWN).map((line) => ({ id: line.id, name: line.name, count: line.count, quest: line.category === 'quest', picture: thingOf({ base: line.spec.item, ...line.spec }, content, { id: line.id, name: line.name, kind: line.category }).picture })),
        money: goods.there > 0 ? coins(goods.there, content) : null, more: Math.max(0, lines.length - SHOWN), takes: goods.canTakeAll,
      },
    },
    orders: { watch: (id) => replay.watch(id), look: (id) => replay.look(id), turn: (to) => replay.turn(to), film: () => replay.film(), whole: () => replay.whole(), take: () => replay.close(true), leave: () => replay.close() },
  }
}
