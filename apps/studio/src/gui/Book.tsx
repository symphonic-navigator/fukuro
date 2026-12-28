// The book: map, journal, hero, gear, skills, spells, bestiary and camp, as pennants above one frame. Which chapter is open, and how one turns the page: game/book.ts.
// To add a chapter or something on a page: docs/cookbook/add-a-hero-page.md.
import type { Part } from '@fukuro/game'
import { Cap, Frame, Glyph } from '@fukuro/ui'
import { Fragment, type ComponentType } from 'react'
import { chapters, chaptersOf, goTo, openChapter, type EngineChapter } from '../game/book.ts'
import { isBehind } from '../game/desk.ts'
import type { Studio } from '../studio.ts'
import CAMP from '../parts/camp.tsx'
import { HeldItem } from '../ui/item.tsx'
import { BestiaryPage } from './BestiaryPage.tsx'
import { GearPage } from './GearPage.tsx'
import { HeroPage } from './HeroPage.tsx'
import { JournalPage } from './JournalPage.tsx'
import { MapPage } from './MapPage.tsx'
import { PartPage } from './PartPage.tsx'
import { SkillsBar, SkillsPage } from './SkillsPage.tsx'
import { SpellsPage } from './SpellsPage.tsx'

export interface PageProps { studio: Studio; /** The hero the page is about. */ id: string }
/** Our own pages that a game can copy: they know no more than a page of a game does. */
const PARTS: Partial<Record<EngineChapter, Part>> = { camp: CAMP as unknown as Part }
const VIEWS: Record<Exclude<EngineChapter, 'camp'>, ComponentType<PageProps>> = { map: MapPage, journal: JournalPage, hero: HeroPage, gear: GearPage, skills: SkillsPage, spells: SpellsPage, bestiary: BestiaryPage }

export function Book({ studio }: { studio: Studio }) {
  const chapter = openChapter(studio)
  const desk = studio.desk!
  const id = desk.selected
  if (!chapter || !id || !studio.session!.snapshot.shown.creatures[id]) return null
  const { type } = studio.pad
  const shown = chaptersOf(studio)
  const own = studio.parts.find((it) => it.id === chapter)
  const ours = PARTS[chapter as EngineChapter]
  const View = VIEWS[chapter as keyof typeof VIEWS] as ComponentType<PageProps> | undefined
  const usual = ours ? <PartPage studio={studio} id={id} part={ours} /> : View && <View studio={studio} id={id} />
  const key = `${chapter} ${desk.page}`
  return (
    <div className="g-book" role="dialog" aria-label={chapters().find((it) => it.id === chapter)?.name ?? chapter} data-ui-window={chapter} data-changing={desk.changing || undefined} onPointerDown={(event) => { if (event.target === event.currentTarget) goTo(studio, null) }}>
      {!desk.changing && <nav className="g-flags" aria-label="Pages" role="tablist" data-ui-skip>
        <span><Cap name="lb" type={type} /></span>
        {chapters().filter((it) => shown.includes(it.id)).map((it) => <button type="button" role="tab" tabIndex={-1} key={it.id} aria-selected={it.id === chapter} data-on={it.id === chapter || undefined} title={it.key ? `${it.name} (${it.key})` : it.name} onClick={() => goTo(studio, it.id)}><Glyph name={it.glyph} size={27} /><span>{it.name}</span></button>)}
        <span><Cap name="rb" type={type} /></span>
        <button type="button" tabIndex={-1} className="g-close" aria-label="Close" title="Close (Esc)" onClick={() => goTo(studio, null)}>×</button>
      </nav>}
      <Frame kind="big" className="g-book-frame" data-raised={chapter === 'skills' || undefined}><Fragment key={key}>{own && !isBehind(desk.page) ? <PartPage studio={studio} id={id} part={own} instead={usual} /> : usual}</Fragment></Frame>
      {chapter === 'skills' && <SkillsBar studio={studio} id={id} />}
      <HeldItem desk={desk} />
    </div>
  )
}
