/** @jsxImportSource @fukuro/game */
// Who comes along, who stays at home, and the night. What is possible here is the choice of the scene.
import { definePart, type Pages } from '@fukuro/game'
import { Bar, Face, Glyph, Heading, Lines, Page, Plank, type GlyphName } from '@fukuro/game/ui'

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
type Somebody = Pages['camp']['data']['people'][number]

export default definePart({
  id: 'camp',
  doc: 'Who comes along, who stays at home, and the night.',
  show({ data: { people, noSwap, noRest, canVisit, visiting }, orders }) {
    const card = (p: Somebody) => {
      const why = noSwap !== null ? null : p.because
      const fixed = noSwap !== null || p.because !== null
      return (
        <button key={p.id} type="button" data-person={p.id} data-with={p.along || undefined} data-deed={fixed ? '' : p.along ? 'Send home' : 'Bring along'} aria-disabled={fixed || undefined} title={noSwap !== null ? `Nobody can change places now: ${noSwap}` : why ? upper(why) : `${p.along ? 'Send home' : 'Bring along'}: ${p.name}`} onClick={() => { if (noSwap === null) orders.swap(p.id) }}>
          <Face id={p.id} framed />
          <b>{p.name}</b>
          <Bar value={p.health} color={p.health > 0.5 ? undefined : p.health > 0.25 ? '#f0c35a' : '#ef6a55'} />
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
          <Plank data-ui-start data-deed="Sleep" data-ui-key="y" glyph="sleep" disabled={noRest !== null} onClick={() => orders.rest()}>Sleep</Plank>
          {canVisit && <Plank glyph="flame" data-ui-key="x" title="Everybody goes there, and can come back to this place" onClick={() => orders.visit(true)}>To the camp</Plank>}
          {visiting && <Plank glyph="way" data-ui-key="x" title="Back to where you came from" onClick={() => orders.visit(false)}>Go back</Plank>}
        </aside>
      </Page>
    )
  },
})
