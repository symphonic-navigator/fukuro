/** @jsxImportSource @fukuro/game */
// What the player knows of quests, if that has a page of its own: on a small screen, in a fight, or if the game wants it so.
// Otherwise it stands beside the map: map.tsx.
// To follow a quest means: the needle at the feet of the leader and the float on the map point to where it goes on.
import { definePart } from '@fukuro/game'
import { Float, Page, Plank, QuestList, QuestStory, useHand } from '@fukuro/game/ui'

export default definePart({
  id: 'journal',
  doc: 'What the player knows of quests, and which one they follow.',
  show({ data: { quests, following, canShow }, orders, chosen, choose }) {
    const mouse = useHand() === 'mouse'
    const shown = quests.find((q) => q.id === chosen) ?? quests.find((q) => q.id === following) ?? quests[0]
    if (!shown) return <Page name="journal"><p className="g-none g-scroll">Nothing yet. Talk to people.</p></Page>
    const followed = following === shown.id
    return (
      <Page name="journal">
        <QuestList quests={quests} shown={shown.id} following={following} read={choose} follow={orders.follow} />
        <article key={shown.id} className="g-reading" data-ui-scroll data-status={shown.status}>
          <QuestStory quest={shown} quests={quests} />
          {shown.status === 'active' && (
            <div className="to" data-ui-skip={!mouse || undefined}>
              <Plank aria-pressed={followed} title="A small needle at the feet of whoever goes first shows the way" onClick={() => orders.follow(followed ? null : shown.id)}><Float on={followed} />{followed ? 'Stop following' : 'Follow'}</Plank>
              {!shown.placed ? <span className="g-soft">Nobody knows where this goes on.</span> : canShow && <Plank glyph="map" data-ui-key="y" onClick={() => orders.show(shown.id)}>On the map</Plank>}
            </div>
          )}
        </article>
      </Page>
    )
  },
})
