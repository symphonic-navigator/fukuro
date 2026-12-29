// The window around the page "difficulty": before a new game, and in the middle of one. The page itself: parts/difficulty.tsx, or that of the game.
import type { Part } from '@fukuro/game'
import { Frame, Heading } from '@fukuro/ui'
import { useEffect, useRef } from 'react'
import DIFFICULTY from '../parts/difficulty.tsx'
import type { Leveling } from '../game/leveling.ts'
import type { Studio } from '../studio.ts'
import { PartPage } from './PartPage.tsx'
import { Gui } from './World.tsx'
import './levels.css'

export function LevelsWindow({ studio, page }: { studio: Studio; page: Leveling }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current!.showModal(); ref.current!.focus({ preventScroll: true }) }, [])
  const own = studio.parts.find((it) => it.id === 'difficulty')
  const usual = <PartPage studio={studio} id="" part={DIFFICULTY as unknown as Part} />
  const running = page.choosing.taken !== null
  return (
    <Gui studio={studio}>
      <dialog ref={ref} tabIndex={-1} className="g-menu" data-kind="page" data-page="levels" data-ui-window="difficulty" aria-label="Difficulty"
        onCancel={(event) => { if (event.target !== ref.current) return; event.preventDefault(); page.leave() }}
        onClose={(event) => { if (event.target === ref.current && ref.current?.isConnected) ref.current.showModal() }}>
        <Frame kind="big" className="g-window">
          <button type="button" tabIndex={-1} className="g-shut" data-ui-skip aria-label="Back" title="Back (Esc)" onClick={() => page.leave()}>×</button>
          <Heading sub={running ? 'Change it whenever you like. It counts at once.' : 'For the game that begins now.'}>Difficulty</Heading>
          {own ? <PartPage studio={studio} id="" part={own} instead={usual} /> : usual}
        </Frame>
      </dialog>
    </Gui>
  )
}
