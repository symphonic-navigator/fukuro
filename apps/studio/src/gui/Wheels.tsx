// The wheels: held open with a trigger or a key, picked with a flick, and done by letting go. What stands on them: game/menu.ts.
import { ItemPicture } from '@fukuro/game/ui'
import { Glyph, SpokeWheel, type Spoke } from '@fukuro/ui'
import { formationWheel, heroWheel, menuItems, orderWheel, pickWheel } from '../game/menu.ts'
import type { Studio } from '../studio.ts'
import { personOf } from '../ui/people.tsx'
import { FaceOf, Shape } from './parts.tsx'
import { setsShown } from './weapon-sets.ts'

const TITLES = { party: 'Party', orders: 'Orders for the party', formation: 'How you walk', menu: 'Menu', sets: 'Weapon sets' }
const EMPTY = { party: 'Who goes on?', orders: 'What now, all of you?', formation: 'How shall the others follow?', menu: 'Where to?', sets: 'What to fight with?' }
/** Every set in its place, with what is in it, how it strikes, and what taking it costs. */
function setSpokes(studio: Studio): Spoke[] {
  return setsShown(studio, studio.desk!.selected!).map((set, i) => ({
    id: String(i), name: set.name, ...(set.held ? { color: 'var(--lamp)' } : {}), problem: set.problem === null ? null : `Not possible: ${set.problem}.`,
    note: [set.words, set.numbers && `${set.numbers.attack} to hit, ${set.numbers.damage}`, set.note].filter(Boolean).join('. '),
    picture: <span className="g-pair" data-held={set.held || undefined}>{set.pictures.length > 0 ? set.pictures.map((it, n) => <ItemPicture key={n} of={it} size={34} />) : <Glyph name="glove" size="2.2em" />}</span>,
  }))
}
export function Wheels({ studio }: { studio: Studio }) {
  const desk = studio.desk!
  const { wheel } = desk
  if (!wheel) return null
  const { shown } = studio.session!.snapshot
  const { group } = studio.commander!
  const spokes: (Spoke | null)[] = wheel.kind === 'party'
    ? heroWheel(studio).map((it) => { if (!it || !desk.party.includes(it.id)) return it; const { id } = it; const p = personOf(shown, id); return { id, name: p.name, picture: <FaceOf studio={studio} person={p} />, note: group.includes(id) ? 'Can act now' : `${p.hp} of ${p.max} hit points` } })
    : wheel.kind === 'orders' || wheel.kind === 'formation' ? (wheel.kind === 'orders' ? orderWheel : formationWheel)(studio).map((order) => { if (!order) return null; const { formation, on, ...it } = order; return { ...it, ...(on ? { color: 'var(--lamp)' } : {}), ...(formation ? { picture: <Shape of={order.slots ?? []} on={on} /> } : {}) } })
    : wheel.kind === 'sets' ? setSpokes(studio)
    : menuItems(studio)
  return (
    <div className="g-veil" data-wheel={wheel.kind} onClick={(e) => { if (e.target === e.currentTarget) desk.setWheel(null) }}>
      <SpokeWheel title={TITLES[wheel.kind]} spokes={spokes} picked={wheel.picked} empty={<>{EMPTY[wheel.kind]}<br /><small>Let go here: nothing</small></>} onMiddle={() => desk.setWheel(null)} onPick={(i) => pickWheel(studio, i)} onHover={(picked) => desk.setWheel({ ...wheel, picked })} />
    </div>
  )
}
