// What a player sets for themselves, once for every game. It is kept in the browser. The page for it: apps/player/frame/Options.tsx, and in the Studio ui/dialogs.tsx.
import { BEATS_PER_ROUND, PACE, steeredBy } from '@fukuro/crpg'
import { ownQualityFrom, type Criticals, type Follow, type Level, type OwnQuality, type QualityChoice } from '@fukuro/render'
import { keySwaps, type KeySwaps } from '@fukuro/ui'
import { currentActor, type Content, type GameState } from '@fukuro/rules'
import type { Confirms } from './game/commander.ts'
import type { OvertureLook } from './game/overture.ts'
import type { ReplayWish } from './game/replay.ts'
import type { OnBreak } from './game/score.ts'
import type { DiceShown } from './game/tray.ts'
import type { LightningLook } from './game/weather.ts'

/** What the picture is drawn with: a level, the automatic one, or the player's own. */
export type QualityName = Level | 'auto' | 'own'
/** Pictures a second at most. */
export const LIMITS = [{ value: '0', label: 'As many as the screen shows' }, { value: '60', label: '60 a second' }, { value: '30', label: '30 a second, quiet and cool' }]
/** The small map in the corner: it turns with the camera, or north is always up. */
export type MinimapWay = 'view' | 'north' | 'off'
export const MINIMAPS: readonly (readonly [MinimapWay, string])[] = [['view', 'Turns with the view'], ['north', 'North is up'], ['off', 'None']]
export interface Settings {
  quality: QualityName
  /** The player's own quality. It is kept while another one is used. */
  ownQuality: OwnQuality | null
  /** Pictures a second at most. 0: as many as the screen shows. */
  limit: number
  /** Half as many pictures while a window or a conversation is open. */
  calm: boolean
  speed: number
  /** How much faster than everything else the turns go that somebody else plays: enemies, and heroes who play by themselves. */
  others: number
  /** How much faster than usual the party walks outside of fights. */
  haste: number
  /** How much faster than usual everybody moves in a fight, counted as `haste` is. `same`: as the party walks outside. */
  battle: number | 'same'
  /** Time stops when enemies come in sight who know nothing yet, in games that have it. */
  stops: boolean
  /** How the beginning of a fight is shown. */
  opening: OvertureLook
  showBlocked: boolean
  /** On the road: the names of all that can be used stay there. Otherwise only as long as somebody holds Alt. */
  showUses: boolean
  /** Small cards the first time something comes up. */
  hints: boolean
  minimap: MinimapWay
  /** While building a region: what lies beside it. */
  showAround: boolean
  showGrid: boolean
  /** Signs in a fight where friends help: flanking, skills of a team. */
  showTeam: boolean
  /** When a walk in a fight wants a second press. */
  confirms: Confirms
  upscale: boolean
  /** Several pictures add up to one that holds still. */
  steady: boolean
  showPace: boolean
  /** Voices, and how loud everything is together: music, steps and fights go by it. The dice alone do not. */
  volume: number
  /** Dice, and the sounds of the score. */
  dice: number
  /** How loud music is, compared to voices. */
  music: number
  /** What is left of the music during a conversation, as a share of its loudness. */
  talk: number
  /** Music and what never stops around step back while somebody speaks. How far is the business of the game: sounds/mix.yaml. */
  ducking: boolean
  /** How loud steps, blows and weather are, compared to voices. */
  effects: number
  showCamera: boolean
  /** Whom the camera goes along with in a fight. */
  follow: Follow
  /** How critical hits are shown. */
  criticals: Criticals
  /** Whether a won fight is shown again. Only where the game has it. */
  replay: ReplayWish
  /** Whose rolls are explained on the table. */
  rolls: DiceShown
  /** A look for the whole picture. Empty: what the scene says. "none": never one. */
  look: string
  /** How lightning looks. */
  lightning: LightningLook
  /** How large the interface is. 1: as it was drawn. */
  size: number
  /** Keys the player has moved: what is pressed, and which letter that means. */
  keys: KeySwaps
  /** What the score does when a rope breaks. */
  onBreak: OnBreak
  /** After a score has been played, whoever took part ends their turn. */
  endTurns: boolean
}
/** Whoever has asked their system for less motion begins with the soft one. */
const gentle = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
export const LIGHTNINGS: readonly (readonly [LightningLook, string])[] = [['full', 'With flicker'], ['soft', 'A soft glow'], ['off', 'None']]
export const FOLLOWS: readonly (readonly [Follow, string])[] = [['target', 'Whoever acts, and their target'], ['actor', 'Whoever acts'], ['mine', 'Only my heroes'], ['never', 'Never']]
export const CRITICALS: readonly (readonly [Criticals, string])[] = [['short', 'Slow motion, short'], ['great', 'Slow motion, all around'], ['none', 'Like every blow']]
export const REPLAYS: readonly (readonly [ReplayWish, string])[] = [['game', 'As the game has it'], ['always', 'After every one'], ['asked', 'Only when I ask'], ['never', 'Never']]
export const CONFIRMS: readonly (readonly [Confirms, string])[] = [['always', 'Always'], ['auto', 'Auto'], ['off', 'Off']]
/** It was yes or no once. */
const followFrom = (kept: unknown): Follow => (kept === false ? 'never' : FOLLOWS.find(([way]) => way === kept)?.[0] ?? DEFAULTS.follow)
export const DEFAULTS: Settings = { quality: 'auto', ownQuality: null, limit: 0, calm: true, speed: 1, others: 1, haste: 2, battle: 'same', stops: true, opening: 'full', showBlocked: false, showUses: false, hints: true, minimap: 'view', showAround: true, showGrid: true, showTeam: true, confirms: 'auto', upscale: true, steady: false, showPace: false, volume: 0.8, dice: 0.8, music: 0.5, talk: 0.3, ducking: true, effects: 0.7, showCamera: false, follow: gentle ? 'actor' : 'target', criticals: gentle ? 'none' : 'short', replay: gentle ? 'asked' : 'game', rolls: 'all', look: '', lightning: gentle ? 'soft' : 'full', size: 1, keys: {}, onBreak: 'ask', endTurns: false }

