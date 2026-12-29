// Numbers of the story in words, where the game shows them. What players may know of them is decided in packages/story.
import type { StoryWorld as World } from '@fukuro/crpg'
import { signed } from '@fukuro/ui'
import type { Game, Move, ShowPlace, ShowWay, StateDef, Story } from '@fukuro/story'

/** How a state is shown at a place. Null: not at all. */
export const wayShown = (story: Pick<Story<World>, 'content'>, state: string, at: ShowPlace): ShowWay | null => { const it = story.content.find('state', state)?.show.find((s) => s.at === at); return it ? it.as ?? 'number' : null }
/** What it is called, and towards whom if that is not the player. */
export const topicOf = (def: StateDef, toward: string | null): string => `${def.name ?? def.id}${toward === null ? '' : ` for ${toward}`}`
/** "likes that", in the words of the game, or simply that it rises or falls. */
export const phraseOf = (def: StateDef, by: number, toward: string | null): { text: string; own: boolean } => {
  const own = toward === null ? (by > 0 ? def.rises : def.falls) : undefined
  return own === undefined ? { text: `${topicOf(def, toward)} ${by > 0 ? 'rises' : 'falls'}`, own: false } : { text: own, own: true }
}
interface Teller { story: Story<World>; creatureOf(character: string): string | null; nameOf(id: string): string; now: Game<World> }
export const namedBy = (tale: Teller, character: string): string => { const id = tale.creatureOf(character); return id === null ? tale.story.content.nameOf(character) : tale.nameOf(id) }
/** Towards whom, if that needs to be said. */
export const towardOf = (tale: Teller, toward: string | null): string | null => (toward === null || toward === tale.story.host.party(tale.now.world).main ? null : namedBy(tale, toward))

/** A message about it, for when nobody talks. Nothing, if the game only tells of steps and none was reached. */
export function toldOf(tale: Teller, move: Move): { title: string; text: string }[] {
  const { content } = tale.story
  const def = content.find('state', move.state)!
  const way = wayShown(tale.story, move.state, 'after-answer')
  const toward = towardOf(tale, move.toward)
  const title = move.of === null ? '' : namedBy(tale, move.of)
  const { step } = move
  if (way === 'step') return move.crossed && step ? [{ title, text: `${topicOf(def, toward)}: ${step}` }] : []
  if (way === 'reaction') { const { text } = phraseOf(def, move.by, toward); return [{ title, text: text.charAt(0).toUpperCase() + text.slice(1) }] }
  return [{ title, text: `${topicOf(def, toward)} ${signed(move.by)}${move.crossed && step ? `, ${step}` : ''}` }]
}

const people = new WeakMap<object, string[]>()
/** Whom the page about people is about: the companions, then everybody the player has moved, the latest first. Nobody, if the story shows none of it. */
export function knownTo(tale: Teller): string[] {
  const { story, now } = tale
  // Asked for every picture, and only another state of the story has another answer.
  const before = people.get(now)
  if (before) return before
  const { content, host } = story
  const shown = content.all('state').filter((def) => def.kind === 'number' && (def.owner === 'pair' || def.owner === 'character') && wayShown(story, def.id, 'page'))
  const { main, present, reserve } = host.party(now.world)
  // A hero whom the player has made has no opinions that anybody has written.
  const along = [...present, ...reserve].filter((id) => content.find('character', id))
  const moved = story.moves(now).filter((m) => shown.some((def) => def.id === m.state)).reverse().flatMap((m) => [m.of, m.toward])
  const found = shown.length === 0 ? [] : [...new Set([...along, ...moved])].filter((id): id is string => id !== null && id !== main)
  people.set(now, found)
  return found
}
