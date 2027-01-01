// What is over the picture while a place is being made ready: its name, a bar for what is being fetched, and a light that keeps moving.
import { useEffect, useMemo, useRef } from 'react'
import { code, type Studio } from '../studio.ts'
import './arrival.css'

const PRESSES = ['pointerdown', 'mousedown', 'touchstart', 'click', 'dblclick', 'contextmenu', 'wheel'] as const

/** `share`: null while nobody can say how much is left. The light in it moves by styles alone, so it goes on while the page is busy. */
export function LoadingBar({ share, name }: { share: number | null; name: string }) {
  return (
    <div className="loading-bar" data-share={share === null ? undefined : ''}>
      <p>{share === null ? 'Making everything ready' : 'Fetching the figures'}</p>
      <div role="progressbar" aria-label={`Loading ${name}`} {...(share === null ? {} : { 'aria-valuenow': Math.round(share * 100) })}><b style={{ transform: `scaleX(${share ?? 1})` }} /><i /></div>
    </div>
  )
}
/** The screen of a finished game between its title, its pages and its scenes. A game draws something of its own behind it with a screen called "loading". */
export function Loading({ studio }: { studio: Studio }) {
  const { now, holds } = studio.arrival
  const ref = useRef<HTMLDivElement>(null)
  const { screens } = studio.backstage
  const own = useMemo(() => { const it = code.screens.find((screen) => screen.name === 'loading'); return it?.show ? { Show: it.show, powers: screens.powers(it) } : null }, [screens])
  // Nobody presses anything behind it. A window that is open makes everything around it unreachable, this screen too, so clicks would fall through it.
  useEffect(() => {
    const stop = (event: KeyboardEvent) => {
      if (!studio.arrival.holds || ['F5', 'F11', 'F12'].includes(event.key) || event.ctrlKey || event.metaKey) return
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    const drop = (event: Event) => {
      if (!studio.arrival.holds) return
      if (event.cancelable) event.preventDefault()
      event.stopImmediatePropagation()
    }
    addEventListener('keydown', stop, true)
    for (const name of PRESSES) addEventListener(name, drop, { capture: true, passive: false })
    return () => {
      removeEventListener('keydown', stop, true)
      for (const name of PRESSES) removeEventListener(name, drop, true)
    }
  }, [studio])
  const shown = now !== null
  useEffect(() => {
    const it = ref.current
    if (!shown || !it) return
    it.showPopover()
    // Windows that open meanwhile would lie above it. The last one to come is the topmost.
    const watch = new MutationObserver((all) => {
      if (!studio.arrival.holds || !all.some(({ target }) => target instanceof HTMLDialogElement && target.open)) return
      it.dataset['again'] = ''
      it.hidePopover()
      it.showPopover()
    })
    watch.observe(document.body, { subtree: true, childList: false, attributes: true, attributeFilter: ['open'] })
    return () => watch.disconnect()
  }, [shown, studio])
  if (!now) return null
  return (
    <div ref={ref} popover="manual" className="arrival gui" data-over={!holds || undefined} data-place={now.place ?? undefined} role="status" aria-live="polite">
      {own && <own.Show screen={own.powers} />}
      {now.name && <h2>{now.name}</h2>}
      <LoadingBar share={now.share} name={now.name ?? 'the game'} />
    </div>
  )
}
