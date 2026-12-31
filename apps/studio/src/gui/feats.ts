// The page of feats: what the selected hero has learned, and what one of them does. Where it all comes from: game/learned.ts.
import type { Pages } from '@fukuro/game'
import { learnedOf } from '../game/learned.ts'
import type { Studio } from '../studio.ts'

export function featsOf({ desk: open, session }: Studio): Pages['feats'] {
  const desk = open!
  const { content, snapshot: { shown } } = session!
  const chapters = learnedOf(shown, content, desk.selected!)
  const all = chapters.flatMap((it) => it.list)
  return { data: { chapters: chapters.map(({ title, list }) => ({ title, feats: list })), about: all.find((it) => it.id === desk.chosen) ?? all[0] ?? null }, orders: {} }
}
