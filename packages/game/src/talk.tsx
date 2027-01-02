// What every conversation needs, whatever it looks like: a text that scrolls to what is new, and answers that every kind of hand finds.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useHost } from './host.tsx'
import type { Pages } from './pages.ts'

/** What was said. It scrolls to what nobody has read yet, and the player reads on with Space or A. Each line needs `data-line` with its id. */
export function Reading({ count, orders, children }: { /** How many lines there are. Another number: there is something new. */ count: number; orders: Pick<Pages['talk']['orders'], 'unread' | 'readOn'>; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const now = useRef(orders)
  now.current = orders
  const [more, setMore] = useState(false)
  // How much lies below the edge. A few pixels are only the space under the last line.
  const look = () => { const it = ref.current; setMore(it !== null && it.scrollHeight - it.scrollTop - it.clientHeight > 8) }
  // One line of what was read stays in sight.
  const readOn = () => { const it = ref.current; it?.scrollBy({ top: it.clientHeight - 50 }) }
  useEffect(() => {
    now.current.readOn(more ? readOn : null)
    return () => now.current.readOn(null)
  }, [more])
  // Where the text was put by itself. Null: the player has moved it since.
  const put = useRef<number | null>(null)
  const scrolled = () => {
    if (put.current !== null && Math.abs(ref.current!.scrollTop - put.current) > 1) put.current = null
    look()
  }
  useEffect(() => {
    const fresh = now.current.unread()
    put.current = 0
    // Down to the newest, but never past its beginning. Another size of the window or the letters moves it again, but never away from where the player is reading:
    // "More" comes and goes, which changes the size as well.
    const show = () => {
      if (put.current === null) return look()
      const it = ref.current!
      const first = it.querySelector<HTMLElement>(`[data-line="${fresh}"]`)
      it.scrollTop = Math.min(it.scrollHeight, first ? first.offsetTop - 12 : Infinity)
      put.current = it.scrollTop
      look()
    }
    show()
    const watch = new ResizeObserver(show)
    watch.observe(ref.current!)
    return () => watch.disconnect()
  }, [count])
  return (
    <>
      <div className="g-lines" ref={ref} role="log" aria-live="polite" onScroll={scrolled}>{children}</div>
      {more && <button type="button" className="g-more" tabIndex={-1} data-ui-skip title="There is more to read (Space)" onClick={readOn}>More ▾</button>}
    </>
  )
}
/** Around everything one can answer. The light of a controller stays in here. Give each answer `data-option` with its id. */
export const Answers = ({ name, children }: { /** For those who cannot see it. */ name: string; children: ReactNode }) => <div className="g-options" role="alertdialog" aria-label={name} data-story="talk">{children}</div>
/** So long a window does not listen, in milliseconds: whoever was pressing something else did not mean it. */
const DEAF = 350
/** Around the window before a roll. The light of a controller stays in here, and begins at `data-first`. A press in the first moment does not count. */
export function RollQuestion({ name, children }: { /** For those who cannot see it. */ name: string; children: ReactNode }) {
  const since = useRef(performance.now())
  return <div className="g-rolling" role="alertdialog" aria-label={name} onClickCapture={(event) => { if (performance.now() - since.current < DEAF) event.stopPropagation() }}>{children}</div>
}
/** The die of an answer before it is thrown, in all the colors that have a say. */
export const Die = ({ of }: { /** The id of the answer. */ of: string }) => <>{useHost().die(of)}</>
