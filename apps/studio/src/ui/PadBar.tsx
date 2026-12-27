// What the buttons of the controller do right now, while a scene is being edited. The screens of the game have their own line.
import { HintLine } from '@fukuro/ui'
import type { Studio } from '../studio.ts'

export function PadBar({ studio }: { studio: Studio }) {
  const { pad } = studio
  return pad.active ? <HintLine hints={pad.hints} type={pad.type} holding={pad.holding} words={pad.hud ? pad.words : null} /> : null
}
