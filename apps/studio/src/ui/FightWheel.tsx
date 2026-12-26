// The wheel that opens while a trigger is held: the party, or pages and panels.
import { Wheel, type WheelItem } from '@fukuro/ui'
import { menuItems } from '../game/menu.ts'
import type { Studio } from '../studio.ts'
import { personOf, pictureOf } from './people.tsx'

export function FightWheel({ studio }: { studio: Studio }) {
  const desk = studio.desk!
  const { wheel } = desk
  if (!wheel) return null
  const { shown } = studio.session!.snapshot
  const { group } = studio.commander!
  const items: WheelItem[] = wheel.kind === 'party'
    ? desk.party.map((id) => { const p = personOf(shown, id); return { id, name: p.name, face: p.face, picture: pictureOf(studio, p), note: group.includes(id) ? 'Can act now' : `${p.hp} of ${p.max} hit points` } })
    : menuItems(studio)
  const pick = (index: number) => {
    desk.setWheel(null)
    if (wheel.kind === 'party') desk.select(desk.party[index]!)
    else menuItems(studio)[index]!.run()
  }
  return <div className="absolute inset-0 z-40 grid place-items-center bg-[#0a050566]"><Wheel items={items} picked={wheel.picked} title={wheel.kind === 'party' ? 'Party' : 'Menu'} onPick={pick} onHover={(picked) => desk.setWheel({ ...wheel, picked })} /></div>
}
