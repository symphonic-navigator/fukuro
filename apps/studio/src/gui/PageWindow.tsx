// The window around a page outside the book, which opens above all menus: the levels of difficulty, and the quality of the picture.
// The page itself is a part: ours, or that of the game.
import type { Part } from '@fukuro/game'
import { Frame, Heading } from '@fukuro/ui'
import { useEffect, useRef } from 'react'
import type { Studio } from '../studio.ts'
import { PartPage } from './PartPage.tsx'
import { Gui } from './World.tsx'
import './levels.css'

export function PageWindow({ studio, part, name, title, sub, leave }: { studio: Studio; part: Part; /** What the styles call it. */ name: string; title: string; sub: string; leave: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current!.showModal(); ref.current!.focus({ preventScroll: true }) }, [])
  const own = studio.parts.find((it) => it.id === part.id)
  const usual = <PartPage studio={studio} id="" part={part} />
  return (
    <Gui studio={studio}>
      <dialog ref={ref} tabIndex={-1} className="g-menu" data-kind="page" data-page={name} data-ui-window={part.id} aria-label={title}
        onCancel={(event) => { if (event.target !== ref.current) return; event.preventDefault(); leave() }}
        onClose={(event) => { if (event.target === ref.current && ref.current?.isConnected) ref.current.showModal() }}>
        <Frame kind="big" className="g-window">
          <button type="button" tabIndex={-1} className="g-shut" data-ui-skip aria-label="Back" title="Back (Esc)" onClick={leave}>×</button>
          <Heading sub={sub}>{title}</Heading>
          {own ? <PartPage studio={studio} id="" part={own} instead={usual} /> : usual}
        </Frame>
      </dialog>
    </Gui>
  )
}
