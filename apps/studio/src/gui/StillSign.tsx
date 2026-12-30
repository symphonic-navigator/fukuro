// A sign for as long as time stands still, so that nobody wonders why the others do not come along, or why they cannot walk.
import { Cap, Glyph, Key } from '@fukuro/ui'
import { useEffect, useRef } from 'react'
import { openChapter } from '../game/book.ts'
import type { Studio } from '../studio.ts'
import type { Tale } from '../story/tale.ts'

export function StillSign({ studio }: { studio: Studio }) {
  const { tale, paused } = studio
  if (paused) return <aside className="g-still" role="status"><Glyph name="hourglass" size="2em" /><span className="words"><b>Paused</b></span></aside>
  if (!tale?.inRounds || !tale.roaming || openChapter(studio) !== null) return null
  // Every push begins its movement anew.
  return <Rounds key={tale.halts} studio={studio} tale={tale} />
}
function Rounds({ studio: { pad }, tale }: { studio: Studio; tale: Tale }) {
  const { leader } = tale
  const line = useRef<HTMLSpanElement>(null)
  const sign = useRef<HTMLElement>(null)
  // The feet get fewer with every step, without anything else on the screen changing.
  useEffect(() => {
    let frame = requestAnimationFrame(function follow() {
      frame = requestAnimationFrame(follow)
      const [it, on] = [line.current, sign.current]
      if (!it || !on || !leader) return
      const left = tale.leftOf(leader)
      const words = left > 0 ? `${tale.nameOf(leader)} can walk ${left} ft more. The others wait.` : `${tale.nameOf(leader)} has no way left in this round.`
      if (it.textContent !== words) it.textContent = words
      on.toggleAttribute('data-halted', left <= 0)
    })
    return () => cancelAnimationFrame(frame)
  }, [tale, leader])
  return (
    <aside ref={sign} className="g-still" role="status" data-ui-skip data-pushed={tale.halts > 0 || undefined}>
      <Glyph name="hourglass" size="2em" />
      <span className="words"><b>Round by round</b><span ref={line} /></span>
      <span className="to">
        <button type="button" title="Now everybody else has six seconds" onClick={() => tale.endRound()}>{pad.active ? <Cap name="y" type={pad.type} /> : <Key>Enter</Key>}End round</button>
        <button type="button" title="No more rounds" onClick={() => tale.setRounds(false)}>{pad.active ? <><i>Hold </i><Cap name="rt" type={pad.type} /></> : <Key>T</Key>}Let time run</button>
      </span>
    </aside>
  )
}
