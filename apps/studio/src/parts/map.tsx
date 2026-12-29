/** @jsxImportSource @fukuro/game */
// The player's map: the scene from above, with everything one knows of, and the places where the quests go on.
import { definePart, type MapMark } from '@fukuro/game'
import { Face, Float, Frame, Glyph, Land, Page, Plank, type GlyphName } from '@fukuro/game/ui'

const sign = (it: MapMark) => <>
  {it.leads && it.hero ? <Face id={it.hero} /> : it.kind === 'goal' ? <Float /> : it.glyph ? <b><Glyph name={it.glyph as GlyphName} size={17} /></b> : <i />}
  <span>{it.name}</span>
</>

export default definePart({
  id: 'map',
  doc: 'The land from above, with everything one knows of.',
  show({ data: { name, floors, floor, marks, picked, spot, feet, then }, orders }) {
    const quest = picked?.quest
    return (
      <Page name="map" className="player-map">
        <Land marks={marks} sign={sign} />
        <header className="g-map-head">
          <h2>{name}</h2>
          {floors.length > 1 && <nav role="tablist" aria-label="Floors">{floors.map((it, i) => <button key={it} type="button" className="btn" role="tab" aria-selected={i === floor} onClick={() => orders.turnTo(i)}>{it}</button>)}</nav>}
        </header>
        <Frame kind="small" className="g-note" aria-live="polite">
          <h3>{picked?.name ?? (spot ? 'Here' : name)}</h3>
          {quest ? <p className="g-wanted"><Float on={quest.followed} /><span><b>{quest.name}</b><br />{picked.words}</span></p> : picked?.words ? <p>{picked.words}</p> : !spot && <p>Pick a place to go there.</p>}
          {feet !== null && <p className="g-soft">{feet} feet from here</p>}
          <div data-ui-skip className="g-map-deeds">
            {(picked || spot) && <Plank title="Enter, or a double click" onClick={() => orders.walk()}>{then ? `Go and ${then}` : 'Walk there'}</Plank>}
            {quest && <button type="button" className="btn" aria-pressed={quest.followed} title="A small needle shows the way" onClick={() => orders.follow()}>{quest.followed ? 'Stop following' : 'Follow'}</button>}
          </div>
        </Frame>
      </Page>
    )
  },
})
