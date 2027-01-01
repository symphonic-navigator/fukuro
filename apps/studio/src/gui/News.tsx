// What has just happened. The program knows how long each message stays; the piece draws them.
import { useEffect, useRef, type ReactNode } from 'react'
import { BURST, type Message, type Messages } from '../game/messages.ts'
import type { Studio } from '../studio.ts'
import { Piece } from './Pieces.tsx'
import { momentsShown, newsNow } from './screen.ts'

export function News({ studio }: { studio: Studio }) {
  const messages = studio.session?.messages
  // While a sequence has the camera they wait, and their time with them.
  const news = !messages || studio.tale?.showing || studio.recap.open ? [] : newsNow(studio)
  // One that is taken away from under the mouse, such as by a page, never tells that the mouse has left.
  const none = news.length === 0
  useEffect(() => { if (none) messages?.hold(false) }, [none, messages])
  if (!messages || studio.tale?.showing || studio.recap.open) return null
  return (
    <>
      {[...news, ...momentsShown(studio)].map((it) => <Clock key={it.id} of={it} messages={messages} />)}
      <Piece studio={studio} name="news" />
      <Piece studio={studio} name="moment" />
    </>
  )
}
function Clock({ of, messages }: { of: Message; messages: Messages }) {
  const { id, going, again } = of
  const held = messages.holds(of)
  const read = useRef(false)
  useEffect(() => {
    if (held && !going) { read.current = true; return }
    // Whoever has held it has read it.
    const timer = setTimeout(() => (going ? messages.forget(id) : messages.burst(id)), 1000 * (going ? BURST : read.current ? 1.5 : messages.timeFor(id)))
    return () => clearTimeout(timer)
  }, [id, going, again, held, messages])
  return null
}
/** Questions at the bottom. The news stand above them, however high they are. */
export function Asking({ children, above }: { children: ReactNode; above?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const it = ref.current!
    const gui = it.closest<HTMLElement>('.gui')
    const watch = new ResizeObserver(() => gui?.style.setProperty('--g-asked', `${it.offsetHeight}px`))
    watch.observe(it)
    return () => { watch.disconnect(); gui?.style.removeProperty('--g-asked') }
  }, [])
  return <div ref={ref} className="g-messages" data-above={above || undefined}>{children}</div>
}
