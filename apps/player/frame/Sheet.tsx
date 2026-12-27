// One page of the menus: always on top, one step back with Escape or B. The light walks through it as through every window of the game.
import { Frame, Heading } from '@fukuro/ui'
import { useEffect, useRef, type ReactNode } from 'react'
import { Foot } from '../../studio/src/gui/parts.tsx'
import { Gui } from '../../studio/src/gui/World.tsx'
import type { Studio } from '../../studio/src/studio.ts'

/** `wide` is how many units the frame has at most. A page without `onBack` is one that nothing lies below. */
export function Sheet({ studio, name, title, onBack, children, wide = 27, kind = 'page' }: { studio: Studio; name: string; title?: string; onBack: (() => void) | null; children: ReactNode; wide?: number; kind?: 'title' | 'page' }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current!.showModal(); ref.current!.focus({ preventScroll: true }) }, [])
  return (
    <Gui studio={studio}>
      <dialog ref={ref} tabIndex={-1} className="g-menu" data-kind={kind} data-page={name} data-ui-window={name} data-ui-root={onBack ? undefined : ''} aria-label={title ?? name}
        onCancel={(event) => { if (event.target !== ref.current) return; event.preventDefault(); onBack?.() }}
        // Browsers close it by force when Escape comes twice in a row. Whether it stays open is not for them to say.
        onClose={(event) => { if (event.target === ref.current && ref.current?.isConnected) ref.current.showModal() }}>
        {kind === 'title' ? <>{children}<Foot studio={studio} silent /></> : <Frame kind="big" className="g-menu-frame" style={{ '--w': wide } as React.CSSProperties}><Heading>{title}</Heading>{children}<Foot studio={studio} plain /></Frame>}
      </dialog>
    </Gui>
  )
}
