// A small card at the side the first time something comes up. It never holds anything up, and all of them can be read again in the options.
import { hintText, type FirstHint as Hint } from '@fukuro/game'
import { Glyph, keysIn } from '@fukuro/ui'
import { useEffect, useRef, useState } from 'react'
import { dueHint, hintsOfGame, momentsNow } from '../game/first-hints.ts'
import type { Studio } from '../studio.ts'

/** Milliseconds between two looks, how long a hint stays at least, and how long nothing comes after one. */
const [LOOK, LEAST, REST] = [500, 9000, 6000]
const wayOf = (studio: Studio) => (studio.pad.active && !studio.pad.keys ? 'pad' : matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys')
export function FirstHint({ studio }: { studio: Studio }) {
  const [hint, setHint] = useState<Hint | null>(null)
  const since = useRef(performance.now())
  /** Was there a fight when it came up? */
  const fought = useRef<boolean | undefined>(undefined)
  useEffect(() => {
    const look = setInterval(() => {
      const past = performance.now() - since.current
      if (hint === null) {
        if (past < REST) return
        const due = dueHint(studio)
        if (due) { since.current = performance.now(); fought.current = studio.tale?.fighting; setHint(due) }
        // A fight has begun or is over. What was about the time before comes again later.
      } else if (fought.current !== studio.tale?.fighting && !momentsNow(studio).has(hint.at)) {
        since.current = performance.now()
        setHint(null)
        // It has been there long enough, and what it is about is over.
      } else if (!studio.settings.hints || (past > LEAST && !momentsNow(studio).has(hint.at))) done()
    }, LOOK)
    return () => clearInterval(look)
  })
  const done = () => { if (hint) studio.setHintsRead([...studio.hintsRead, hint.id]); since.current = performance.now(); setHint(null) }
  if (!hint || studio.tale?.showing) return null
  return (
    <aside className="g-first" role="status" data-ui-skip>
      <h3><Glyph name="star" size={16} />{hint.title}</h3>
      <p>{keysIn(hintText(hint, wayOf(studio)))}</p>
      <div><button type="button" onClick={done}>Got it</button><button type="button" data-quiet onClick={() => { done(); studio.set({ hints: false }) }}>No more hints</button></div>
    </aside>
  )
}
/** All of them, for whoever wants to read them again. */
export const AllHints = ({ studio }: { studio: Studio }) => <dl className="g-hints">{hintsOfGame(studio).filter((it) => it.text !== null).map((it) => <div key={it.id}><dt>{it.title}</dt><dd>{keysIn(hintText(it, wayOf(studio)))}</dd></div>)}</dl>
