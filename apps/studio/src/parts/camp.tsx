/** @jsxImportSource @fukuro/game */
// Who comes along, who stays at home, and the night. What is possible here is the choice of the scene.
import { definePart, type Pages } from '@fukuro/game'
import { Bar, Face, Glyph, healthColor, Heading, Lines, Page, Plank, type GlyphName } from '@fukuro/game/ui'

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
type Somebody = Pages['camp']['data']['people'][number]

export default definePart({
  id: 'camp',
  doc: 'Who comes along, who stays at home, and the night.',
  show({ data: { people, wanting, noSwap, noRest, tonight, rations, place, canVisit, visiting }, orders }) {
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
    // Whoever eats something shows with it what the night brings. The others, such as animals, stay in the list below.
    const others = tonight.filter((it) => !rations?.people.some((p) => p.id === it.id))
    const hungry = rations ? rations.people.filter((p) => !p.eats).length : 0
    return (
      <Page name="camp">
        <section>
          <Heading sub={noSwap !== null ? (people.some((p) => !p.along) ? `Nobody can change places now: ${noSwap}.` : 'Everybody comes along.') : 'A press on a face sends them home, or brings them along.'}>Who comes along?</Heading>
          <div className="g-people">{people.map(card)}</div>
        </section>
        <aside className="g-rest">
          <Heading>The night</Heading>
          <p>{noRest === null ? 'Eight hours of sleep. Wounds close, and spells come back.' : `No rest now: ${noRest}.`}</p>
          {place.risk !== null && <p data-short={place.risk > 0 || undefined} className="g-risk"><Glyph name={place.risk > 0 ? 'sword' : 'done'} size={16} /><span><b>{place.risk > 0 ? `Risk of being attacked: ${Math.round(place.risk * 100)}%` : place.camp !== null ? 'You are safe here' : 'Nobody will come tonight'}</b>{place.risk > 0 && <small className="g-soft">If somebody comes, you get back as much as the hours you have slept are worth, and nobody eats.</small>}</span></p>}
          {place.supplies !== null && <p className="g-risk"><Glyph name="done" size={16} /><span><b>There is food here for everybody</b><small className="g-soft">{place.supplies === 'always' ? 'Yours stays in the bag.' : `Yours stays in the bag. It is enough for ${place.supplies === 1 ? 'one night' : `${place.supplies} nights`}.`}</small></span></p>}
          {place.boon && <p className="g-risk"><Glyph name="star" size={16} /><span><b>{place.boon.name}, for {place.boon.hours} hours</b><small className="g-soft">{place.boon.text}</small></span></p>}
          {rations && (
            <div className="g-rations">
              <p data-short={hungry > 0 || rations.have === 0 || undefined}><b>{rations.name}: {rations.have} left</b><small className="g-soft">{rations.have === 0 ? 'Nobody gets anything back from a night without food.' : 'Everybody eats one a night. Whoever goes without gets nothing back.'}</small></p>
              {rations.people.length > 0 && (
                <ul>{rations.people.map((p) => (
                  <li key={p.id}>
                    <button type="button" data-eats={p.eats || undefined} aria-pressed={p.eats} aria-disabled={rations.have === 0 || undefined} data-deed={rations.have === 0 ? '' : p.eats ? 'Go without' : 'Eat'} title={rations.have === 0 ? 'There is nothing to eat' : `${p.name} ${p.eats ? 'eats. Press to go without' : 'goes without. Press to eat'}`} onClick={() => { if (rations.have > 0) orders.feed(p.id) }}>
                      <i>{p.eats && <Glyph name="done" size={14} />}</i><b>{p.name}</b><span>{p.words || (p.eats ? 'Sleeps well' : 'Goes without')}</span>
                    </button>
                  </li>
                ))}</ul>
              )}
            </div>
          )}
          {others.length > 0 && <ul className="g-tonight">{others.map((it) => <li key={it.id}><b>{it.name}</b><span>{it.words}</span></li>)}</ul>}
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
