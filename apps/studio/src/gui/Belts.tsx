// The skills of whoever is selected, at the bottom of the screen: in a fight and on the road.
import { BAR_SIZE, type Ability } from '@fukuro/crpg'
import { Cap, toUi, uiHeight, uiWidth, unitSize } from '@fukuro/ui'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import { WHEEL_SIZE } from '../game/desk.ts'
import type { Studio } from '../studio.ts'
import { AbilityFacts } from '../ui/ability.tsx'
import { BarSlot, Carried } from './Slots.tsx'

/** `mine`: they can act now. `turns`: the shoulder buttons go through the skills. */
export function Belts({ studio, id, mine, turns = false, children }: { studio: Studio; id: string; mine: boolean; turns?: boolean; children?: ReactNode }) {
  const desk = studio.desk!
  const { carried } = desk
  const { slot: marked, active, type } = studio.pad
  const [pointed, setPointed] = useState<{ slot: number; place: DOMRect } | null>(null)
  // The controller marks a slot without the mouse being there.
  useLayoutEffect(() => {
    const it = marked === null ? null : document.querySelector(`.g-deck [data-slot="${marked}"]`)
    setPointed(it && marked !== null ? { slot: marked, place: it.getBoundingClientRect() } : null)
  }, [marked])
  const slots = desk.slots(id)
  const about = pointed && slots[pointed.slot]
  const row = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => <BarSlot key={from + i} studio={studio} index={from + i} ability={slots[from + i] ?? null} mine={mine} onPress={() => { if (desk.carried) desk.lay(from + i); else desk.use(from + i) }} onLook={(place) => setPointed(place ? { slot: from + i, place } : null)} />)
  return (
    <>
      <div className="g-belts" data-pad="bar" role="group" aria-label={`Skills of ${studio.session!.snapshot.shown.creatures[id]?.name}`}>
        {children}
        {(carried || slots.slice(WHEEL_SIZE).some(Boolean)) && <div className="g-belt" data-small>{row(WHEEL_SIZE, BAR_SIZE)}</div>}
        <div className="g-belt">{turns && <Cap name="lb" type={type} />}{row(0, WHEEL_SIZE)}{turns && <Cap name="rb" type={type} />}</div>
      </div>
      {about && pointed && !carried && <SlotFacts ability={about} place={pointed.place} studio={studio} id={id} />}
      {!active && <Carried studio={studio} />}
    </>
  )
}
function SlotFacts({ ability, place, studio, id }: { ability: Ability; place: DOMRect; studio: Studio; id: string }) {
  const width = 21 * unitSize()
  return <div className="g-slot-facts" style={{ left: Math.max(6, Math.min(uiWidth() - width - 8, toUi(place.left + place.width / 2) - width / 2)), bottom: uiHeight() - toUi(place.top) + 12 }}><AbilityFacts ability={ability} state={studio.session!.snapshot.state} id={id} /></div>
}
