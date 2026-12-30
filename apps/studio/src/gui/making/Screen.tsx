// The player makes a hero, on the whole screen: who it is on the left, always; on the right the one thing somebody is at. Nothing is chosen at first, and what is
// open looks open. All thinking is done in game/making.ts and game/chapters.ts. Recipe: docs/cookbook/let-the-player-make-a-hero.md.
import { Cap, lightUp, type PadType } from '@fukuro/ui'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { chaptersOf, nextOpen, type Chapter } from '../../game/chapters.ts'
import type { Making } from '../../game/making.ts'
import { numbersOf } from '../../game/numbers.ts'
import type { Studio } from '../../studio.ts'
import { Foot } from '../parts.tsx'
import { Gui } from '../World.tsx'
import { Leaving } from './Asked.tsx'
import { Levels } from './Levels.tsx'
import { FeatsPage, SkillsPage, SpellsPage } from './Lists.tsx'
import { LooksPage, NamePage, sitting } from './Looks.tsx'
import { OptionsPage, PicksPage } from './Options.tsx'
import { leapIn, ListContext, lit, PageContext, useLight, useStepBack, type Choosing, type Page, type PageId } from './page.ts'
import { basics, ChapterList, HeroFrame } from './parts.tsx'
import { ScoresPage, StandsPage } from './Scores.tsx'
import { AnewPage, MythicPage, StoryPage } from './Story.tsx'
import './making.css'

export function CharacterScreen({ studio, making }: { studio: Studio; making: Making }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const work = useRef<HTMLElement>(null)
  const [page, setPage] = useState<PageId>('story')
  const [at, setAt] = useLight(dialog)
  const [said, setSaid] = useState<string | null>(null)
  const [levels, setLevels] = useState<{ kind: string; archetype: string | null } | null>(null)
  useEffect(() => { if (!dialog.current!.open) { dialog.current!.showModal(); dialog.current!.focus({ preventScroll: true }) } }, [])
  const { choice, wrong } = making
  const chapters = chaptersOf(making)
  // Another class can take the page away on which somebody is.
  const here: PageId = page === 'story' || chapters.some((it) => it.id === page) ? page : 'story'
  const next = nextOpen(making, here)
  const open = chapters.filter((it) => it.left > 0).length
  const go = (to: PageId) => { setPage(to); setAt(null); setSaid(null) }
  const onward = () => go(next && next.id !== here ? next.id : 'story')
  const shared: Page = { studio, making, page: here, at, go, onward, say: setSaid, levels: (kind, archetype) => setLevels({ kind, archetype }) }
  const before = making.has('class') ? 'species' : 'class'
  const lists: Choosing = { studio, who: making, at, say: setSaid, before: { name: before === 'class' ? 'Class' : 'Species', go: () => go(before) }, leap: leapIn(dialog, studio) }
  // A new page: the light goes to its first thing, and the camera steps back.
  useEffect(() => { making.lookAt('body'); lightUp(work.current!.querySelector<HTMLElement>('[data-first]') ?? work.current!.querySelector<HTMLElement>('[role=tabpanel] button'), lit(studio))
    // Whoever has no light reads a page from its beginning.
    if (!lit(studio)) for (const it of [work.current!, ...work.current!.querySelectorAll<HTMLElement>('.cs-told')]) it.scrollTop = 0 }, [here])
  useEffect(() => { setSaid(null) }, [choice.kind, choice.ancestry])
  const [leaving, setLeaving] = useState(false)
  const { inside, toList } = useStepBack(dialog)
  const near = here !== 'story' && inside && lit(studio)
  const back = () => (here === 'story' ? (making.untouched ? making.cancel() : setLeaving(true)) : near ? toList() : go('story'))
  const { canUndo } = making
  const pad = studio.pad.active && !studio.pad.keys
  return (
    <Gui studio={studio}>
      <PageContext value={shared}><ListContext value={lists}>
        <dialog ref={dialog} tabIndex={-1} className="cs" aria-label="Your hero" data-chapter={here} data-ui-window="making"
          onCancel={(event) => { if (event.target !== dialog.current) return; event.preventDefault(); back() }}
          onClose={(event) => { if (event.target === dialog.current && dialog.current?.isConnected) dialog.current.showModal() }}>
          <Sheet studio={studio} making={making} chapters={chapters} page={here} go={go} end={<LetsGo pad={pad ? studio.pad.type : null} here={here === 'story'} open={open} deed={making.again ? 'Learn it' : 'Let’s go'} onPress={() => (open > 0 ? onward() : wrong ? (go('story'), setSaid(wrong)) : making.begin())} />} />
          <section className="cs-work" ref={work} key={here} aria-label={chapters.find((it) => it.id === here)?.name ?? 'My story'}>
            {here === 'story' ? (making.again ? <AnewPage /> : <StoryPage />) : here === 'looks' ? <LooksPage /> : here === 'name' ? <NamePage /> : here === 'scores' ? <ScoresPage /> : here === 'stands' ? <StandsPage /> : here === 'feats' ? <FeatsPage /> : here === 'skills' ? <SkillsPage /> : here === 'spells' ? <SpellsPage />
              : here === 'mythic' ? <MythicPage /> : here.startsWith('pick:') ? <PicksPage choice={here.slice('pick:'.length)} /> : <OptionsPage key={here} chapter={here as 'species'} />}
          </section>
          <footer className="cs-end">
            <p role="status" className="cs-said">{said}</p>
            <div className="cs-ways" data-ui-skip>
              <button type="button" tabIndex={-1} className="cs-quiet" title="Take the last step back" disabled={!canUndo} data-ui-key="back" data-ui-keys="Z" data-ui-words={pad && canUndo ? 'Undo' : ''} onClick={() => making.undo()}>Undo</button>
              {(here !== 'story' || open === 0) && (
                <button type="button" tabIndex={-1} className="cs-onward" data-ui-key="start" data-ui-words="" onClick={() => (here !== 'story' ? onward() : wrong ? setSaid(wrong) : making.begin())}>
                  <span>{open > 0 ? `${open} still open` : 'Nothing is open'}</span><b>{here === 'story' ? (making.again ? 'Learn it' : 'Let’s go') : next && next.id !== here ? `Go on: ${next.name}` : 'My story'} ›</b>{pad && <Cap name="start" type={studio.pad.type} />}
                </button>
              )}
            </div>
            <Foot studio={studio} plain />
          </footer>
          <button type="button" hidden data-ui-key="b" data-ui-words={here === 'story' ? 'Leave' : near ? 'To the list' : 'My story'} onClick={back} />
          {leaving && <Leaving title={making.again ? 'Leave it as it was?' : 'Leave without a hero?'} note={making.again ? 'What you have chosen here is lost.' : 'What you have chosen waits for you until the game is closed.'} onStay={() => setLeaving(false)} onLeave={() => making.cancel()} />}
          {levels && <Levels studio={studio} content={making.content} name={making.kinds.find((it) => it.id === levels.kind)!.name} cls={making.kinds.find((it) => it.id === levels.kind)!.class} archetype={levels.archetype} onClose={() => setLevels(null)} />}
        </dialog>
      </ListContext></PageContext>
    </Gui>
  )
}

