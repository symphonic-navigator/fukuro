// The book: map, journal, hero, gear, skills, spells, preparations, bestiary, grounds, companions and camp, as pennants above one frame. Which chapter is open, and how one turns the page: game/book.ts.
// To add a chapter or something on a page: docs/cookbook/add-a-hero-page.md.
import type { Part } from '@fukuro/game'
import { Cap, Frame, Glyph } from '@fukuro/ui'
import { Fragment, type ComponentType } from 'react'
import { chapters, chaptersOf, goTo, openChapter, type EngineChapter } from '../game/book.ts'
import { isBehind } from '../game/desk.ts'
import type { Studio } from '../studio.ts'
import BESTIARY from '../parts/bestiary.tsx'
import CAMP from '../parts/camp.tsx'
import COMPANIONS from '../parts/companions.tsx'
import GEAR from '../parts/gear.tsx'
import GROUNDS from '../parts/grounds.tsx'
import HERO from '../parts/hero.tsx'
import JOURNAL from '../parts/journal.tsx'
import MAP from '../parts/map.tsx'
import PREPARATIONS from '../parts/preparations.tsx'
import REACTIONS from '../parts/reactions.tsx'
import SKILLS from '../parts/skills.tsx'
import SPELLS from '../parts/spells.tsx'
import { HeldItem } from '../ui/item.tsx'
import { LevelPage } from './LevelPage.tsx'
import { PartPage } from './PartPage.tsx'
import { PortraitPage } from './PortraitPage.tsx'
import { SkillsBar } from './SkillsBar.tsx'

export interface PageProps { studio: Studio; /** The hero the page is about. */ id: string }
/** Our own pages that a game can copy: they know no more than a page of a game does. */
const PARTS: Record<EngineChapter | 'reactions', unknown> = { map: MAP, journal: JOURNAL, hero: HERO, gear: GEAR, skills: SKILLS, spells: SPELLS, preparations: PREPARATIONS, bestiary: BESTIARY, grounds: GROUNDS, companions: COMPANIONS, camp: CAMP, reactions: REACTIONS }
/** Pages behind the one of the hero: tools of the program. */
const VIEWS: Record<string, ComponentType<PageProps>> = { level: LevelPage, portrait: PortraitPage }

export function Book({ studio }: { studio: Studio }) {
  const chapter = openChapter(studio)
  const desk = studio.desk!
  const id = desk.selected
  if (!chapter || !id || !studio.session!.snapshot.shown.creatures[id]) return null
  const { type } = studio.pad
  const shown = chaptersOf(studio)
  // The page itself, or one behind it.
  const page = isBehind(desk.page) ? desk.page! : chapter
  const own = studio.parts.find((it) => it.id === page)
  const ours = PARTS[page as EngineChapter] as Part | undefined
  const View = VIEWS[page]
  const usual = ours ? <PartPage studio={studio} id={id} part={ours} /> : View && <View key={page === 'portrait' ? id : undefined} studio={studio} id={id} />
  const key = `${chapter} ${desk.page}`
  return (
    <div className="g-book" role="dialog" aria-label={chapters().find((it) => it.id === chapter)?.name ?? chapter} data-ui-window={chapter} data-changing={desk.changing || undefined} onPointerDown={(event) => { if (event.target === event.currentTarget) goTo(studio, null) }}>
      {!desk.changing && <nav className="g-flags" aria-label="Pages" role="tablist" data-ui-skip>
        <span><Cap name="lb" type={type} /></span>
        {chapters().filter((it) => shown.includes(it.id)).map((it) => <button type="button" role="tab" tabIndex={-1} key={it.id} aria-selected={it.id === chapter} data-on={it.id === chapter || undefined} title={it.key ? `${it.name} (${it.key})` : it.name} onClick={() => goTo(studio, it.id)}><Glyph name={it.glyph} size={27} /><span>{it.name}</span></button>)}
        <span><Cap name="rb" type={type} /></span>
        <button type="button" tabIndex={-1} className="g-close" aria-label="Close" title="Close (Esc)" onClick={() => goTo(studio, null)}>×</button>
      </nav>}
      <Frame kind="big" className="g-book-frame" data-raised={chapter === 'skills' || undefined}><Fragment key={key}>{own ? <PartPage studio={studio} id={id} part={own} instead={usual} /> : usual}</Fragment></Frame>
      {chapter === 'skills' && <SkillsBar studio={studio} id={id} />}
      <HeldItem desk={desk} />
    </div>
  )
}
