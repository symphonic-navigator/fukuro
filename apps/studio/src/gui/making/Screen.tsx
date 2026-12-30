// The player makes a hero, on the whole screen: who it is on the left, always; on the right the one thing somebody is at. Nothing is chosen at first, and what is
// open looks open. All thinking is done in game/making.ts and game/chapters.ts. Recipe: docs/cookbook/let-the-player-make-a-hero.md.
import { Cap, Float, Glyph, lightUp } from '@fukuro/ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import { chaptersOf, nextOpen, type Chapter } from '../../game/chapters.ts'
import type { Making } from '../../game/making.ts'
import { numbersOf } from '../../game/numbers.ts'
import type { Studio } from '../../studio.ts'
import { Foot } from '../parts.tsx'
import { Gui } from '../World.tsx'
import { Levels } from './Levels.tsx'
import { FeatsPage, SkillsPage, SpellsPage } from './Lists.tsx'
import { LooksPage, NamePage, sitting } from './Looks.tsx'
import { OptionsPage, PicksPage } from './Options.tsx'
import { lit, PageContext, useLight, type Page, type PageId } from './page.ts'
import { HeroFrame } from './parts.tsx'
import { ScoresPage, StandsPage } from './Scores.tsx'
import { AnewPage, MythicPage, StoryPage } from './Story.tsx'
import './making.css'

const NUMBERS = [['hp', 'Hit points'], ['ac', 'Armor'], ['attack', 'Attack'], ['fort', 'Fortitude'], ['ref', 'Reflex'], ['will', 'Will']] as const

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
  // A new page: the light goes to its first thing, and the camera steps back.
  useEffect(() => { making.lookAt('body'); lightUp(work.current!.querySelector<HTMLElement>('[data-first]') ?? work.current!.querySelector<HTMLElement>('[role=tabpanel] button'), lit(studio))
    // Whoever has no light reads a page from its beginning.
    if (!lit(studio)) for (const it of [work.current!, ...work.current!.querySelectorAll<HTMLElement>('.cs-told')]) it.scrollTop = 0 }, [here])
  useEffect(() => { setSaid(null) }, [choice.kind, choice.ancestry])
  const back = () => (here === 'story' ? making.cancel() : go('story'))
  const { canUndo } = making
  const pad = studio.pad.active && !studio.pad.keys
  return (
    <Gui studio={studio}>
      <PageContext value={shared}>
        <dialog ref={dialog} tabIndex={-1} className="cs" aria-label="Your hero" data-chapter={here} data-ui-window="making"
          onCancel={(event) => { if (event.target !== dialog.current) return; event.preventDefault(); back() }}
          onClose={(event) => { if (event.target === dialog.current && dialog.current?.isConnected) dialog.current.showModal() }}>
          <Sheet studio={studio} making={making} chapters={chapters} page={here} go={go} />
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
                  <span>{open > 0 ? `${open} still open` : 'Nothing is open'}</span><b>{here === 'story' ? (making.again ? 'Learn it' : 'Begin') : next && next.id !== here ? `Go on: ${next.name}` : 'My story'} ›</b>{pad && <Cap name="start" type={studio.pad.type} />}
                </button>
              )}
            </div>
            <Foot studio={studio} plain />
          </footer>
          <button type="button" hidden data-ui-key="b" data-ui-words={here === 'story' ? 'Leave' : 'My story'} onClick={back} />
          {levels && <Levels kind={making.kinds.find((it) => it.id === levels.kind)!} archetype={levels.archetype} onClose={() => setLevels(null)} />}
        </dialog>
      </PageContext>
    </Gui>
  )
}

/** Who it is, with everything there is to decide. It never goes away. */
function Sheet({ studio, making, chapters, page, go }: { studio: Studio; making: Making; chapters: Chapter[]; page: PageId; go: (to: PageId) => void }) {
  const { choice, content, known } = making
  const person = making.has('looks')
  const alone = useMemo(() => (known || person ? making.with() : null), [choice])
  const sitter = useMemo(() => (alone && person ? sitting(making, alone) : null), [alone])
  const numbers = useMemo(() => (alone && known ? numbersOf(alone.state, alone.ids[making.key]!, content).main : null), [alone])
  const now = useRef<HTMLButtonElement>(null)
  useEffect(() => { now.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [page])
  const kind = making.has('class') ? (choice.archetypes[0] ? content.archetype(choice.archetypes[0]).name : making.now.name) : ''
  return (
    <HeroFrame aria-label="My story" role="tab" face={sitter?.face ?? null} picture={sitter ? studio.pictureFrom(choice.portrait, sitter) : undefined} name={choice.name.trim() || 'No name yet'} open={!choice.name.trim()} on={page === 'story'} onPress={() => go('story')}
      lines={[`Level 1 ${kind}`, making.has('species') ? making.ancestry.name : 'Species still open']} numbers={NUMBERS.map(([key, label]) => ({ name: label, value: numbers?.find((it) => it.key === key)?.value.split(' / ').at(-1) ?? '–' }))}>
      <nav className="cs-list" aria-label="What there is to decide">
        {[...new Set(chapters.map((it) => it.group))].map((group) => <section key={group}><h3>{group}</h3>{chapters.filter((it) => it.group === group).map((it) => (
          <button key={it.id} ref={it.id === page ? now : undefined} type="button" role="tab" aria-selected={it.id === page} data-on={it.id === page || undefined} data-open={it.left > 0 || undefined} data-deed="Open" className="cs-chapter" onClick={() => go(it.id)}>
            <Glyph name={it.glyph} size="1.25em" /><span>{it.name}</span><em>{it.later ? 'Not there yet' : it.value ?? 'Still open'}</em>
            {it.later ? <i /> : it.left > 0 && it.value !== null ? <i className="cs-left" title={`${it.left} still open`}>{it.left}</i> : <Float on={it.left === 0} />}
          </button>
        ))}</section>)}
      </nav>
    </HeroFrame>
  )
}
