// The item that follows the mouse. Taking one up: game/hold.ts. How things look on a page: gui/things.ts, and <ItemTile> and <ItemCard> of @fukuro/game/ui.
import { ItemIcon, toUi } from '@fukuro/ui'
import { useEffect, useRef } from 'react'
import type { Desk } from '../game/desk.ts'
import { artOf, auraOf, signOf } from '../game/item-looks.ts'
import { content } from '../studio.ts'

export function HeldItem({ desk }: { desk: Desk }) {
  const ref = useRef<HTMLDivElement>(null)
  const { held } = desk
  useEffect(() => {
    const move = (e: globalThis.PointerEvent) => { if (ref.current) { ref.current.style.transform = `translate(${toUi(e.clientX) - 31}px, ${toUi(e.clientY) - 31}px)`; ref.current.style.opacity = '1' } }
    addEventListener('pointermove', move)
    return () => removeEventListener('pointermove', move)
  }, [])
  return held && <div ref={ref} className="ui-item-ghost"><ItemIcon art={artOf(held.item.base, content)} aura={auraOf(held.item)} sign={signOf(held.item.base, content)} /></div>
}
