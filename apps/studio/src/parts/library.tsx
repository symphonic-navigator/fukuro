/** @jsxImportSource @fukuro/game */
// What the party has found to read: letters, notes, diaries. They stand under the acts of the story, and there under the places where they lay.
import { definePart, type FoundNote, type Pages } from '@fukuro/game'
import { useState } from '@fukuro/game/react'
import { NoteList, NoteText, Page } from '@fukuro/game/ui'

type Props = { acts: Pages['library']['data']['acts']; read: Pages['library']['orders']['read']; chosen: string | null; choose: (key: string) => void }

function Library({ acts, read, chosen, choose }: Props) {
  const all = acts.flatMap((it) => it.documents)
  // The book opens at what nobody has read yet. That stays open, although it counts as read from then on.
  const [first] = useState(() => (all.find((it) => !it.read) ?? all[0])?.id)
  const shown: FoundNote | undefined = all.find((it) => it.id === (chosen ?? first)) ?? all[0]
  if (!shown) return <Page name="library"><p className="g-none g-scroll">Letters, notes and diaries you find will stand here.</p></Page>
  return (
    <Page name="library">
      <section className="g-list" aria-label="What you have found to read">
        {acts.map(({ id, name, documents }) => (
          <section key={id ?? ''} className="g-act" aria-label={name ?? undefined}>
            {name && <h2>{name}</h2>}
            <NoteList notes={documents} shown={shown.id} read={choose} places />
          </section>
        ))}
      </section>
      <article key={shown.id} className="g-reading" data-ui-scroll><NoteText note={shown} read={read} /></article>
    </Page>
  )
}
export default definePart({ id: 'library', doc: 'The letters, notes and diaries the party has found, by the acts of the story.', show: ({ data, orders, chosen, choose }) => <Library acts={data.acts} read={orders.read} chosen={chosen} choose={choose} /> })
