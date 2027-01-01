// The book: three screens, World, Hero and Party, each with its pages as pennants above one frame, and on the left the way one came. Which chapter is open, and how one turns the page: game/book.ts.
// To add a chapter or something on a page: docs/cookbook/add-a-hero-page.md.
import type { Part } from '@fukuro/game'
import { Cap, Frame, Glyph } from '@fukuro/ui'
import { Fragment, useEffect, useReducer, type ComponentType } from 'react'
import { chapters, goBack, goTo, isFramed, isJoined, leavesOf, nameOf, openChapter, screenOf, SCREENS, turnTo, type ChapterId, type EngineChapter } from '../game/book.ts'
import { isBehind } from '../game/desk.ts'
import type { Studio } from '../studio.ts'
import BESTIARY from '../parts/bestiary.tsx'
import CAMP from '../parts/camp.tsx'
import COMPANIONS from '../parts/companions.tsx'
import FEATS from '../parts/feats.tsx'
import FORMATION from '../parts/formation.tsx'
import GEAR from '../parts/gear.tsx'
import POTIONS from '../parts/potions.tsx'
import LIBRARY from '../parts/library.tsx'
import GROUNDS from '../parts/grounds.tsx'
import HERO from '../parts/hero.tsx'
import JOURNAL from '../parts/journal.tsx'
import MAP from '../parts/map.tsx'
import PREPARATIONS from '../parts/preparations.tsx'
import REACTIONS from '../parts/reactions.tsx'
import SKILLS from '../parts/skills.tsx'
import SPELLS from '../parts/spells.tsx'
import { HeldItem } from '../ui/item.tsx'
import { personOf } from '../ui/people.tsx'
import { LevelScreen } from './making/Rise.tsx'
import { HeroSide } from './HeroSide.tsx'
import { PartPage } from './PartPage.tsx'
import { PortraitPage } from './PortraitPage.tsx'
import { SkillsBar } from './SkillsBar.tsx'

export interface PageProps { studio: Studio; /** The hero the page is about. */ id: string }
/** Our own pages that a game can copy: they know no more than a page of a game does. */
const PARTS: Record<EngineChapter | 'reactions', unknown> = { map: MAP, journal: JOURNAL, hero: HERO, gear: GEAR, potions: POTIONS, skills: SKILLS, feats: FEATS, spells: SPELLS, formation: FORMATION, preparations: PREPARATIONS, bestiary: BESTIARY, library: LIBRARY, grounds: GROUNDS, companions: COMPANIONS, camp: CAMP, reactions: REACTIONS }
/** Pages behind the one of the hero: tools of the program. */
const VIEWS: Record<string, ComponentType<PageProps>> = { level: LevelScreen, portrait: PortraitPage }

/** Where one is, and how one came here. Every step before the last leads back. */
function Way({ studio, chapter }: { studio: Studio; chapter: ChapterId }) {
  const desk = studio.desk!
  const { shown } = studio.session!.snapshot
  const words = (page: ChapterId, who: string | null) => `${screenOf(page) === 'hero' && who && shown.creatures[who] ? personOf(shown, who).name : SCREENS.find((it) => it.id === screenOf(page))!.name}: ${nameOf(studio, page)}`
  return (
    <nav className="g-way" aria-label="The way here">
      {desk.trail.map((step, i) => <span key={i}><button type="button" tabIndex={-1} title="Back to here" onClick={() => goBack(studio, i)}>{words(step.page, step.who)}</button> ›</span>)}
      {desk.trail.length > 0 && <b>{words(chapter, desk.selected)}</b>}
    </nav>
  )
}
export function Book({ studio }: { studio: Studio }) {
  const chapter = openChapter(studio)
  const desk = studio.desk!
  const id = desk.selected
  // The window has grown: the journal goes to its place beside the map. It has shrunk: each has a page again.
  const [, look] = useReducer((n: number) => n + 1, 0)
  useEffect(() => { addEventListener('resize', look); return () => removeEventListener('resize', look) }, [])
  useEffect(() => { if (chapter === 'journal' && isJoined(studio)) turnTo(studio, 'journal') })
  if (!chapter || !id || !studio.session!.snapshot.shown.creatures[id]) return null
  const { type } = studio.pad
  const screen = screenOf(chapter)
  const leaves = leavesOf(studio, screen)
  // The page itself, or one behind it.
  const page = isBehind(desk.page) ? desk.page! : chapter
  const own = studio.parts.find((it) => it.id === page)
  const ours = PARTS[page as EngineChapter] as Part | undefined
  const View = VIEWS[page]
  const usual = ours ? <PartPage studio={studio} id={id} part={ours} /> : View && <View key={page === 'portrait' ? id : undefined} studio={studio} id={id} />
  // Going up a level fills the window, as making a hero does.
  if (page === 'level' && !own) return usual
  const framed = isFramed(studio)
  const key = `${chapter} ${desk.page}`
  return (
    <div className="g-book" role="dialog" aria-label={nameOf(studio, chapter)} data-ui-window={chapter} data-screen={screen} data-changing={desk.changing || undefined} data-framed={framed || undefined} onPointerDown={(event) => { if (event.target === event.currentTarget) goTo(studio, null) }}>
      {!desk.changing && <header className="g-book-head" data-ui-skip>
        <Way studio={studio} chapter={chapter} />
        <nav className="g-flags" aria-label="Pages" role="tablist">
          {leaves.length > 1 && <span><Cap name="lb" type={type} /></span>}
          {chapters().filter((it) => leaves.includes(it.id)).map((it) => <button type="button" role="tab" tabIndex={-1} key={it.id} aria-selected={it.id === chapter} data-on={it.id === chapter || undefined} data-new={(it.id === 'library' && (studio.tale?.unread ?? 0) > 0) || undefined} title={it.key ? `${it.name} (${it.key}${it.id === 'map' && isJoined(studio) ? ' or J' : ''})` : it.name} onClick={() => turnTo(studio, it.id)}><Glyph name={it.glyph} size={27} /><span>{nameOf(studio, it.id)}</span></button>)}
          {leaves.length > 1 && <span><Cap name="rb" type={type} /></span>}
        </nav>
        <nav className="g-screens" aria-label="Screens">
          {SCREENS.map((it) => { const [first] = leavesOf(studio, it.id); return <button type="button" tabIndex={-1} key={it.id} aria-current={it.id === screen || undefined} data-on={it.id === screen || undefined} disabled={first === undefined} onClick={() => { if (it.id !== screen) goTo(studio, first!) }}>{it.name}</button> })}
          <button type="button" tabIndex={-1} className="g-close" aria-label="Close" title="Back to the game" onClick={() => goTo(studio, null)}>×</button>
        </nav>
      </header>}
      {framed && <HeroSide studio={studio} id={id} />}
      <Frame kind="big" className="g-book-frame" data-raised={chapter === 'skills' || undefined}><Fragment key={key}>{own ? <PartPage studio={studio} id={id} part={own} instead={usual} /> : usual}</Fragment></Frame>
      {chapter === 'skills' && <SkillsBar studio={studio} id={id} />}
      <HeldItem desk={desk} />
    </div>
  )
}