/** The last thing in the list, always in sight: what comes when everything is chosen. Before that it leads to what is open. */
const LetsGo = ({ pad, here, open, deed, onPress }: { pad: PadType | null; here: boolean; open: number; deed: string; onPress: () => void }) => (
  <button type="button" className="cs-go" data-ready={open === 0 || undefined} data-deed={open === 0 ? deed : 'To the next'} onClick={onPress}>
    <b>{deed}</b><em>{open === 0 ? 'Everything is chosen' : `${open} still open`}</em>{open === 0 && here && pad && <Cap name="start" type={pad} />}
  </button>
)
/** Who it is, with everything there is to decide. It never goes away. */
function Sheet({ studio, making, chapters, page, go, end }: { studio: Studio; making: Making; chapters: Chapter[]; page: PageId; go: (to: PageId) => void; end: ReactNode }) {
  const { choice, content, known } = making
  const person = making.has('looks')
  const alone = useMemo(() => (known || person ? making.with() : null), [choice])
  const sitter = useMemo(() => (alone && person ? sitting(making, alone) : null), [alone])
  const numbers = useMemo(() => (alone && known ? numbersOf(alone.state, alone.ids[making.key]!, content).main : null), [alone])
  const kind = making.has('class') ? (choice.archetypes[0] ? content.archetype(choice.archetypes[0]).name : making.now.name) : ''
  return (
    <HeroFrame aria-label="My story" role="tab" face={sitter?.face ?? null} picture={sitter ? studio.pictureFrom(choice.portrait, sitter) : undefined} name={choice.name.trim() || 'No name yet'} open={!choice.name.trim()} on={page === 'story'} onPress={() => go('story')}
      lines={[`Level 1 ${kind}`, making.has('species') ? making.ancestry.name : 'Species still open']} numbers={basics(numbers)}>
      <ChapterList chapters={chapters} page={page} go={go} />
      {end}
    </HeroFrame>
  )
}
