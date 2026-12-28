/** @jsxImportSource @fukuro/game */
// The quest somebody follows: a line in the corner that says what is next and how far it is.
import { definePart } from '@fukuro/game'
import { useEffect, useRef } from '@fukuro/game/react'
import { Float, Needle } from '@fukuro/game/ui'

export default definePart({
  id: 'quest',
  doc: 'The quest the player follows, always on the screen while the party walks around.',
  show({ data: { quest, followed }, orders, every }) {
    const far = useRef<HTMLSpanElement>(null)
    const way = useRef(orders.way)
    way.current = orders.way
    // The way changes with every step, so it is written straight onto the screen.
    useEffect(() => (followed ? every(() => {
      const it = far.current
      if (!it) return
      const now = way.current()
      it.hidden = now === null
      if (!now) return
      it.querySelector('svg')!.style.transform = `rotate(${now.angle}rad)`
      const [words, b] = [`${now.feet} ft`, it.querySelector('b')!]
      if (b.textContent !== words) b.textContent = words
    }) : undefined), [followed, every])
    if (!quest) return null
    return (
      <button type="button" className="g-quest" title="Open the journal" onClick={() => orders.open()}>
        <Float on={followed} />
        <span className="words"><b>{quest.name}</b>{quest.next && <span>{quest.next}</span>}</span>
        {followed && <span ref={far} className="far" hidden><Needle angle={0} /><b /></span>}
      </button>
    )
  },
})
