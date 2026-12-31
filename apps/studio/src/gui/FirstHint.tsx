// A small card at the side the first time something comes up. It never holds anything up, and all of them can be read again in the options.
import { hintText } from '@fukuro/game'
import { Cap, Glyph, keysIn } from '@fukuro/ui'
import { useEffect, useRef } from 'react'
import { dueHint, hintsOfGame, momentsNow } from '../game/first-hints.ts'
import { GOT_IT } from '../pad/view.ts'
import type { Studio } from '../studio.ts'

/** Milliseconds between two looks, how long a hint stays at least, and how long nothing comes after one. */
const [LOOK, LEAST, REST] = [500, 9000, 6000]
/** What the player has in hand. */
export const wayOf = (studio: Studio) => (studio.pad.active && !studio.pad.keys ? 'pad' : matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys')
export function FirstHint({ studio }: { studio: Studio }) {
  const { firstHint: hint, pad } = studio
  const since = useRef(performance.now())
  /** Was there a fight when it came up? */
  const fought = useRef<boolean | undefined>(undefined)
  // It has come or gone, whoever has put it away: the mouse, the controller, or the time.
  useEffect(() => { since.current = performance.now() }, [hint])
  useEffect(() => () => studio.showHint(null), [studio])
  useEffect(() => {
    const look = setInterval(() => {
      const past = performance.now() - since.current
      if (hint === null) {
        if (past < REST) return
        const due = dueHint(studio)
        if (due) { fought.current = studio.tale?.fighting; studio.showHint(due) }
        // A fight has begun or is over. What was about the time before comes again later.
      } else if (fought.current !== studio.tale?.fighting && !momentsNow(studio).has(hint.at)) studio.showHint(null)
      // It has been there long enough, and what it is about is over.
      else if (!studio.settings.hints || (past > LEAST && !momentsNow(studio).has(hint.at))) studio.readHint()
    }, LOOK)
    return () => clearInterval(look)
  })
  if (!hint || studio.tale?.showing) return null
  // B may have something else to do first, such as leaving the bar. Then it is not on the card.
  const byPad = pad.active && pad.hints.some((it) => it.words === GOT_IT)
  return (
    <aside className="g-first" role="status" data-ui-skip>
      <h3><Glyph name="star" size={16} />{hint.title}</h3>
      <p>{keysIn(hintText(hint, wayOf(studio)))}</p>
      <div><button type="button" onClick={() => studio.readHint()}>{byPad && <><Cap name="b" type={pad.type} /> </>}{GOT_IT}</button><button type="button" data-quiet onClick={() => studio.noMoreHints()}>{byPad && <>Hold <Cap name="ls" type={pad.type} />: </>}No more hints</button></div>
    </aside>
  )
}
/** All of them, for whoever wants to read them again. */
export const AllHints = ({ studio }: { studio: Studio }) => <dl className="g-hints">{hintsOfGame(studio).filter((it) => it.text !== null).map((it) => <div key={it.id}><dt>{it.title}</dt><dd>{keysIn(hintText(it, wayOf(studio)))}</dd></div>)}</dl>
