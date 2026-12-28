// Pictures a game puts in the place of our symbols and items, by the names ours have. Those of a look win over those for every look.
import { useSyncExternalStore } from 'react'
import { onScenery, scenery } from './skin/scenery.ts'
import type { LoadFile } from './skin/skins.ts'

export type PictureKind = 'symbols' | 'items'
export interface OwnPicture {
  load: LoadFile
  /** Only its shape counts, and it takes the color a symbol has at its place. */
  tinted: boolean
}
export interface Painted { src: string; tinted: boolean }
const EVERY = ''
const known = new Map<string, OwnPicture>()
const ready = new Map<string, Painted>()
const asked = new Map<string, Promise<void>>()
const heard = new Set<() => void>()
const keyOf = (look: string, kind: PictureKind, name: string): string => `${look}/${kind}/${name}`

/** `look`: null for every look. */
export function addPicture(look: string | null, kind: PictureKind, name: string, picture: OwnPicture): void { known.set(keyOf(look ?? EVERY, kind, name), picture) }
/** A game has brought a picture for every look under this name. Then it needs none of ours that looks alike. */
export const hasPicture = (kind: PictureKind, name: string): boolean => known.has(keyOf(EVERY, kind, name))

/** Gets those of a look and those for every look. One that cannot be shown leaves ours in its place. */
export async function fetchPictures(look: string, find: (address: string) => Promise<string>): Promise<void> {
  const mine = [...known].filter(([key]) => key.startsWith(`${look}/`) || key.startsWith(`${EVERY}/`))
  await Promise.all(mine.map(([key, { load, tinted }]) => {
    if (!asked.has(key)) asked.set(key, load().then(find).then((src) => { ready.set(key, { src, tinted }) }).catch((error: unknown) => { asked.delete(key); console.error(`The picture ${key} cannot be shown.`, error) }))
    return asked.get(key)
  }))
  for (const run of heard) run()
}
export const pictureNow = (kind: PictureKind, name: string): Painted | null => ready.get(keyOf(scenery().skin, kind, name)) ?? ready.get(keyOf(EVERY, kind, name)) ?? null
function listen(run: () => void): () => void {
  const quiet = onScenery(run)
  heard.add(run)
  return () => { quiet(); heard.delete(run) }
}
/** What a game shows there. Null: ours. */
export const usePicture = (kind: PictureKind, name: string): Painted | null => useSyncExternalStore(listen, () => pictureNow(kind, name), () => pictureNow(kind, name))
