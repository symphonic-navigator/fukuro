/** @jsxImportSource @fukuro/game */
// Large words across the picture when a fight begins and ends. They pop up, stay for a moment, and are gone by themselves, or with a click.
import { definePart } from '@fukuro/game'
import type { CSSProperties } from '@fukuro/game/react'

export default definePart({
  id: 'banner',
  doc: 'The large words when a fight begins and ends.',
  show({ data: { banner }, orders }) {
    if (!banner) return null
    const { id, kind, title, sub, line, seconds, stays } = banner
    return (
      <div key={id} className="g-banner" role="status" data-kind={kind} data-stays={stays || undefined} style={{ '--seconds': `${seconds}s` } as CSSProperties} {...(stays ? {} : { onClick: () => orders.dismiss(id) })}>
        <b>{title}</b>
        {sub && <span>{sub}</span>}
        {line && <span className="line">{line}</span>}
      </div>
    )
  },
})
