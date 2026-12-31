// The morning after a night in the camp or by the road.
import { morningWords } from '@fukuro/crpg'
import { Frame, Heading, Plank } from '@fukuro/ui'
import type { Studio } from '../studio.ts'
import type { Tale } from '../story/tale.ts'
import { personOf } from '../ui/people.tsx'
import { FaceOf } from './parts.tsx'

/** The morning after: what everybody got back. The story goes on when somebody gets up. */
export function NightOver({ studio, tale }: { studio: Studio; tale: Tale }) {
  const { shown } = studio.session!.snapshot
  return (
    <div className="g-veil" role="dialog" aria-label="The night is over" data-night onClick={() => void tale.wake()}>
      <Frame kind="big" className="g-ask" data-pad="ending">
        {tale.raid ? <Heading sub="Somebody is here! What the sleep has given back so far">{tale.raid.hours === 1 ? 'One hour' : `${tale.raid.hours} hours`} later</Heading> : <Heading sub="What the night has given back">Eight hours later</Heading>}
        <ul className="g-text-list">
          {tale.night!.map((morning) => {
            const { id } = morning
            const p = personOf(shown, id)
            return <li key={id} className="g-own-face"><FaceOf studio={studio} person={p} /><span><b className="g-name">{p.name}</b><br />{morningWords(morning) || (p.dead ? 'Dead' : tale.raid ? 'Nothing yet' : 'Slept well')}</span></li>
          })}
        </ul>
        <div className="to"><Plank data-first>{tale.raid ? 'To arms' : 'Get up'}</Plank></div>
      </Frame>
    </div>
  )
}
