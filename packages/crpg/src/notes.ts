// Notes, letters and diaries: they never lie in the bag. What the party picks up of them goes into the library, and can be read there from then on.
import { change, NOTES, type Content } from '@fukuro/rules'
import { belongsToParty } from './goods.ts'
import { hourOf } from './music.ts'
import type { StoryWorld } from './story.ts'

/** Something to read that the party has found. It stays in the library, even if the paper itself is given away. */
export interface FoundNote {
  item: string
  /** The name of the scene it was found in. Null: nobody knows any more. */
  place: string | null
  /** The day of the game, counted from 1. */
  day: number | null
  /** The act of the story it was found in. Null, or missing in an older save: the first one. */
  act?: string | null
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
  return { ...world, game, notes: [...world.notes, ...fresh.map((item): FoundNote => ({ item, place, day, act: world.act, read: false }))] }
}
export function readNote(world: StoryWorld, item: string): StoryWorld {
  return world.notes.some((it) => it.item === item && !it.read) ? { ...world, notes: world.notes.map((it) => (it.item === item ? { ...it, read: true } : it)) } : world
}
export type NoteToRead = FoundNote & { name: string; text: string; /** The party still has it. */ held: boolean }
/** Everything there is to read: the newest place first, and in each of them the newest note. */
export function notesOf(world: StoryWorld, content: Content): NoteToRead[] {
  const held = new Set(Object.values(world.game.items).filter((item) => belongsToParty(world.game, item)).map((item) => item.base))
  // A mod that is not here any more may have brought one.
  const all = world.notes.filter((it) => content.has(it.item)).map((it) => ({ ...it, name: content.item(it.item).name, text: content.item(it.item).text ?? '', held: held.has(it.item) })).reverse()
  const places = [...new Set(all.map((it) => it.place))]
  return places.flatMap((place) => all.filter((it) => it.place === place))
}
/** The library: what was found in each act of the story, the newest act first. Acts without a document are left out. `acts`: the setting of the game. Without any it is one list without a name. */
export function libraryOf(world: StoryWorld, content: Content, acts: Readonly<Record<string, string>>): { id: string | null; name: string | null; notes: NoteToRead[] }[] {
  const ids = Object.keys(acts)
  // An act that the game does not have any more counts as the first one.
  const actOf = ({ act }: FoundNote): string | null => (act != null && ids.includes(act) ? act : ids[0] ?? null)
  const all = notesOf(world, content)
  return (ids.length === 0 ? [null] : ids.toReversed()).map((id) => ({ id, name: id === null ? null : acts[id]!, notes: all.filter((it) => actOf(it) === id) })).filter((it) => it.notes.length > 0)
}
