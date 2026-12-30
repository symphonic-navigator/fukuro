// The levels of difficulty: before a new game, and in the middle of one. The page itself: parts/difficulty.tsx, or that of the game.
import type { Part } from '@fukuro/game'
import DIFFICULTY from '../parts/difficulty.tsx'
import type { Leveling } from '../game/leveling.ts'
import type { Studio } from '../studio.ts'
import { PageWindow } from './PageWindow.tsx'

export const LevelsWindow = ({ studio, page }: { studio: Studio; page: Leveling }) => (
  <PageWindow studio={studio} part={DIFFICULTY as unknown as Part} name="levels" title="Difficulty" sub={page.choosing.taken !== null ? 'Change it whenever you like. It counts at once.' : 'For the game that begins now.'} leave={() => page.leave()} />
)
