// A finger that stays is a right click. Android says so by itself, iPhones say nothing.

/** A little later than Android, so that nothing is told twice. */
const STAY = 650
/** Tells everything with `data-holds` that a finger stays on it, if the browser does not. */
export function watchHolds(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let from: { x: number; y: number } | null = null
  let swallow = false
  const stop = () => { clearTimeout(timer); from = null }
  const down = (event: PointerEvent) => {
    stop()
    swallow = false
    const it = event.target instanceof Element ? event.target.closest('[data-holds]') : null
    if (event.pointerType !== 'touch' || !event.isPrimary || !it) return
    from = { x: event.clientX, y: event.clientY }
    timer = setTimeout(() => { swallow = true; it.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: event.clientX, clientY: event.clientY })) }, STAY)
  }
  const move = (event: PointerEvent) => { if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > 10) stop() }
  const told = (event: Event) => { if (event.isTrusted) stop() }
  /** Letting go is no press any more. */
  const click = (event: Event) => { if (!swallow || !event.isTrusted) return; swallow = false; event.preventDefault(); event.stopPropagation() }
  const all = [['pointerdown', down], ['pointermove', move], ['pointerup', stop], ['pointercancel', stop], ['contextmenu', told], ['click', click]] as const
  for (const [name, run] of all) addEventListener(name, run as EventListener, true)
  return () => { stop(); for (const [name, run] of all) removeEventListener(name, run as EventListener, true) }
}
