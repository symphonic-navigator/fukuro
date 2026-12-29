import { toUi, uiHeight, uiWidth } from '@fukuro/ui'
import { useEffect, useRef } from 'react'
import type { Studio } from '../studio.ts'

/** What somebody says in passing, as text over their head. It goes along with them. */
export function Bark({ studio }: { studio: Studio }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const { bark } = studio
  useEffect(() => {
    if (!bark) return
    let frame = requestAnimationFrame(function follow() {
      const it = ref.current
      if (it) {
        const at = bark.who === null ? null : studio.stage?.overHead(bark.who)
        const [wide, high] = [uiWidth(), uiHeight()]
        const { offsetWidth: w, offsetHeight: h } = it
        // Above the name. Whoever is out of the picture still can be read.
        const x = Math.min(wide - w / 2 - 8, Math.max(w / 2 + 8, at ? toUi(at.x) : wide / 2))
        const y = Math.min(high - 8, Math.max(h + 70, at ? toUi(at.y) - 24 : high * 0.3))
        it.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
      }
      frame = requestAnimationFrame(follow)
    })
    return () => cancelAnimationFrame(frame)
  }, [bark, studio])
  return <div className="g-barks" role="status" aria-live="polite">{bark && <p key={bark.id} ref={ref} className="g-bark">{bark.text}</p>}</div>
}
