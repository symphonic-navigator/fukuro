// The morning after a night in the camp or by the road.
import { Frame, Heading, Plank } from '@fukuro/ui'
import type { Studio } from '../studio.ts'
import type { Tale } from '../story/tale.ts'
import { personOf } from '../ui/people.tsx'
import { FaceOf } from './parts.tsx'

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
/** The morning after: what everybody got back. The story goes on when somebody gets up. */
export function NightOver({ studio, tale }: { studio: Studio; tale: Tale }) {
  const { shown } = studio.session!.snapshot
  return (
    <div className="g-veil" role="dialog" aria-label="The night is over" data-night onClick={() => void tale.wake()}>
      <Frame kind="big" className="g-ask" data-pad="ending">
        <Heading sub="What the night has given back">Eight hours later</Heading>
        <ul className="g-text-list">
          {tale.night!.map(({ id, healed, gone, left, spells }) => {
            const p = personOf(shown, id)
            const lines = [healed > 0 ? `${healed} hit points` : '', spells ? 'spells' : '', gone.length > 0 ? `no longer ${gone.join(', ').toLowerCase()}` : '', left.length > 0 ? `still ${left.join(', ').toLowerCase()}` : ''].filter(Boolean)
            return <li key={id} className="g-own-face"><FaceOf studio={studio} person={p} /><span><b className="g-name">{p.name}</b><br />{lines.length > 0 ? upper(lines.join(', ')) : p.dead ? 'Dead' : 'Slept well'}</span></li>
          })}
        </ul>
        <div className="to"><Plank data-first>Get up</Plank></div>
      </Frame>
    </div>
  )
}
