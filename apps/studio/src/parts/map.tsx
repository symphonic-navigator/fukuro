/** @jsxImportSource @fukuro/game */
// The player's map: the scene from above, with everything one knows of, the places where the quests go on, and the player's own waypoints.
// Where there is room, the journal stands beside it, and the quest that is read shows on the land. Notes the party has found are read there too.
import { definePart, type MapMark } from '@fukuro/game'
import { Cap, Face, Float, Frame, Glyph, Land, NoteList, NoteText, Page, Plank, QuestList, QuestStory, useHand, type GlyphName } from '@fukuro/game/ui'

const sign = (it: MapMark) => <>
  {it.leads && it.hero ? <Face id={it.hero} /> : it.kind === 'goal' ? <Float /> : it.glyph ? <b><Glyph name={it.glyph as GlyphName} size={17} /></b> : <i />}
  <span>{it.name}</span>
</>

export default definePart({
  id: 'map',
  doc: 'The land from above, with everything one knows of, and the journal beside it.',
  beside: 'journal',
  show({ data: { name, floors, floor, marks, picked, spot, feet, then, pinned, journal }, orders, chosen, choose }) {
    const hand = useHand()
    const quest = picked?.quest
    const followed = quest ? quest.followed : picked?.followed ?? false
    const read = journal && (journal.quests.find((q) => q.id === chosen) ?? journal.quests.find((q) => q.id === journal.following) ?? journal.quests[0])
    const note = journal && (journal.notes.find((it) => it.id === chosen) ?? (read ? undefined : journal.notes[0]))
    const shown = note ?? read
    return (
      <Page name="map" className="player-map" data-both={journal ? '' : undefined}>
        {journal && <div className="g-quests">
          {shown ? <>
            {hand !== 'mouse' && <span className="g-way-in"><Cap name="left" />Quests</span>}
            <QuestList quests={journal.quests} shown={shown.id} following={journal.following} read={(id) => { if (id === shown.id) return; choose(id); orders.journal.show(id) }} follow={orders.journal.follow}><NoteList notes={journal.notes} shown={shown.id} read={choose} /></QuestList>
            {note ? <article key={note.id} className="g-reading" data-ui-scroll><NoteText note={note} read={orders.journal.read} /></article> : read && <article key={read.id} className="g-reading" data-ui-scroll data-status={read.status}><QuestStory quest={read} quests={journal.quests} />{read.status === 'active' && !read.placed && <p className="g-soft">Nobody knows where this goes on.</p>}</article>}
          </> : <p className="g-none">Nothing yet. Talk to people.</p>}
        </div>}
        <div className="g-land">
          <Land marks={marks} sign={sign} />
          <header className="g-map-head">
            <h2>{name}</h2>
            {floors.length > 1 && <nav role="tablist" aria-label="Floors">{floors.map((it, i) => <button key={it} type="button" className="btn" role="tab" aria-selected={i === floor} onClick={() => orders.turnTo(i)}>{it}</button>)}</nav>}
          </header>
          <Frame kind="small" className="g-map-note" aria-live="polite">
            <h3>{picked?.name ?? (spot ? 'Here' : name)}</h3>
            {quest ? <p className="g-wanted"><Float on={quest.followed} /><span><b>{quest.name}</b><br />{picked.words}</span></p> : picked?.words ? <p>{picked.words}</p> : !spot && <p>Pick a place to go there, or to set a waypoint.</p>}
            {feet !== null && <p className="g-soft">{feet} feet from here</p>}
            <div data-ui-skip className="g-map-deeds">
              {(picked || spot) && <Plank title="Enter, or a double click" onClick={() => orders.walk()}>{then ? `Go and ${then}` : 'Walk there'}</Plank>}
              {(quest || picked?.kind === 'pin') && <button type="button" className="btn" aria-pressed={followed} title="A small needle shows the way" onClick={() => orders.follow()}>{followed ? 'Stop following' : 'Follow'}</button>}
              {(picked || spot) && <button type="button" className="btn" title="The right mouse button on the map does it too" onClick={() => orders.pin()}><Glyph name="pin" size={16} />{pinned ? 'Remove waypoint' : 'Waypoint'}</button>}
            </div>
          </Frame>
        </div>
      </Page>
    )
  },
})
