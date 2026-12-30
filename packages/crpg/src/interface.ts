// Which look the interface wears: the one the story has put on, or for now still that of the game.
import type { RunState } from './run.ts'
import type { Scene } from './scene.ts'
import type { StoryWorld } from './story.ts'

/** Whether one of the heroes who come along walks a mythic path. */
const mythic = ({ party, creatures }: StoryWorld['game']): boolean =>
  party.some((m) => m.as === 'active' && creatures[m.creature]?.progressions.some((p) => p.id.startsWith('path.') && p.level > 0))

/** The look the story has put on, as far as it shows here. Null: that of the game. What is held back is not forgotten. */
export function interfaceTold({ skin, game }: Pick<RunState, 'skin'> & Pick<StoryWorld, 'game'>, scene: Pick<Scene, 'interface-at-home'>, shows: 'everywhere' | 'at-home'): string | null {
  return shows === 'everywhere' || scene['interface-at-home'] === skin || mythic(game) ? skin : null
}
