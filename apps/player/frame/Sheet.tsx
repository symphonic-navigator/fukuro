// One page of the menus: always on top, one step back with Escape, and arrow keys walk through its buttons.
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { PadBar } from '../../studio/src/ui/PadBar.tsx'
import type { Studio } from '../../studio/src/studio.ts'

const WALKABLE = 'button:not(:disabled), select, input, summary'
export function Sheet({ studio, name, title, onBack, children, kind = 'page' }: { studio: Studio; name: string; title?: string; onBack: (() => void) | null; children: ReactNode; kind?: 'title' | 'menu' | 'page' }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const it = ref.current!
    it.showModal()
    ;(it.querySelector<HTMLElement>('[data-first]') ?? it.querySelector<HTMLElement>(WALKABLE))?.focus({ preventScroll: true })
  }, [])
  const walk = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    const on = event.target as HTMLElement
    if (!step || /^(SELECT|TEXTAREA)$/.test(on.tagName) || (on.tagName === 'INPUT' && (on as HTMLInputElement).type === 'range')) return
    const all = [...ref.current!.querySelectorAll<HTMLElement>(WALKABLE)].filter((it) => it.checkVisibility())
    all[(all.indexOf(on) + step + all.length) % all.length]?.focus()
    event.preventDefault()
  }
  return (
    <dialog ref={ref} className={`sheet sheet-${kind} ${kind === 'title' ? '' : 'panel'}`} aria-label={title ?? name} data-page={name} onKeyDown={walk}
      onCancel={(event) => { if (event.target !== ref.current) return; event.preventDefault(); onBack?.() }}
      // Browsers close it by force when Escape comes twice in a row. Whether it stays open is not for them to say.
      onClose={(event) => { if (event.target === ref.current && ref.current?.isConnected) ref.current.showModal() }}>
      {title && <header><h2 className="title">{title}</h2>{onBack && <button className="btn" onClick={onBack}>Back</button>}</header>}
      {children}
      <footer><PadBar studio={studio} /></footer>
    </dialog>
  )
}
