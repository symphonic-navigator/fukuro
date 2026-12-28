// A page of the book that is a part: of ours or of the game. It never sees the Studio, only what sheets.ts gives it.
import type { Part } from '@fukuro/game'
import { PageHosts, type PageHost } from '@fukuro/game/ui'
import { Safe } from '@fukuro/game/view'
import { Frame } from '@fukuro/ui'
import { useMemo, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { goTo } from '../game/book.ts'
import { lookOfKind } from '../game/looks.ts'
import { content, type Studio } from '../studio.ts'
import { personOf } from '../ui/people.tsx'
import { Snapshot } from '../ui/Snapshot.tsx'
import { triedOn } from './gear.ts'
import { Land } from './Land.tsx'
import { leanIn } from './look.ts'
import { Mirror } from './Mirror.tsx'
import { FaceOf, Foot } from './parts.tsx'
import { partyOf, sheetOf } from './sheets.ts'
import { Who } from './Who.tsx'

export function hostOf(studio: Studio): PageHost {
  return {
    face(id, framed) {
      const { shown } = studio.session!.snapshot
      if (!shown.creatures[id]) return null
      const face = <FaceOf studio={studio} person={personOf(shown, id)} />
      return framed ? <Frame kind="small" as="span" lean={leanIn(studio, id)}>{face}</Frame> : face
    },
    foot: () => <Foot studio={studio} plain />,
    who: (keep) => <Who studio={studio} keep={keep} />,
    figure: () => <Mirror studio={studio} id={studio.desk!.selected!} {...triedOn(studio)} />,
    lines: (at, about) => studio.backstage.lines(at, about),
    creature: (key) => <Snapshot key={key} plain className="g-beast-picture" wish={() => { const look = lookOfKind(content, studio.session!.snapshot.state, key); return look && { look, pixels: 288 } }} />,
    land: (props) => (studio.tale?.map ? <Land studio={studio} {...props} /> : null),
    above: (what) => createPortal(what, document.querySelector('.gui') ?? document.body),
    pad: studio.pad.type,
  }
}
/** `instead`: our page, if this one of the game breaks. */
export function PartPage({ studio, id, part, instead }: { studio: Studio; id: string; part: Part; instead?: ReactNode }) {
  // A new object each time: faces, lines and hints have to be asked again when the game has changed.
  const version = studio.version()
  const host = useMemo(() => hostOf(studio), [studio, version])
  const desk = studio.desk!
  const party = partyOf(studio)
  const { data, orders } = sheetOf(studio, part.id, party)
  const Show = part.show
  // The page of a mod breaks: then that of the game shows, and if that breaks too, ours.
  const under = part.below ? <PartPage studio={studio} id={id} part={part.below} instead={instead} /> : instead
  return (
    <PageHosts value={host}>
      <Safe name={`the part "${part.id}"`} calls={studio.backstage.calls} instead={under ?? <div className="g-page" data-page="broken"><section className="g-scroll"><p>This page has broken off. The game goes on without it.</p></section><Foot studio={studio} plain /></div>}>
        <Show data={data} orders={orders} game={studio.backstage.view()} party={party} selected={id} select={(to) => desk.select(to)} open={(page) => goTo(studio, page)} chosen={desk.chosen} choose={(key) => desk.choose(key)} change={studio.backstage.change} every={studio.backstage.every} />
      </Safe>
    </PageHosts>
  )
}
