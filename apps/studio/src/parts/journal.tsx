/** @jsxImportSource @fukuro/game */
// What the player knows of quests, and what the party has found to read, if it has a page of its own: on a small screen, in a fight, or if the game wants it so.
// Otherwise it stands beside the map: map.tsx.
// To follow a quest means: the needle at the feet of the leader and the float on the map point to where it goes on.
import { definePart } from '@fukuro/game'
import { Float, NoteList, NoteText, Page, Plank, QuestList, QuestStory, useHand } from '@fukuro/game/ui'

export default definePart({
  id: 'journal',
  doc: 'What the player knows of quests, which one they follow, and the notes and letters the party has found.',
  show({ data: { quests, notes, following, canShow }, orders, chosen, choose }) {
    const mouse = useHand() === 'mouse'
    const quest = quests.find((q) => q.id === chosen) ?? quests.find((q) => q.id === following) ?? quests[0]
    const note = notes.find((it) => it.id === chosen) ?? (quest ? undefined : notes[0])
    const shown = note ?? quest
    if (!shown) return <Page name="journal"><p className="g-none g-scroll">Nothing yet. Talk to people.</p></Page>
    const followed = following === shown.id
    return (
      <Page name="journal">
        <QuestList quests={quests} shown={shown.id} following={following} read={choose} follow={orders.follow}><NoteList notes={notes} shown={shown.id} read={choose} /></QuestList>
        {note ? <article key={note.id} className="g-reading" data-ui-scroll><NoteText note={note} read={orders.read} /></article> : quest && <article key={quest.id} className="g-reading" data-ui-scroll data-status={quest.status}>
          <QuestStory quest={quest} quests={quests} />
          {quest.status === 'active' && (
            <div className="to" data-ui-skip={!mouse || undefined}>
              <Plank aria-pressed={followed} title="A small needle at the feet of whoever goes first shows the way" onClick={() => orders.follow(followed ? null : quest.id)}><Float on={followed} />{followed ? 'Stop following' : 'Follow'}</Plank>
              {!quest.placed ? <span className="g-soft">Nobody knows where this goes on.</span> : canShow && <Plank glyph="map" data-ui-key="y" onClick={() => orders.show(quest.id)}>On the map</Plank>}
            </div>
          )}
        </article>}
      </Page>
    )
  },
})
