// One book for everything that is not the world itself. Which chapter is open is kept where it always was, by the story and by the desk; here is only the order
// of the chapters, when each of them is there, and how one gets from one to the next. To add one: docs/cookbook/add-a-hero-page.md.
import type { Control, GlyphName } from '@fukuro/ui'
import type { Part, ScreenId } from '@fukuro/game'
import { isBehind } from './desk.ts'
import type { Studio } from '../studio.ts'

/** The three screens. The shoulder buttons turn the pages of the one that is open. */
export const SCREENS = [{ id: 'world', name: 'World' }, { id: 'hero', name: 'Hero' }, { id: 'party', name: 'Party' }] as const satisfies { id: ScreenId; name: string }[]
export const CHAPTERS = [
  { id: 'map', name: 'Map', glyph: 'map', key: 'M', screen: 'world' },
  { id: 'journal', name: 'Journal', glyph: 'scroll', key: 'J', screen: 'world' },
  { id: 'bestiary', name: 'Bestiary', glyph: 'paw', key: '', screen: 'world' },
  { id: 'library', name: 'Library', glyph: 'library', key: 'Shift J', screen: 'world' },
  { id: 'grounds', name: 'Grounds', glyph: 'drop', key: '', screen: 'world' },
  { id: 'hero', name: 'Hero', glyph: 'person', key: 'H', screen: 'hero' },
  { id: 'gear', name: 'Gear', glyph: 'bag', key: 'I', screen: 'hero' },
  { id: 'potions', name: 'Potions', glyph: 'potion', key: 'Shift I', screen: 'hero' },
  { id: 'skills', name: 'Skills', glyph: 'book', key: 'K', screen: 'hero' },
  { id: 'feats', name: 'Feats', glyph: 'rise', key: 'Shift K', screen: 'hero' },
  { id: 'spells', name: 'Spells', glyph: 'spiral', key: 'U', screen: 'hero' },
  { id: 'formation', name: 'Formation', glyph: 'together', key: '', screen: 'party' },
  { id: 'preparations', name: 'Preparations', glyph: 'ward', key: '', screen: 'party' },
  { id: 'companions', name: 'Companions', glyph: 'mug', key: '', screen: 'party' },
  { id: 'camp', name: 'Camp', glyph: 'sleep', key: 'N', screen: 'party' },
] as const satisfies { id: string; name: string; glyph: GlyphName; key: string; screen: ScreenId }[]
export type EngineChapter = (typeof CHAPTERS)[number]['id']
/** One of ours, or a page that the game brings. */
export type ChapterId = EngineChapter | (string & {})
export interface Chapter { id: ChapterId; name: string; glyph: GlyphName; key: string; screen: ScreenId }
let own: { chapters: readonly Chapter[]; mayOpen(id: string): boolean; /** The page of the map shows the journal as well, if there is room. */ joins: boolean } = { chapters: CHAPTERS, mayOpen: () => true, joins: true }
let hasRoom = (): boolean => false
/** Whoever measures the window says whether two pages fit beside each other. */
export const measureBook = (room: () => boolean): void => { hasRoom = room }
/** Puts the pages of the game into the book: behind the one they name, or at the end of their screen. In the place of ours only name and symbol change. */
export function addChapters(parts: readonly Pick<Part, 'id' | 'page' | 'beside'>[], mayOpen: (id: string) => boolean): void {
  const chapters: Chapter[] = CHAPTERS.map((it) => { const page = parts.find((part) => part.id === it.id)?.page; return page ? { ...it, name: page.name, glyph: page.glyph as GlyphName } : it })
  const waiting = parts.filter((part) => part.page && !chapters.some((it) => it.id === part.id))
  // One may stand behind another that comes later in the list.
  for (let more = true; more;) {
    more = false
    for (const part of [...waiting]) {
      const before = part.page!.after === undefined ? null : chapters.findIndex((it) => it.id === part.page!.after)
      if (before === -1) continue
      const screen = part.page!.screen ?? (before === null ? 'world' : chapters[before]!.screen)
      const at = (before !== null && chapters[before]!.screen === screen ? before : chapters.findLastIndex((it) => it.screen === screen)) + 1
      chapters.splice(at, 0, { id: part.id, name: part.page!.name, glyph: part.page!.glyph as GlyphName, key: '', screen })
      waiting.splice(waiting.indexOf(part), 1)
      more = true
    }
  }
  // A game whose page is made for the whole window keeps two pages.
  const map = parts.find((part) => part.id === 'map')
  own = { chapters, mayOpen, joins: map ? map.beside === 'journal' : !parts.some((part) => part.id === 'journal') }
}
export const chapters = (): readonly Chapter[] => own.chapters
const isOurs = (id: ChapterId): boolean => CHAPTERS.some((it) => it.id === id)
type Play = Pick<Studio, 'tale' | 'desk'>
export const screenOf = (id: ChapterId): ScreenId => own.chapters.find((it) => it.id === id)?.screen ?? 'hero'