/** What was kept, with whatever has been added since. Whoever kept one volume for voices and dice keeps it for both. */
export function settingsFrom(kept: Partial<Omit<Settings, 'follow'>> & { follow?: Follow | boolean }): Settings {
  const ownQuality = ownQualityFrom(kept.ownQuality)
  const all = { ...DEFAULTS, ...(kept.volume === undefined ? {} : { dice: kept.volume }), ...kept, keys: keySwaps(kept.keys), follow: followFrom(kept.follow), ownQuality, confirms: CONFIRMS.find(([it]) => it === kept.confirms)?.[0] ?? DEFAULTS.confirms }
  return all.quality === 'own' && !ownQuality ? { ...all, quality: DEFAULTS.quality } : all
}
/** For the stage. */
export const choiceOf = ({ quality, ownQuality }: Pick<Settings, 'quality' | 'ownQuality'>): QualityChoice => (quality === 'own' ? ownQuality ?? 'auto' : quality)
/** The defaults again. What the player has put together with care stays: their keys, and their own quality. */
export const afresh = ({ keys, ownQuality }: Settings): Settings => ({ ...DEFAULTS, keys, ownQuality })

/** What to choose from for outside of fights, and for fights, where some like to look at every step. */
export const HASTES = [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3]
export const BATTLES: readonly (readonly [Settings['battle'], string])[] = [['same', 'As outside of fights'], ...[0.5, 0.75, ...HASTES].map((n) => [n, `${Math.round(n * 100)} %`] as const)]
/** Squares a second in a fight, at ordinary speed. A round has six seconds. */
export const marchOf = ({ haste, battle }: Pick<Settings, 'haste' | 'battle'>): number => (battle === 'same' ? haste : battle) * PACE * (BEATS_PER_ROUND / 6)

/** How fast everything goes right now. Turns that nobody steers by hand may have a speed of their own. */
export function paceOf({ speed, others }: Pick<Settings, 'speed' | 'others'>, state: GameState | undefined, content: Content): number {
  if (others === 1 || !state?.encounter || state.encounter.winner !== null) return speed
  const acting = currentActor(state.encounter)
  return acting !== null && steeredBy(state, content, acting) !== 'player' ? speed * others : speed
}
