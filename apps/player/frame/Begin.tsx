// Waits for the first press on the title: any button, any key, a click or a finger anywhere.
import { useEffect, useRef } from 'react'
import type { FirstPress } from './first-press.ts'

const ALONE = ['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock', 'F5', 'F11', 'F12']
const pressed = (): boolean => {
  try {
    return navigator.getGamepads().some((pad) => pad?.buttons.some((button) => button.pressed))
  } catch {
    // A page inside a frame may be denied the controllers.
    return false
  }
}
/** `name`: the name of the game, if nothing else on the screen says it. */
export function Begin({ first, name }: { first: FirstPress; name: string | null }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current!.showModal()
    // Before everybody else: this press is not for the title below.
    const key = (event: KeyboardEvent) => {
      if (ALONE.includes(event.key) || event.ctrlKey || event.altKey || event.metaKey) return
      event.preventDefault()
      event.stopImmediatePropagation()
      void first.press()
    }
    addEventListener('keydown', key, true)
    // Who still holds a button has not pressed one.
    let held = true
    let frame = requestAnimationFrame(function look() {
      const now = pressed()
      if (now && !held) void first.press()
      held = now
      frame = requestAnimationFrame(look)
    })
    return () => { removeEventListener('keydown', key, true); cancelAnimationFrame(frame) }
  }, [first])
  return (
    <dialog ref={ref} className="first-press" data-ui-window="first-press" data-ui-root="" aria-label="Press any button" onCancel={(event) => { event.preventDefault(); void first.press() }}>
      <button autoFocus onClick={() => void first.press()}>
        {name && <h1>{name}</h1>}
        <span>{matchMedia('(pointer: coarse)').matches ? 'Tap anywhere' : 'Press any button'}</span>
      </button>
    </dialog>
  )
}
