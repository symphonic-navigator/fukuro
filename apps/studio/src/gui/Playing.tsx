// A game while it is played. The Studio and the finished game both draw it with this, so that nothing is seen in only one of them.
import { Glossaries } from '@fukuro/ui'
import type { Studio } from '../studio.ts'
import { DiceTray } from '../ui/Dice.tsx'
import { Bark } from './Bark.tsx'
import { FirstHint } from './FirstHint.tsx'
import { Notes } from './Notes.tsx'
import { Fight } from './Fight.tsx'
import { Gui, Sleeping, Veil, World } from './World.tsx'

export function Playing({ studio }: { studio: Studio }) {
  const { tale } = studio
  // Whoever is made, or learns anew in the middle of a game, has the whole screen.
  if (studio.making) return null
  return (
    <Glossaries value={studio.glossary}>
    <Gui studio={studio}>
      {/* One table for the fight and the road: with one for each, the dice of the last blow would fall again when the fight is over. */}
      {(!tale?.showing || tale.fighting) && <DiceTray studio={studio} />}
      {tale && !tale.fighting ? <World studio={studio} tale={tale} /> : <Fight studio={studio} />}
      <FirstHint studio={studio} />
      <Bark studio={studio} />
      <Sleeping studio={studio} />
      <Veil studio={studio} />
      {/* A finished game has them above its menus as well. */}
      {!studio.leave && <Notes />}
    </Gui>
    </Glossaries>
  )
}
