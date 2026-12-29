// One book for everything that is not the world itself. Which chapter is open is kept where it always was, by the story and by the desk; here is only the order
// of the chapters, when each of them is there, and how one gets from one to the next. To add one: docs/cookbook/add-a-hero-page.md.
import type { Control, GlyphName } from '@fukuro/ui'
import type { Part } from '@fukuro/game'
import { isBehind } from './desk.ts'
import type { Studio } from '../studio.ts'

export const CHAPTERS = [
  { id: 'map', name: 'Map', glyph: 'map', key: 'M' },
  { id: 'journal', name: 'Journal', glyph: 'scroll', key: 'J' },
  { id: 'hero', name: 'Hero', glyph: 'person', key: 'H' },
  { id: 'gear', name: 'Gear', glyph: 'bag', key: 'I' },
  { id: 'skills', name: 'Skills', glyph: 'book', key: 'K' },
  { id: 'spells', name: 'Spells', glyph: 'spiral', key: 'U' },
  { id: 'preparations', name: 'Preparations', glyph: 'ward', key: '' },
  { id: 'bestiary', name: 'Bestiary', glyph: 'paw', key: '' },
  { id: 'grounds', name: 'Grounds', glyph: 'drop', key: '' },
  { id: 'companions', name: 'Companions', glyph: 'mug', key: '' },
  { id: 'camp', name: 'Camp', glyph: 'sleep', key: 'N' },
] as const satisfies { id: string; name: string; glyph: GlyphName; key: string }[]
export type EngineChapter = (typeof CHAPTERS)[number]['id']
/** One of ours, or a page that the game brings. */
export type ChapterId = EngineChapter | (string & {})
export interface Chapter { id: ChapterId; name: string; glyph: GlyphName; key: string }
let own: { chapters: readonly Chapter[]; mayOpen(id: string): boolean } = { chapters: CHAPTERS, mayOpen: () => true }
/** Puts the pages of the game into the book: behind the one they name, or at the end. In the place of ours only name and symbol change. */
export function addChapters(parts: readonly Pick<Part, 'id' | 'page'>[], mayOpen: (id: string) => boolean): void {
  const chapters: Chapter[] = CHAPTERS.map((it) => { const page = parts.find((part) => part.id === it.id)?.page; return page ? { ...it, name: page.name, glyph: page.glyph as GlyphName } : it })
  const waiting = parts.filter((part) => part.page && !chapters.some((it) => it.id === part.id))
  // One may stand behind another that comes later in the list.
  for (let more = true; more;) {
    more = false
    for (const part of [...waiting]) {
      const at = part.page!.after === undefined ? chapters.length : chapters.findIndex((it) => it.id === part.page!.after) + 1
      if (at === 0) continue
      chapters.splice(at, 0, { id: part.id, name: part.page!.name, glyph: part.page!.glyph as GlyphName, key: '' })
      waiting.splice(waiting.indexOf(part), 1)
      more = true
    }
  }
  own = { chapters, mayOpen }
}
export const chapters = (): readonly Chapter[] => own.chapters
const isOurs = (id: ChapterId): boolean => CHAPTERS.some((it) => it.id === id)
type Play = Pick<Studio, 'tale' | 'desk'>

export function openChapter({ tale, desk }: Play): ChapterId | null {
  if (tale?.map) return 'map'
  if (tale?.company) return 'camp'
  if (tale?.journalOpen) return 'journal'
  return desk?.page ? (isBehind(desk.page) ? 'hero' : desk.page) : null
}
/** Map and camp belong to the road: in a fight nobody opens them. The page for preparing spells is there as soon as somebody in the party does that, the one for preparations if the game or the story has opened it, that of the grounds once they have met one, and that of the companions if the story shows what people think. */
export function chaptersOf(play: Play): ChapterId[] {
  const { tale } = play
  const calm = tale !== null && !tale.fighting && (tale.roaming || tale.map !== null || tale.company)
  return own.chapters.map((it) => it.id).filter((id) => (!isOurs(id) ? own.mayOpen(id) : id === 'map' || id === 'camp' ? calm : id === 'journal' ? tale !== null : id === 'spells' ? play.desk?.spells.isThere === true : id === 'preparations' ? tale !== null && !tale.fighting && play.desk?.preparing.isThere === true : id === 'grounds' ? play.desk?.hasMetGround === true : id === 'companions' ? tale?.hasCompanions === true : true))
}
/** Opens a chapter in place of the one that is open. Null: closes the book. Says whether that chapter can be read now. */
export function goTo(play: Play, id: ChapterId | null): boolean {
  const { tale, desk } = play
  const now = openChapter(play)
  if (id === now) return true
  if (id !== null && !chaptersOf(play).includes(id)) return false
  if (now === 'map') tale!.showMap(false, null, id !== null)
  if (now === 'camp') tale!.showCompany(false, id !== null)
  if (now === 'journal') tale!.showJournal(false)
  if (now !== null && now !== 'map' && now !== 'camp' && now !== 'journal') desk!.close()
  if (id === null) return tale?.bookClosed(), true
  if (id === 'map') tale!.showMap(true)
  else if (id === 'camp') tale!.showCompany(true)
  else if (id === 'journal') { tale!.showJournal(true); desk?.choose(null) }
  else desk!.open(id)
  return openChapter(play) === id
}
/** For a key or a button of its own: opens it, or closes the book when it is open there. */
export const toggle = (play: Play, id: ChapterId): boolean => goTo(play, openChapter(play) === id ? null : id)
/** What the letters do, with the book open or closed. Says whether the key was meant for it. */
export function bookKey(play: Play, key: string): boolean {
  const { tale, desk } = play
  if (!desk || (tale && (tale.goods || tale.night || tale.talk || tale.asking || tale.showing))) return false
  if (key === 'b') return openChapter(play) ? goTo(play, null) : (desk.open(), true)
  const id = CHAPTERS.find((it) => it.key !== '' && it.key.toLowerCase() === key)?.id
  if (id) toggle(play, id)
  return id !== undefined
}
export function turnPage(play: Play, way: 1 | -1): void {
  const list = chaptersOf(play)
  const now = openChapter(play)
  if (now) goTo(play, list[(list.indexOf(now) + way + list.length) % list.length]!)
}
/** What a page adds to the buttons that every page has. The page says it while it is open. */
export type PageDeeds = Partial<Record<Control, { words: string; run: () => void }>>
