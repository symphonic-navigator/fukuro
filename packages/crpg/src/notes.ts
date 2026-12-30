// Notes, letters and diaries: they never lie in the bag. What the party picks up of them goes into the journal, and can be read there from then on.
import { change, NOTES, type Content } from '@fukuro/rules'
import { belongsToParty } from './goods.ts'
import { hourOf } from './music.ts'
import type { StoryWorld } from './story.ts'

/** Something to read that the party has found. It stays in the journal, even if the paper itself is given away. */
export interface FoundNote {
  item: string
  /** The name of the scene it was found in. Null: nobody knows any more. */
  place: string | null
  /** The day of the game, counted from 1. */
  day: number | null
  read: boolean
}
const ROUND = 6

/** Takes everything that is a note out of the bag, and writes down what is new. `place`: where the party is. Null: it was found some time ago. The same world comes back if there is nothing to do. */
export function fileNotes(world: StoryWorld, content: Content, place: string | null): StoryWorld {
  const notes = Object.values(world.game.items).filter((item) => content.item(item.base).note && belongsToParty(world.game, item))
  const loose = notes.filter(({ where }) => where.at !== 'in' || where.container !== NOTES)
  const fresh = [...new Set(notes.map((item) => item.base))].filter((base) => !world.notes.some((it) => it.item === base))
  if (loose.length === 0 && fresh.length === 0) return world
  const game = loose.length === 0 ? world.game : change(world.game, content, (w) => { for (const { id } of loose) w.itemState(id).where = { at: 'in', container: NOTES }; w.touch() }).state
  const day = place === null ? null : hourOf(world.begins ?? 12, game.clock * ROUND).day
  return { ...world, game, notes: [...world.notes, ...fresh.map((item): FoundNote => ({ item, place, day, read: false }))] }
}
export function readNote(world: StoryWorld, item: string): StoryWorld {
  return world.notes.some((it) => it.item === item && !it.read) ? { ...world, notes: world.notes.map((it) => (it.item === item ? { ...it, read: true } : it)) } : world
}
/** What the journal shows: the newest place first, and in each of them the newest note. `held`: the party still has it. */
export function notesOf(world: StoryWorld, content: Content): (FoundNote & { name: string; text: string; held: boolean })[] {
  const held = new Set(Object.values(world.game.items).filter((item) => belongsToParty(world.game, item)).map((item) => item.base))
  // A mod that is not here any more may have brought one.
  const all = world.notes.filter((it) => content.has(it.item)).map((it) => ({ ...it, name: content.item(it.item).name, text: content.item(it.item).text ?? '', held: held.has(it.item) })).reverse()
  const places = [...new Set(all.map((it) => it.place))]
  return places.flatMap((place) => all.filter((it) => it.place === place))
}
