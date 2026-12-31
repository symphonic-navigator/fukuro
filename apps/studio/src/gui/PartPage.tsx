// A page of the book that is a part: of ours or of the game. It never sees the Studio, only what sheets.ts gives it.
import type { Part } from '@fukuro/game'
import { PageHosts, type PageHost } from '@fukuro/game/ui'
import { Safe } from '@fukuro/game/view'
import { Frame } from '@fukuro/ui'
import { useMemo, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { goTo, isFramed, jump } from '../game/book.ts'
import { lookOfKind } from '../game/looks.ts'
import { content, type Studio } from '../studio.ts'
import { Lean } from '../ui/parts.tsx'
import { personOf } from '../ui/people.tsx'
import { Snapshot } from '../ui/Snapshot.tsx'
import { CoatedDie } from '../ui/Dice.tsx'
import { triedOn } from './gear.ts'
import { Land } from './Land.tsx'
import { LandAround } from './LandAround.tsx'
import { leanIn } from './look.ts'
import { Mirror } from './Mirror.tsx'
import { SpeakingFace } from './SpeakingFace.tsx'
import { FaceOf, Foot } from './parts.tsx'
import { partyOf, sheetOf } from './sheets.ts'
import { handOf } from './talk.ts'
import { Who } from './Who.tsx'

/** The creatures one sees now. Before a game begins they are those of the scene behind it. */
const shownBy = (studio: Studio) => (studio.mode === 'play' && studio.session ? studio.session.snapshot.shown : studio.shownWith().state)

export function hostOf(studio: Studio): PageHost {
  return {
    face(id, framed, whole, inside) {
      const shown = shownBy(studio)
      if (!shown.creatures[id]) return null
      const face = <FaceOf studio={studio} person={personOf(shown, id)} whole={whole} />
      return framed ? <Frame kind="small" as="span" lean={leanIn(studio, id)}>{face}{inside}</Frame> : <>{face}{inside}</>
    },
    speaker(id) {
      const shown = shownBy(studio)
      return shown.creatures[id] ? <Frame kind="small" as="span" lean={leanIn(studio, id)}><SpeakingFace key={id} studio={studio} person={personOf(shown, id)} /></Frame> : null
    },
    foot: () => <Foot studio={studio} plain />,
    belt: () => null,
    who: (keep) => (isFramed(studio) ? null : <Who studio={studio} keep={keep} />),
    figure: () => <Mirror studio={studio} id={studio.desk!.selected!} {...triedOn(studio)} />,
    leaning: (of) => <Lean {...of} />,
    die(answer) {
      const { tale } = studio
      const option = tale?.talk?.view.options.find((it) => it.id === answer)
      const hand = option && handOf(tale!, option)
      const coats = option && hand ? tale!.coatsOf(option, hand) : null
      return coats && <CoatedDie coats={coats} certain />
    },
    lines: (at, about) => studio.backstage.lines(at, about),
    creature: (key) => <Snapshot key={key} plain className="g-beast-picture" wish={() => { const look = lookOfKind(content, studio.shownWith().state, key); return look && { look, pixels: 288 } }} />,
    land: (props) => (studio.tale?.map ? <Land studio={studio} {...props} /> : null),
    landAround: (props) => (studio.tale ? <LandAround key={studio.tale.game.world.scene} studio={studio} {...props} /> : null),
    above: (what) => createPortal(what, document.querySelector('.gui') ?? document.body),
    pad: studio.pad.type,
  }
}
export interface PartPageProps {
  studio: Studio; id: string; part: Part
  /** Our page, if this one of the game breaks. */
  instead?: ReactNode
  /** What is chosen here, if it is not the business of the desk. */
  picked?: { chosen: string | null; choose(key: string | null): void }
  /** What the program draws only here. */
  host?: Partial<PageHost>
}
export function PartPage({ studio, id, part, instead, picked, host: more }: PartPageProps) {
  // A new object each time: faces, lines and hints have to be asked again when the game has changed.
  const version = studio.version()
  const host = useMemo(() => ({ ...hostOf(studio), ...more }), [studio, version, more])
  // The page of the levels also opens while nobody plays.
  const desk = studio.mode === 'play' ? studio.desk : null
  const party = desk ? partyOf(studio) : []
  const { data, orders } = sheetOf(studio, part.id, party)
  const Show = part.show
  // The page of a mod breaks: then that of the game shows, and if that breaks too, ours.
  const under = part.below ? <PartPage studio={studio} id={id} part={part.below} instead={instead} {...(picked ? { picked } : {})} {...(more ? { host: more } : {})} /> : instead
  return (
    <PageHosts value={host}>
      <Safe name={`the part "${part.id}"`} calls={studio.backstage.calls} instead={under ?? <div className="g-page" data-page="broken"><section className="g-scroll"><p>This page has broken off. The game goes on without it.</p></section><Foot studio={studio} plain /></div>}>
        <Show data={data} orders={orders} game={studio.backstage.view()} party={party} selected={id} select={(to) => desk?.select(to)} open={(page) => (page === null ? goTo(studio, null) : jump(studio, page))} chosen={picked ? picked.chosen : desk?.chosen ?? null} choose={picked?.choose ?? ((key) => desk?.choose(key))} change={studio.backstage.change} every={studio.backstage.every} />
      </Safe>
    </PageHosts>
  )
}
