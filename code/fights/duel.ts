import { defineFightScript } from '@fukuro/game'

/** Picks the strongest of the others who still stands, and goes for nobody else as long as they do. */
export const DUEL = defineFightScript({
  name: 'duel',
  doc: 'Looks for the opponent with the highest level, and prefers them to everybody else.',
  params: { points: { kind: 'number', doc: 'How much it wants this fight. 1 is as much as a good round.', from: 0, to: 10, step: 0.5, default: 2 } },
  orders({ w, me, with: { points } }) {
    const mine = w.creature(me).side
    const others = Object.keys(w.state.encounter?.positions ?? {}).filter((id) => w.creature(id).side !== mine && !w.is(id, 'helpless'))
    const [first] = others.sort((a, b) => w.stat(b, 'level').total - w.stat(a, 'level').total || w.stat(b, 'hp').total - w.stat(a, 'hp').total || (a < b ? -1 : 1))
    return first === undefined ? null : { points: { [first]: Number(points) } }
  },
})
