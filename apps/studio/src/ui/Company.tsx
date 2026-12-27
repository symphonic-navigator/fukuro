// Who comes along, who stays at home, and the night. What is possible here is the choice of the scene.
import type { Companion } from '@fukuro/crpg'
import { Glyph, Portrait } from '@fukuro/ui'
import type { Tale } from '../story/tale.ts'
import type { Studio } from '../studio.ts'
import { healthColor, personOf, pictureOf } from './people.tsx'
import './company.css'

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function CompanyWindow({ studio, tale }: { studio: Studio; tale: Tale }) {
  const { roster, swapProblem, restProblem } = tale
  const along = roster.filter((c) => c.as !== 'reserve')
  const home = roster.filter((c) => c.as === 'reserve')
  return (
    <div className="hero-window">
      <section className="ui-window company" role="dialog" aria-label="The company" data-ui-window="company">
        <header>
          <h2 className="flex-1">The company</h2>
          <button type="button" className="ui-close" onClick={() => tale.showCompany(false)} aria-label="Close" title="Close">×</button>
        </header>
        <div className="ui-window-body company-body">
          <Group studio={studio} tale={tale} title="Come along" people={along} quiet={swapProblem !== null} />
          {home.length > 0 && <Group studio={studio} tale={tale} title="Stay at home" people={home} quiet={swapProblem !== null} />}
          {swapProblem !== null && home.length > 0 && <p className="company-why">Nobody can change places now: {swapProblem}.</p>}
        </div>
        <footer className="company-foot">
          <p>{restProblem === null ? 'Eight hours of sleep. Wounds close, and spells come back.' : `No rest now: ${restProblem}.`}</p>
          {tale.mayVisit && <button type="button" className="btn" title="Everybody goes there, and can come back to this place" onClick={() => tale.visit(true)}>To the camp</button>}
          {tale.visiting && <button type="button" className="btn" title="Back to where you came from" onClick={() => tale.visit(false)}>Go back</button>}
          <button type="button" className="btn btn-main" data-ui-start disabled={restProblem !== null} onClick={() => tale.rest()}>Rest</button>
        </footer>
      </section>
    </div>
  )
}
function Group({ studio, tale, title, people, quiet }: { studio: Studio; tale: Tale; title: string; people: Companion[]; quiet: boolean }) {
  const { shown } = studio.session!.snapshot
  return (
    <section className="company-group" aria-label={title}>
      <h3>{title}</h3>
      <ul>
        {people.map(({ id, as, because }) => {
          const p = personOf(shown, id)
          return (
            <li key={id} data-person={id} data-away={as === 'reserve' || undefined}>
              <span className="company-face"><Portrait face={p.face} picture={pictureOf(studio, p)} name="" back={p.back} /></span>
              <span className="company-name"><b>{p.name}</b><small style={{ color: p.dead ? undefined : healthColor(p.hp / Math.max(1, p.max)) }}>{p.dead ? 'dead' : `${p.hp}/${p.max}`}{p.effects.filter((e) => e.harms).map((e, i) => <Glyph key={i} name={e.glyph} color={e.color} title={e.name} size={16} />)}</small></span>
              {!quiet && (because === null
                ? <button type="button" className="btn" aria-label={`${as === 'reserve' ? 'Bring along' : 'Send home'}: ${p.name}`} onClick={() => tale.swap(id)}>{as === 'reserve' ? 'Bring along' : 'Send home'}</button>
                : <small className="company-because">{upper(because)}</small>)}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
/** The morning after: what everybody got back. The story goes on when somebody gets up. */
export function NightOver({ studio, tale }: { studio: Studio; tale: Tale }) {
  const { shown } = studio.session!.snapshot
  return (
    <div className="night" role="dialog" aria-label="The night is over" onClick={() => void tale.wake()}>
      <div className="night-card" data-pad="ending">
        <Glyph name="sleep" size={44} color="#9db7e8" />
        <h2>Eight hours later</h2>
        <ul>
          {tale.night!.map(({ id, healed, gone, left, spells }) => {
            const p = personOf(shown, id)
            const lines = [healed > 0 ? `${healed} hit points` : '', spells ? 'spells' : '', gone.length > 0 ? `no longer ${gone.join(', ').toLowerCase()}` : '', left.length > 0 ? `still ${left.join(', ').toLowerCase()}` : ''].filter(Boolean)
            return <li key={id}><span className="company-face"><Portrait face={p.face} picture={pictureOf(studio, p)} name="" back={p.back} /></span><b>{p.name}</b><span>{lines.length > 0 ? upper(lines.join(', ')) : p.dead ? 'Dead' : 'Slept well'}</span></li>
          })}
        </ul>
        <button type="button" className="btn btn-main">Get up</button>
      </div>
    </div>
  )
}
