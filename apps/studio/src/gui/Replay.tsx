// Looking back at a fight: the words over its film, and the window around the page "replay". What runs when: game/replay.ts. The page itself: parts/replay.tsx, or that of the game.
import type { Part } from '@fukuro/game'
import { Cap, Frame, Glyph, toUi, uiHeight, uiWidth } from '@fukuro/ui'
import { useEffect, useRef } from 'react'
import type { Showing } from '../game/replay.ts'
import REPLAY from '../parts/replay.tsx'
import type { Studio } from '../studio.ts'
import { LOOK_BACK } from '../pad/view.ts'
import { Foot } from './parts.tsx'
import { PartPage } from './PartPage.tsx'
import './replay.css'

export function ReplayScreen({ studio }: { studio: Studio }) {
  const { recap: replay } = studio
  const { now, dark } = replay
  return (
    <div className="g-replay">
      {now?.at === 'film' && <Film studio={studio} film={now.film} />}
      {now?.at === 'page' && <ReplayWindow studio={studio} />}
      <div className="g-replay-dark" data-on={dark || undefined} />
    </div>
  )
}
/** After a smaller fight: a small sign at the edge that leads back to it. It asks nothing, goes by itself, and can be put away. */
export function LookBack({ studio }: { studio: Studio }) {
  const { recap: replay, pad } = studio
  if (!replay.offered) return null
  const byPad = pad.active && pad.hints.some((it) => it.words === LOOK_BACK)
  return (
    <div className="g-look-chip" data-ui-skip role="status" onPointerEnter={() => replay.rest(true)} onPointerLeave={() => replay.rest(false)}>
      <button type="button" tabIndex={-1} title="Who has done what, and the best moments again (Shift F)" onClick={() => replay.page()}><Glyph name="renew" size={16} />{LOOK_BACK}{byPad && <Cap name="y" type={pad.type} />}</button>
      <button type="button" tabIndex={-1} aria-label="Put it away" title="Put it away (Esc)" onClick={() => replay.decline()}>×</button>
    </div>
  )
}
function Film({ studio, film: { list, index, whole } }: { studio: Studio; film: Showing }) {
  const { recap: replay } = studio
  const moment = list[index]!
  useEffect(() => { studio.cover(0, 0, 0, 0) }, [studio])
  return (
    <div className="g-film" data-ui-window="film" role="group" aria-label="Looking back at the fight" onClick={() => replay.step(1)}>
      <p className="g-film-tag"><Glyph name="renew" size={18} />{whole ? 'The whole fight' : 'Looking back'}</p>
      <div className="g-film-words" key={moment.beat} data-great={moment.great || undefined} role="status"><small>Round {moment.round}</small><b>{moment.title}</b>{moment.sub && <span>{moment.sub}</span>}</div>
      {list.length > 1 && <nav aria-label="Moments" data-ui-skip onClick={(e) => e.stopPropagation()}>{list.map((it, i) => <button key={it.beat} type="button" tabIndex={-1} aria-label={`${it.title}, round ${it.round}`} title={it.title} aria-current={i === index || undefined} data-past={i < index || undefined} data-great={it.great || undefined} onClick={() => replay.jump(i)} />)}</nav>}
      <Foot studio={studio} />
    </div>
  )
}
function ReplayWindow({ studio }: { studio: Studio }) {
  const { recap: replay, desk } = studio
  const frame = useRef<HTMLDivElement>(null)
  const own = studio.parts.find((it) => it.id === 'replay')
  const page = (part: Part, instead?: React.ReactNode) => <PartPage studio={studio} id={desk!.selected ?? ''} part={part} instead={instead} />
  const usual = page(REPLAY as unknown as Part)
  // Whoever holds what the light is on stands there.
  const chosen = desk!.chosen
  useEffect(() => { desk!.choose(null) }, [desk])
  useEffect(() => {
    const who = replay.records.find((it) => it.id === chosen)?.who ?? replay.fight?.party.find((id) => id === chosen)
    if (who) replay.look(who)
  }, [chosen, replay])
  // The hero stands in the middle of what the window leaves free.
  useEffect(() => {
    const cover = () => {
      const box = frame.current!.getBoundingClientRect()
      if (uiWidth() < uiHeight()) studio.cover(0, 0, 0, Math.max(0, uiHeight() - toUi(box.top)))
      else studio.cover(toUi(box.right), 0, 0, 0)
    }
    cover()
    const watch = new ResizeObserver(cover)
    watch.observe(frame.current!)
    addEventListener('resize', cover)
    return () => { watch.disconnect(); removeEventListener('resize', cover) }
  }, [studio])
  return <div ref={frame} className="g-replay-window" role="dialog" aria-label="Looking back at the fight" data-ui-window="replay"><Frame kind="big">{own ? page(own, usual) : usual}</Frame></div>
}
