// What a player sets for themselves, once for every game. It is kept in the browser. The page for it: apps/player/frame/Options.tsx, and in the Studio ui/dialogs.tsx.
import { steeredBy } from '@fukuro/crpg'
import type { QualityChoice } from '@fukuro/render'
import { keySwaps, type KeySwaps } from '@fukuro/ui'
import { currentActor, type Content, type GameState } from '@fukuro/rules'
import type { OnBreak } from './game/score.ts'
import type { DiceShown } from './game/tray.ts'

export interface Settings {
  quality: QualityChoice
  /** Pictures a second at most. 0: as many as the screen shows. */
  limit: number
  /** Half as many pictures while a window or a conversation is open. */
  calm: boolean
  speed: number
  /** How much faster than everything else the turns go that somebody else plays: enemies, and heroes who play by themselves. */
  others: number
  /** How much faster than usual the party walks outside of fights. */
  haste: number
  showBlocked: boolean
  /** On the road: the names of all that can be used stay there. Otherwise only as long as somebody holds Alt. */
  showUses: boolean
  /** Small cards the first time something comes up. */
  hints: boolean
  /** While building a region: what lies beside it. */
  showAround: boolean
  showGrid: boolean
  /** Signs in a fight where friends help: flanking, skills of a team. */
  showTeam: boolean
  upscale: boolean
  showPace: boolean
  /** Voices, and all that is heard in the world. */
  volume: number
  /** Dice, and the sounds of the score. */
  dice: number
  /** How loud music is, compared to voices. */
  music: number
  showCamera: boolean
  follow: boolean
  /** Whose rolls are explained on the table. */
  rolls: DiceShown
  /** A look for the whole picture. Empty: what the scene says. "none": never one. */
  look: string
  /** How large the interface is. 1: as it was drawn. */
  size: number
  /** Keys the player has moved: what is pressed, and which letter that means. */
  keys: KeySwaps
  /** What the score does when a rope breaks. */
  onBreak: OnBreak
}
export const DEFAULTS: Settings = { quality: 'auto', limit: 0, calm: true, speed: 1, others: 1, haste: 2, showBlocked: false, showUses: false, hints: true, showAround: true, showGrid: true, showTeam: true, upscale: true, showPace: false, volume: 0.8, dice: 0.8, music: 0.5, showCamera: false, follow: true, rolls: 'all', look: '', size: 1, keys: {}, onBreak: 'ask' }

/** What was kept, with whatever has been added since. Whoever kept one volume for voices and dice keeps it for both. */
export const settingsFrom = (kept: Partial<Settings>): Settings => ({ ...DEFAULTS, ...(kept.volume === undefined ? {} : { dice: kept.volume }), ...kept, keys: keySwaps(kept.keys) })

/** How fast everything goes right now. Turns that nobody steers by hand may have a speed of their own. */
export function paceOf({ speed, others }: Pick<Settings, 'speed' | 'others'>, state: GameState | undefined, content: Content): number {
  if (others === 1 || !state?.encounter || state.encounter.winner !== null) return speed
  const acting = currentActor(state.encounter)
  return acting !== null && steeredBy(state, content, acting) !== 'player' ? speed * others : speed
}