const isCalm = ({ tale }: Play): boolean => tale !== null && !tale.fighting && (tale.roaming || tale.map !== null || tale.company)
/** Map and journal are one page now, and the journal is no chapter of its own. */
export const isJoined = (play: Play): boolean => own.joins && isCalm(play) && hasRoom()
/** Where a chapter is to be found. */
const placeOf = (play: Play, id: ChapterId): ChapterId => (id === 'journal' && isJoined(play) ? 'map' : id)
export const nameOf = (play: Play, id: ChapterId): string => (id === 'map' && isJoined(play) ? 'Map and journal' : own.chapters.find((it) => it.id === id)?.name ?? id)
export function openChapter({ tale, desk }: Play): ChapterId | null {
  if (tale?.map) return 'map'
  if (tale?.company) return 'camp'
  if (tale?.journalOpen) return 'journal'
  return desk?.page ? (isBehind(desk.page) ? 'hero' : desk.page) : null
}
/** What the player has in front of them that hides the world or wants a choice: a page, a wheel, looking closely at somebody. Time stands still for as long, on the road and in a fight. Null: nothing, or something else comes first and hides the page, such as a conversation or the end of a fight: that has to go on by itself. */
export function readsNow(studio: Pick<Studio, 'tale' | 'desk' | 'session' | 'making' | 'choosingNow'> & { recap?: Pick<Studio['recap'], 'open'> }): string | null {
  const { tale, desk, session } = studio
  if (studio.making) return 'making a hero'
  if (studio.choosingNow) return 'settings'
  if (!desk || !session) return null
  if (studio.recap?.open) return 'looking back at a fight'
  if (tale && (tale.outcome || tale.talk || tale.asking || tale.showing || tale.night || tale.goods || tale.meeting || tale.ready.open)) return null
  if (desk.wheel) return `wheel: ${desk.wheel.kind}`
  const chapter = openChapter(studio)
  // Without a hero there is no book.
  if (chapter && desk.selected && session.snapshot.shown.creatures[desk.selected]) return `page: ${isBehind(desk.page) ? desk.page : chapter}`
  return desk.bestiary.looking ? 'looking closely' : null
}
/** Map and camp belong to the road: in a fight nobody opens them. The library is there in every story. The page for preparing spells is there as soon as somebody in the party does that, the one for preparations if the game or the story has opened it, that of the grounds once they have met one, and that of the companions if the story shows what people think. */
export function chaptersOf(play: Play): ChapterId[] {
  const { tale } = play
  const [calm, joined] = [isCalm(play), isJoined(play)]
  return own.chapters.map((it) => it.id).filter((id) => (!isOurs(id) ? own.mayOpen(id) : id === 'map' || id === 'camp' || id === 'formation' ? calm : id === 'journal' ? tale !== null && !joined : id === 'library' ? tale !== null : id === 'spells' ? play.desk?.spells.isThere === true : id === 'preparations' ? tale !== null && !tale.fighting && play.desk?.preparing.hasPage === true : id === 'grounds' ? play.desk?.hasMetGround === true : id === 'companions' ? tale?.hasCompanions === true : true))
}
/** The pages of one screen that can be read now. */
export const leavesOf = (play: Play, screen: ScreenId): ChapterId[] => { const open = chaptersOf(play); return own.chapters.filter((it) => it.screen === screen && open.includes(it.id)).map((it) => it.id) }
/** Opens a chapter in place of the one that is open, and the way there begins anew. Null: closes the book. Says whether that chapter can be read now. */
export function goTo(play: Play, id: ChapterId | null): boolean {
  if (!turnTo(play, id)) return false
  if (play.desk) play.desk.trail = []
  return true
}
/** One step deeper, such as from a figure of the formation to that hero: B leads back to where one came from. */
export function jump(play: Play, id: ChapterId, who?: string): boolean {
  const { desk } = play
  const from = openChapter(play)
  const step = { page: from, who: desk?.selected ?? null }
  if (who !== undefined && who !== desk?.selected) desk?.select(who)
  if (from === null || placeOf(play, id) === from) return goTo(play, id)
  if (!turnTo(play, id)) return false
  if (desk) desk.trail = [...desk.trail, { page: from, who: step.who }]
  return true
}
/** Where a step back leads. Null: out of the book. */
export const behind = ({ desk }: Play): ChapterId | null => desk?.trail.at(-1)?.page ?? null
/** Whether the frame of the hero stands on the left (gui/HeroSide.tsx): then the pages do not show the party a second time. The page of the reactions can be about everybody, and says itself about whom. */
export function isFramed(play: Play): boolean {
  const chapter = openChapter(play)
  return chapter !== null && screenOf(chapter) === 'hero' && !play.desk?.changing && play.desk?.page !== 'reactions'
}
/** One step back, or to the step `to` of the way. Without one, out of the book. */
export function goBack(play: Play, to = (play.desk?.trail.length ?? 0) - 1): void {
  const { desk } = play
  const trail = desk?.trail ?? []
  const step = trail[to]
  if (!step || !desk) return void goTo(play, null)
  if (step.who !== null && step.who !== desk.selected) desk.select(step.who)
  // Such as the map, once a fight has begun.
  if (!turnTo(play, step.page)) return void goTo(play, null)
  desk.trail = trail.slice(0, to)
}
/** Changes the page. Turning it, or taking a step, leaves the way as it is. */
export function turnTo(play: Play, wanted: ChapterId | null): boolean {
  const { tale, desk } = play
  const now = openChapter(play)
  const id = wanted === null ? null : placeOf(play, wanted)
  // The light of a controller begins in the list of quests if one has asked for the journal.
  if (desk) desk.inQuests = id === 'map' && wanted === 'journal'
  if (id === now) return true
  if (id !== null && !chaptersOf(play).includes(id)) return false
  if (now === 'map') tale!.showMap(false, null, id !== null)
  if (now === 'camp') tale!.showCompany(false, id !== null)
  if (now === 'journal') tale!.showJournal(false)
  if (now !== null && now !== 'map' && now !== 'camp' && now !== 'journal') desk!.close()
  if (id === null) return tale?.bookClosed(), true
  if (id === 'map') { tale!.showMap(true); desk?.choose(null) }
  else if (id === 'camp') tale!.showCompany(true)
  else if (id === 'journal') { tale!.showJournal(true); desk?.choose(null) }
  else desk!.open(id)
  return openChapter(play) === id
}
/** For a key or a button of its own: opens it, or closes the book when it is open there. */
export const toggle = (play: Play, id: ChapterId): boolean => goTo(play, openChapter(play) === placeOf(play, id) ? null : id)
/** What the letters do, with the book open or closed. Says whether the key was meant for it. */
export function bookKey(play: Play, key: string, shift = false): boolean {
  const { tale, desk } = play
  if (!desk || (tale && (tale.goods || tale.night || tale.talk || tale.asking || tale.showing))) return false
  if (key === 'b') {
    if (openChapter(play)) return goTo(play, null)
    desk.trail = []
    desk.open()
    // The page that was open last may belong to the road.
    if (!chaptersOf(play).includes(desk.page!)) desk.open('skills')
    return true
  }
  const at = (code: string) => CHAPTERS.find((it) => it.key !== '' && it.key.toLowerCase() === code)?.id
  const id = (shift ? at(`shift ${key}`) : undefined) ?? at(key)
  if (id) toggle(play, id)
  return id !== undefined
}
export function turnPage(play: Play, way: 1 | -1): void {
  const now = openChapter(play)
  if (!now) return
  const list = leavesOf(play, screenOf(now))
  turnTo(play, list[(list.indexOf(now) + way + list.length) % list.length]!)
}
/** What a page adds to the buttons that every page has. The page says it while it is open. */
export type PageDeeds = Partial<Record<Control, { words: string; run: () => void }>>
