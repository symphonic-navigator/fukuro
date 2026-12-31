// The window around the page "ready", which gets the party ready, and the small sign on the road that says how it stands. The page itself: parts/ready.tsx, or that of the game.
import type { Part } from '@fukuro/game'
import { Cap, Frame, Key } from '@fukuro/ui'
import { useEffect } from 'react'
import { PART_NAMES } from '../game/preparing.ts'
import READY from '../parts/ready.tsx'
import type { Tale } from '../story/tale.ts'
import type { Studio } from '../studio.ts'
import { PartPage } from './PartPage.tsx'
import { wayOf } from './FirstHint.tsx'
import { missingOf, standOf } from './preparing.ts'

export function ReadyWindow({ studio, tale }: { studio: Studio; tale: Tale }) {
  const own = studio.parts.find((it) => it.id === 'ready')
  const page = (part: Part, instead?: React.ReactNode) => <PartPage studio={studio} id={studio.desk!.selected ?? ''} part={part} instead={instead} />
  const usual = page(READY as unknown as Part)
  return (
    <div className="g-veil g-ready-veil" onClick={(event) => { if (event.target === event.currentTarget) tale.ready.show(false) }}>
      <Frame kind="big" className="g-ready" role="alertdialog" aria-label="Get ready" data-ui-window="ready" data-ui-sure>{own ? page(own, usual) : usual}</Frame>
    </div>
  )
}
/** Seconds until what was not possible is read. */
const READ = 14
export function ReadyChip({ studio, tale }: { studio: Studio; tale: Tale }) {
  const { ready } = tale
  const { missed } = ready
  useEffect(() => {
    if (missed.length === 0) return
    const timer = setTimeout(() => ready.forgetMissed(), READ * 1000)
    return () => clearTimeout(timer)
  }, [missed, ready])
  if (!ready.useful) return null
  const { board, plan } = ready
  const way = wayOf(studio)
  return (
    <div className="g-ready-side" data-ui-skip>
      {missed.length > 0 && <div className="g-ready-missed" role="status"><b>Not possible</b><ul>{missingOf(board, missed).map((it, i) => <li key={i}><b>{it.name}</b> on {it.whom}: {it.why}.</li>)}</ul></div>}
      <button type="button" className="g-ready-chip" tabIndex={-1} title="Get ready (Space)" aria-label="Get ready" onClick={() => studio.desk!.preparing.open()}>
        <em>Get ready{way === 'pad' ? <span>Hold <Cap name="y" type={studio.pad.type} always /></span> : way === 'keys' && <Key>Space</Key>}</em>
        {(['day', 'fight'] as const).map((part) => { const { words, whole } = standOf(board, plan, part); return <span key={part}><i data-whole={whole || undefined} /><b>{PART_NAMES[part]}</b><small>{words}</small></span> })}
      </button>
    </div>
  )
}
