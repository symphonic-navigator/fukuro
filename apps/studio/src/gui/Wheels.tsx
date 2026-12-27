// The wheels: held open with a trigger or a key, picked with a flick, and done by letting go. What stands on them: game/menu.ts.
import { SpokeWheel, type Spoke } from '@fukuro/ui'
import { menuItems, pickWheel, skillItems } from '../game/menu.ts'
import { orderItems } from '../game/orders.ts'
import type { Studio } from '../studio.ts'
import { personOf } from '../ui/people.tsx'
import { FaceOf, Shape } from './parts.tsx'

const TITLES = { party: 'Party', orders: 'Orders for the party', menu: 'Menu', skills: 'Skills' }
const EMPTY = { party: 'Who goes on?', orders: 'What now, all of you?', menu: 'Where to?', skills: 'What now?' }
export function Wheels({ studio }: { studio: Studio }) {
  const desk = studio.desk!
  const { wheel } = desk
  if (!wheel) return null
  const { shown } = studio.session!.snapshot
  const { group } = studio.commander!
  const spokes: (Spoke | null)[] = wheel.kind === 'party'
    ? desk.party.map((id) => { const p = personOf(shown, id); return { id, name: p.name, picture: <FaceOf studio={studio} person={p} />, note: group.includes(id) ? 'Can act now' : `${p.hp} of ${p.max} hit points` } })
    : wheel.kind === 'orders' ? orderItems(studio.tale!, desk).map(({ formation, on, ...it }) => ({ ...it, ...(on ? { color: 'var(--lamp)' } : {}), ...(formation ? { picture: <Shape formation={formation} on={on} /> } : {}) }))
    : wheel.kind === 'skills' ? skillItems(studio) : menuItems(studio)
  return (
    <div className="g-veil" data-wheel onClick={(e) => { if (e.target === e.currentTarget) desk.setWheel(null) }}>
      <SpokeWheel title={TITLES[wheel.kind]} spokes={spokes} picked={wheel.picked} empty={EMPTY[wheel.kind]} onPick={(i) => pickWheel(studio, i)} onHover={(picked) => desk.setWheel({ ...wheel, picked })} />
    </div>
  )
}
