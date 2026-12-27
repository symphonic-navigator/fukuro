// Who comes along, who stays at home, and the night. What is possible here is the choice of the scene.
import type { Companion } from '@fukuro/crpg'
import { Bar, Frame, Glyph, Heading, Plank } from '@fukuro/ui'
import type { Studio } from '../studio.ts'
import type { Tale } from '../story/tale.ts'
import { healthColor, personOf } from '../ui/people.tsx'
import { leanIn } from './look.ts'
import { FaceOf, Foot } from './parts.tsx'

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
export function CampPage({ studio }: { studio: Studio }) {
  const tale = studio.tale!
  const { roster, swapProblem, restProblem } = tale
  const away = roster.some((c) => c.as === 'reserve')
  const { shown } = studio.session!.snapshot
  const card = ({ id, as, because }: Companion) => {
    const p = personOf(shown, id)
    const along = as !== 'reserve'
    const why = swapProblem !== null ? null : because
    return (
      <button key={id} type="button" data-person={id} data-with={along || undefined} data-deed={swapProblem !== null || because !== null ? '' : along ? 'Send home' : 'Bring along'} aria-disabled={swapProblem !== null || because !== null || undefined} title={why ? upper(why) : `${along ? 'Send home' : 'Bring along'}: ${p.name}`} onClick={() => { if (swapProblem === null) tale.swap(id) }}>
        <Frame kind="small" as="span" lean={leanIn(studio, id)}><FaceOf studio={studio} person={p} /></Frame>
        <b>{p.name}</b>
        <Bar value={p.hp / Math.max(1, p.max)} color={p.hp / Math.max(1, p.max) > 0.5 ? undefined : healthColor(p.hp / Math.max(1, p.max))} />
        <span className="g-soft">{p.dead ? 'Dead' : `${p.hp} of ${p.max}`}{p.effects.filter((e) => e.harms).map((e, i) => <Glyph key={i} name={e.glyph} color={e.color} title={e.name} size={17} />)}</span>
        <em>{along ? 'Comes along' : 'Stays at home'}</em>
        {why && <small className="g-soft">{upper(why)}</small>}
      </button>
    )
  }
  return (
    <div className="g-page" data-page="camp">
      <section>
        <Heading sub={swapProblem !== null && away ? `Nobody can change places now: ${swapProblem}.` : 'A press on a face sends them home, or brings them along.'}>Who comes along?</Heading>
        <div className="g-people">{[...roster].sort((a, b) => Number(a.as === 'reserve') - Number(b.as === 'reserve')).map(card)}</div>
      </section>
      <aside className="g-rest">
        <Heading>The night</Heading>
        <p>{restProblem === null ? 'Eight hours of sleep. Wounds close, and spells come back.' : `No rest now: ${restProblem}.`}</p>
        <Plank data-ui-start data-deed="Sleep" data-ui-key="y" glyph="sleep" disabled={restProblem !== null} onClick={() => tale.rest()}>Sleep</Plank>
        {tale.mayVisit && <Plank glyph="flame" data-ui-key="x" title="Everybody goes there, and can come back to this place" onClick={() => tale.visit(true)}>To the camp</Plank>}
        {tale.visiting && <Plank glyph="way" data-ui-key="x" title="Back to where you came from" onClick={() => tale.visit(false)}>Go back</Plank>}
      </aside>
      <Foot studio={studio} plain />
    </div>
  )
}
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
