// A game while it is played. The Studio and the finished game both draw it with this, so that nothing is seen in only one of them.
import { Glossaries } from '@fukuro/ui'
import { glossary, type Studio } from '../studio.ts'
import { Bark } from './Bark.tsx'
import { FirstHint } from './FirstHint.tsx'
import { Notes } from './Notes.tsx'
import { Fight } from './Fight.tsx'
import { Gui, Veil, World } from './World.tsx'

export function Playing({ studio }: { studio: Studio }) {
  const { tale } = studio
  return (
    <Glossaries value={glossary}>
    <Gui studio={studio}>
      {tale && !tale.fighting ? <World studio={studio} tale={tale} /> : <Fight studio={studio} />}
      <FirstHint studio={studio} />
      <Bark studio={studio} />
      <Veil studio={studio} />
      {/* A finished game has them above its menus as well. */}
      {!studio.leave && <Notes />}
    </Gui>
    </Glossaries>
  )
}
