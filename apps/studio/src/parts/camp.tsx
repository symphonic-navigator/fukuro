/** @jsxImportSource @fukuro/game */
// Who comes along, who stays at home, and the night. What is possible here is the choice of the scene.
import { definePart, type Pages } from '@fukuro/game'
import { Bar, Face, Glyph, healthColor, Heading, Lines, Page, Plank, type GlyphName } from '@fukuro/game/ui'

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
type Somebody = Pages['camp']['data']['people'][number]

export default definePart({
  id: 'camp',
  doc: 'Who comes along, who stays at home, and the night.',
  show({ data: { people, wanting, noSwap, noRest, tonight, canVisit, visiting }, orders }) {
    const card = (p: Somebody) => {
      const why = noSwap !== null ? null : p.because
      const fixed = noSwap !== null || p.because !== null
      return (
        <button key={p.id} type="button" data-person={p.id} data-with={p.along || undefined} data-deed={fixed ? '' : p.along ? 'Send home' : 'Bring along'} aria-disabled={fixed || undefined} title={noSwap !== null ? `Nobody can change places now: ${noSwap}` : why ? upper(why) : `${p.along ? 'Send home' : 'Bring along'}: ${p.name}`} onClick={() => { if (noSwap === null) orders.swap(p.id) }}>
          <Face id={p.id} framed>{wanting.some((w) => w.id === p.id) && <span className="g-wants"><Glyph name="speech" title="Has something to say" size={18} /></span>}</Face>
          <b>{p.name}</b>
          <Bar value={p.health} color={healthColor(p.health)} />
          <span className="g-soft">{p.dead ? 'Dead' : `${p.hp} of ${p.maxHp}`}{p.effects.filter((e) => e.harms).map((e, i) => <Glyph key={i} name={e.glyph as GlyphName} color={e.color} title={e.name} size={17} />)}</span>
          <Lines at="camp.person" about={p.id} />
          <em>{p.along ? 'Comes along' : 'Stays at home'}</em>
          {why && <small className="g-soft">{upper(why)}</small>}
        </button>
      )
    }
    return (
      <Page name="camp">
        <section>
          <Heading sub={noSwap !== null ? (people.some((p) => !p.along) ? `Nobody can change places now: ${noSwap}.` : 'Everybody comes along.') : 'A press on a face sends them home, or brings them along.'}>Who comes along?</Heading>
          <div className="g-people">{people.map(card)}</div>
        </section>
        <aside className="g-rest">
          <Heading>The night</Heading>
          <p>{noRest === null ? 'Eight hours of sleep. Wounds close, and spells come back.' : `No rest now: ${noRest}.`}</p>
          {tonight.length > 0 && <ul className="g-tonight">{tonight.map((it) => <li key={it.id}><b>{it.name}</b><span>{it.words}</span></li>)}</ul>}
          {wanting.length > 0 && (
            <ul className="g-wanting">
              {wanting.map((w) => (
                <li key={w.key}>
                  <button type="button" className="btn" data-wants={w.id} data-deed="Listen" disabled={!w.near} onClick={() => orders.talk(w.key)}><Glyph name="speech" size={18} />Talk to {w.name}</button>
                  <small className="g-soft">{!w.near ? 'Too far away from here' : noRest !== null || w.plays === null ? 'Has something to say' : w.plays === 'evening' ? 'Speaks up before you sleep' : 'Speaks up in the morning'}</small>
                </li>
              ))}
            </ul>
          )}
          <Plank data-ui-start data-deed="Sleep" data-ui-key="y" glyph="sleep" disabled={noRest !== null} onClick={() => orders.rest()}>Sleep</Plank>
          {canVisit && <Plank glyph="flame" data-ui-key="x" title="Everybody goes there, and can come back to this place" onClick={() => orders.visit(true)}>To the camp</Plank>}
          {visiting && <Plank glyph="way" data-ui-key="x" title="Back to where you came from" onClick={() => orders.visit(false)}>Go back</Plank>}
        </aside>
      </Page>
    )
  },
})
