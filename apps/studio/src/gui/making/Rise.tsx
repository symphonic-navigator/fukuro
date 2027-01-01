// A hero goes up a level, on the same screen on which heroes are made: who it is on the left, always, and on the right the one thing somebody is at. Nothing is chosen
// at first but the skill points, which go on as before. All thinking is done in game/rising.ts and game/picking.ts; the plan waits on the desk until it is taken. Recipe: docs/cookbook/set-the-pace-of-levels.md.
import { Progress } from '@fukuro/game/ui'
import { type LevelUp } from '@fukuro/rules'
import { Cap, lightUp, Plank, Told } from '@fukuro/ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import { goTo } from '../../game/book.ts'
import { bracketsOf, grown } from '../../game/brackets.ts'
import { nextIn, type Chapter, type ChapterId } from '../../game/chapters.ts'
import { learnedOf, type LearnedGroup } from '../../game/learned.ts'
import { addRaise, alongWords, nextChoice, openWords, skillsAsBefore } from '../../game/level.ts'
import { numbersOf } from '../../game/numbers.ts'
import type { Card } from '../../game/picking.ts'
import { MEANS, pickChapter, pressRaise, raiseCards, Rising } from '../../game/rising.ts'
import { symbolOfClass } from '../../game/symbols.ts'
import { content, type Studio } from '../../studio.ts'
import { personOf, pictureOf } from '../../ui/people.tsx'
import { progressFor } from '../hero.ts'
import { FaceOf, Foot } from '../parts.tsx'
import { whoIsNext } from '../screen.ts'
import { Who } from '../Who.tsx'
import { Levels } from './Levels.tsx'
import { changed, FeatsPage, SkillsPage, SpellsPage, usePress } from './Lists.tsx'
import { ClassFacts, PickList, Steps, Swaps } from './Options.tsx'
import { leapIn, ListContext, lit, useLight, useStepBack, useLists, type Choosing } from './page.ts'
import { basics, Cards, ChapterList, ComesTo, Compare, Detail, Gifts, Head, HeroFrame, Option, Places } from './parts.tsx'
import './making.css'

const NOTHING: LevelUp = {}
/** So many steps can be taken back. */
const STEPS = 60
/** The class as it is written, without an archetype. */
const PLAIN = 'as-written'
/** The first page: what the level changes. */
type PageId = ChapterId | 'level'

export function LevelScreen({ studio, id }: { studio: Studio; id: string }) {
  const desk = studio.desk!
  const { state, shown, question } = studio.session!.snapshot
  const dialog = useRef<HTMLDialogElement>(null)
  const work = useRef<HTMLElement>(null)
  const up = desk.plans.get(id) ?? NOTHING
  const [past, setPast] = useState<readonly { id: string; up: LevelUp }[]>([])
  const [turned, setTurned] = useState<{ id: string; page: PageId } | null>(null)
  const [at, setAt] = useLight(dialog)
  const [said, setSaid] = useState<string | null>(null)
  const [levels, setLevels] = useState<{ cls: string; archetype: string | null } | null>(null)
  /** They are done, and others wait: what was just learned, and whether there are spells to choose for the day. */
  const [done, setDone] = useState<{ id: string; news: string; spells: boolean } | null>(null)
  /** Where somebody is while they choose: the first choice turns no page. */
  const place = useRef<PageId>('level')
  const plan = (next: LevelUp) => { setTurned({ id, page: place.current }); setPast((before) => [...before.slice(1 - STEPS), { id, up }]); desk.plan(id, Object.keys(next).length > 0 ? next : null) }
  const rising = useMemo(() => new Rising(state, content, id, up, plan), [state, id, up])
  const { chapters, started, sheet } = rising
  const learned = useMemo(() => learnedOf(state, content, id), [state, id])
  const count = learned.reduce((sum, it) => sum + it.list.length, 0)
  // It asks for nothing, so it is no chapter of the level: it only stands below them.
  const list: readonly Chapter[] = count === 0 ? chapters : [...chapters, { id: 'learned', name: 'Learned', group: 'Already there', glyph: 'book', value: String(count), left: 0 }]
  useEffect(() => { if (!dialog.current!.open) { dialog.current!.showModal(); dialog.current!.focus({ preventScroll: true }) } }, [])
  // What is left of an older level: the points go on as before here, too, and can be moved. With a class that is chosen now it happens by itself.
  useEffect(() => { if (!desk.plans.has(id) && sheet.classes.length === 0 && sheet.open.skills > 0) desk.plan(id, skillsAsBefore(state, content, id, NOTHING)) }, [id])
  // A chapter can go away with the class that brought it. Whoever has a level waiting begins with the class.
  const begin: PageId = chapters.some((it) => it.id === 'class' && it.left > 0) ? 'class' : 'level'
  const wanted = turned?.id === id ? turned.page : begin
  const here: PageId = wanted === 'level' || list.some((it) => it.id === wanted) ? wanted : 'level'
  place.current = here
  const next = nextIn(chapters, here)
  const open = chapters.filter((it) => it.left > 0).length
  const go = (page: PageId) => { setDone(null); setTurned({ id, page }); setAt(null); setSaid(null) }
  const onward = () => go(next && next.id !== here ? next.id : 'level')
  useEffect(() => { setSaid(null); setAt(null); setDone(null) }, [id])
  useEffect(() => {
    lightUp(work.current!.querySelector<HTMLElement>('[data-first]') ?? work.current!.querySelector<HTMLElement>('[role=tabpanel] button'), lit(studio))
    if (!lit(studio)) work.current!.scrollTop = 0
  }, [here, id, done])

  const calm = studio.tale?.roaming === true
  const wrong = !calm ? 'Levels are taken between the fights, while the party walks around.' : started && sheet.problem ? `${sheet.problem.charAt(0).toUpperCase()}${sheet.problem.slice(1)}.` : null
  const person = personOf(shown, id)
  const target = rising.level
  const label = up.into ? `Take level ${target}` : 'Keep these choices'
  const take = () => {
    if (!started || wrong) return setSaid(wrong ?? 'Choose something first.')
    const { after } = rising
    const no = studio.dress({ type: 'level-up', actor: id, ...up })
    if (no) return setSaid(no)
    setPast((before) => before.filter((it) => it.id !== id))
    setTurned(null)
    desk.plan(id, null)
    const news = up.into ? `${person.name} is level ${target}.` : `${person.name} has learned it.`
    // A companion goes up by itself, so it is said what that brought.
    const more = [news, ...sheet.along.map(alongWords)].join(' ')
    if (after === 'level') return setSaid(`${more} There is another level to take.`)
    if (waitingNow().length > 0) return setDone({ id, news: more, spells: after === 'spells' })
    if (after === 'spells' && goTo(studio, 'spells')) return studio.say(`${more} Choose the spells to have in mind.`)
    desk.open('hero')
    studio.say(more)
  }
  const waitingNow = () => { const { state: now } = studio.session!.snapshot; return whoIsNext(now, content, desk.party, id) }
  const others = done?.id === id ? whoIsNext(state, content, desk.party, id) : []
  const leave = (to: 'spells' | 'hero') => {
    const news = done!.news
    setDone(null)
    if (to === 'spells' && goTo(studio, 'spells')) return studio.say('Choose the spells to have in mind.')
    desk.open('hero')
    studio.say(news)
  }
  const mine = past.filter((it) => it.id === id)
  const undo = () => {
    const last = mine.at(-1)
    if (!last) return
    setPast(past.filter((it) => it !== last))
    setSaid(null)
    desk.plan(id, Object.keys(last.up).length > 0 ? last.up : null)
  }
  // Whoever came from a question goes back to it.
  const { inside, toList } = useStepBack(dialog)
  const near = here !== 'level' && inside && lit(studio)
  const back = () => (others.length > 0 ? leave('hero') : near ? toList() : here !== 'level' ? go('level') : question ? goTo(studio, null) : desk.open('hero'))
  const pad = studio.pad.active && !studio.pad.keys
  const many = desk.party.length > 1
  const lists: Choosing = { studio, who: rising, at, say: setSaid, leap: leapIn(dialog, studio) }
  const after = useMemo(() => (started ? rising.as().state : state), [rising])
  const numbers = useMemo(() => numbersOf(after, id, content).main, [after])
  const classes = after.creatures[id]!.progressions.filter((it) => it.id.startsWith('class.')).map((it) => `${content.progression(it.id).name} ${it.level}`).join(', ')
  const group = sheet.picks.find((it) => pickChapter(it) === here)
  return (
    <ListContext value={lists}>
      <dialog ref={dialog} tabIndex={-1} className="cs" aria-label={`${person.name} goes up a level`} data-chapter={here} data-ui-window="level"
        onCancel={(event) => { if (event.target !== dialog.current) return; event.preventDefault(); back() }}
        onClose={(event) => { if (event.target === dialog.current && dialog.current?.isConnected) dialog.current.showModal() }}>
        <HeroFrame aria-label="What changes" role="tab" face={person.face} picture={pictureOf(studio, person)} back={person.back} name={person.name} on={here === 'level'} onPress={() => go('level')}
          lines={[up.into ? <>Level {sheet.progress.level} → <b className="cs-new">{target}</b></> : `Level ${sheet.progress.level}`, classes]} numbers={basics(numbers)}>
          {many && <Who studio={studio} />}
          <ChapterList chapters={list} page={here} go={go} />
        </HeroFrame>
        <section className="cs-work" ref={work} key={`${id} ${here}`} aria-label={list.find((it) => it.id === here)?.name ?? 'What changes'}>
          {others.length > 0 ? <NextPage studio={studio} news={done!.news} others={others} spells={done!.spells} leave={leave} />
            : here === 'level' ? <Overview rising={rising} name={person.name} next={next?.name ?? null} wrong={wrong} label={label} onward={onward} take={take} again={() => plan(NOTHING)} />
            : here === 'class' ? <ClassPage rising={rising} onward={onward} levels={(cls) => setLevels({ cls, archetype: null })} /> : here === 'archetype' ? <ArchetypePage rising={rising} levels={(archetype) => setLevels({ cls: up.into!, archetype })} />
            : here === 'scores' ? <RaisePage rising={rising} /> : here === 'skills' ? <SkillsPage /> : here === 'feats' ? <FeatsPage /> : here === 'spells' ? <SpellsPage /> : here === 'learned' ? <LearnedPage groups={learned} />
            : group && <PickList group={group} {...rising.nameOf(group)} />}
        </section>
        <footer className="cs-end">
          <p role="status" className="cs-said">{said ?? (here === 'level' ? null : wrong)}</p>
          <div className="cs-ways" data-ui-skip>
            <button type="button" tabIndex={-1} className="cs-quiet" title="Take the last step back" disabled={mine.length === 0} data-ui-key="back" data-ui-keys="Z" data-ui-words={pad && mine.length > 0 ? 'Undo' : ''} onClick={undo}>Undo</button>
            {(here !== 'level' || (started && open === 0)) && (
              <button type="button" tabIndex={-1} className="cs-onward" data-ui-key={here === 'level' && !wrong ? undefined : 'y'} data-ui-words="" onClick={() => (here === 'level' ? take() : onward())}>
                <span>{open > 0 ? `${open} still open` : 'Nothing is open'}</span><b>{here === 'level' ? label : next && next.id !== here ? `Go on: ${next.name}` : 'What changes'} ›</b>{pad && <Cap name="y" type={studio.pad.type} />}
              </button>
            )}
          </div>
          <Foot studio={studio} plain />
        </footer>
        <button type="button" hidden data-ui-key="b" data-ui-words={others.length > 0 ? 'Done' : here === 'level' ? 'Back' : near ? 'To the list' : 'What changes'} onClick={back} />
        {/* The spells of several levels turn with the same two buttons. */}
        {many && here !== 'spells' && <><button type="button" hidden data-ui-key="lt" data-ui-words="Other hero" onClick={() => desk.next(-1)} /><button type="button" hidden data-ui-key="rt" data-ui-words="Other hero" onClick={() => desk.next(1)} /></>}
        {levels && <Levels studio={studio} content={content} name={content.progression(levels.cls).name} cls={levels.cls} archetype={levels.archetype} onClose={() => setLevels(null)} />}
      </dialog>
    </ListContext>
  )
}

/** Before it is taken: what it is now, and what it becomes. */
function Overview({ rising, name, next, wrong, label, onward, take, again }: { rising: Rising; name: string; next: string | null; wrong: string | null; label: string; onward: () => void; take: () => void; again: () => void }) {
  const { state, id, sheet: { progress, numbers, gains, along, open, classes }, chapters, started } = rising
  const { changes, fresh, beside } = useMemo(() => {
    if (!started) return { changes: [], fresh: [], beside: [] }
    const after = rising.as().state
    const withWorth = (who: string, list: typeof gains) => list.map((it) => ({ name: it.name, text: <><Told>{it.text}</Told><ComesTo of={bracketsOf(after, rising.content, who, it.pick)} /></> }))
    return {
      changes: grown(state, after, id, rising.content), fresh: withWorth(id, gains),
      beside: along.map((it) => ({ ...it, changes: it.from === 0 ? [] : grown(state, after, it.id, rising.content), fresh: withWorth(it.id, it.gains) })),
    }
  }, [rising])
  const left = [...(classes.length > 0 && !rising.cls ? ['the class'] : []), ...openWords(open)]
  const title = progress.level === 0 ? `${name} has no class` : rising.cls ? `${name}, level ${rising.level}` : classes.length > 0 ? `${name} goes up a level` : `${name}, level ${progress.level}`
  const link = state.creatures[id]?.link
  const master = link && state.creatures[link.to]?.name
  const later = master ? nextChoice(state, rising.content, id) : null
  const way = master ? null : progressFor(state, rising.content, id)
  return (
    <div className="cs-told cs-rise" role="tabpanel">
      <h2>{title}</h2>
      {progress.level === 0 && <p>Whoever has no class does not go up levels.</p>}
      {way && <Progress of={way} />}
      {progress.level > 0 && chapters.length === 0 && <p>{master ? `${name} goes up a level whenever ${master} does. There is nothing to choose right now${later === null ? '' : `, but there is at level ${later}`}.` : progress.next === null ? 'There is nothing left to learn.' : `${(progress.next - progress.experience).toLocaleString('en')} more experience, and ${name} goes up a level. Fights bring it, and so do quests, conversations, checks and discoveries.`}</p>}
      {started && <section><h3>What changes</h3>{numbers.length + gains.length + changes.length === 0 ? <p className="g-soft">No number yet.</p> : <Compare list={[...numbers.map((it) => ({ name: it.name, from: String(it.before), to: String(it.after) })), ...changes]} />}</section>}
      {gains.length > 0 && <section><h3>What is new</h3><Gifts list={fresh} /></section>}
      {beside.map((it) => (
        <section key={it.id}>
          <h3>{it.from === 0 ? `${it.name} comes along` : `${it.name} goes along to level ${it.level}`}</h3>
          <Compare list={[...it.numbers.map((n) => ({ name: n.name, from: String(n.before), to: String(n.after) })), ...it.changes]} />
          {it.from > 0 && it.gains.length > 0 && <Gifts list={it.fresh} />}
          <p className="g-soft">{it.open ? `Afterwards there is something to choose for ${it.name}.` : it.next === null ? `There is nothing to choose for ${it.name}.` : `There is nothing to choose for ${it.name} yet. At level ${it.next} there is.`}</p>
        </section>
      ))}
      {left.length > 0 && <p className="g-soft">Still to choose: {left.join(', ')}.{started ? ' It can wait.' : ''}</p>}
      {wrong && <p className="g-bad" role="status">{wrong}</p>}
      {chapters.length > 0 && (
        <div className="cs-planks">
          {next && <Plank data-first="" onClick={onward}>{`Go on: ${next}`}</Plank>}
          {started && <Plank {...(next ? {} : { 'data-first': '' })} disabled={wrong !== null} title={wrong ?? ''} cap={wrong === null ? 'y' : null} onClick={take}>{label}</Plank>}
          {started && <button type="button" className="cs-quiet" onClick={again}>Start over</button>}
        </div>
      )}
      {/* The same button as below at the right, with its name in the line of hints. */}
      {started && !wrong && <button type="button" hidden data-ui-key="y" data-ui-words={label} onClick={take} />}
      {started && <button type="button" hidden data-ui-key="x" data-ui-words="Start over" onClick={again} />}
    </div>
  )
}

/** Somebody is done. Who goes up next is for the player to say. */
function NextPage({ studio, news, others, spells, leave }: { studio: Studio; news: string; others: readonly string[]; spells: boolean; leave: (to: 'spells' | 'hero') => void }) {
  const { state } = studio.session!.snapshot
  return (
    <div className="cs-told cs-rise cs-next" role="tabpanel">
      <h2>Who is next?</h2>
      <p role="status">{news}</p>
      <div className="cs-next-ones">{others.map((id, i) => {
        const person = personOf(state, id)
        const level = progressFor(state, content, id)
        const rises = level !== null && level.ready > 0
        return <Option key={id} at={id} name={person.name} face={<FaceOf studio={studio} person={person} />} text={rises ? `Level ${level.level} → ${level.level + 1}` : 'Something is still to be chosen'} on={false} first={i === 0} deed="Go up" onPick={() => studio.desk!.select(id)} />
      })}</div>
      <div className="cs-planks">
        {spells && <Plank onClick={() => leave('spells')}>Choose the spells of the day</Plank>}
        <button type="button" className="cs-quiet" onClick={() => leave('hero')}>That is all for now</button>
      </div>
    </div>
  )
}

/** In which class. Theirs come first, and none is chosen for them. */
function ClassPage({ rising, onward, levels }: { rising: Rising; onward: () => void; levels: (cls: string) => void }) {
  const { at, say, leap } = useLists()
  const { sheet: { classes }, picks, content } = rising
  const cards = classes.map((it): Card => ({ id: it.id, name: it.name, text: it.text, glyph: symbolOfClass(it.id, content), group: it.level > 1 ? 'Go on' : 'Something new', tags: [], on: picks.into === it.id, because: null }))
  const looked = classes.find((it) => it.id === at) ?? rising.cls
  return (
    <>
      <Head title="Class">What this level is spent on. Another class begins at its first level.</Head>
      <div className="cs-two">
        <div className="cs-main"><Cards groups={['Go on', 'Something new'].map((name) => ({ name, cards: cards.filter((it) => it.group === name) })).filter((it) => it.cards.length > 0)} empty="" notes={new Map(classes.map((it) => [it.id, `Level ${it.level}`]))} deedOf={(it) => (it.on ? 'Go on' : 'Choose')} onPick={(id) => { if (picks.into === id) return onward(); rising.rise(id); leap() }} /></div>
        <Detail idle={!looked}>{looked ? <><h3>{looked.name}, level {looked.level}</h3><Brings rising={rising} cls={looked.id} /><ClassFacts content={content} cls={looked.id} /><Plank data-ui-skip className="cs-all" onClick={() => levels(looked.id)}>All levels</Plank></> : <p className="g-soft">Nothing is chosen for you here.</p>}</Detail>
      </div>
      <button type="button" hidden data-ui-key="x" data-ui-words="All levels" onClick={() => (looked ? levels(looked.id) : say('Put the light on a class first.'))} />
    </>
  )
}
function Brings({ rising, cls }: { rising: Rising; cls: string }) {
  const steps = rising.brings(rising.sheet.classes.find((it) => it.id === cls)!)
  if (steps.length === 0) return <p className="g-soft">Better in what they do already, and skill points.</p>
  return <><h4>This level brings</h4><Steps steps={steps} /></>
}
function ArchetypePage({ rising, levels }: { rising: Rising; levels: (archetype: string | null) => void }) {
  const { at, leap } = useLists()
  const { archetypes, picks, content } = rising
  const cls = rising.cls!
  const chosen = picks.archetypes ?? []
  const card = (id: string, name: string, text: string, on: boolean): Card => ({ id, name, text, glyph: symbolOfClass(cls.id, content), group: '', tags: [], on, because: null })
  const cards = [card(PLAIN, `${cls.name}, as written`, 'Everything the class has, and nothing swapped.', chosen.length === 0), ...archetypes.map((it) => card(it.id, it.name, it.text, chosen.includes(it.id)))]
  const looked = cards.find((it) => it.id === at) ?? cards.find((it) => it.on)!
  const which = looked.id === PLAIN ? null : looked.id
  return (
    <>
      <Head title="Archetype">A class with some of its abilities swapped for others. Nobody needs one.</Head>
      <div className="cs-two">
        <div className="cs-main"><Cards groups={[{ name: '', cards }]} empty="" onPick={(id) => { rising.archetype(id === PLAIN ? null : id); leap() }} /></div>
        <Detail><h3>{looked.name}</h3><p><Told>{looked.text}</Told></p>{which && <Swaps content={content} cls={cls.id} archetype={which} />}<Plank data-ui-skip className="cs-all" onClick={() => levels(which)}>All levels</Plank></Detail>
      </div>
      <button type="button" hidden data-ui-key="x" data-ui-words="All levels" onClick={() => levels(which)} />
    </>
  )
}
/** What they had before this level, to look things up while choosing. */
function LearnedPage({ groups }: { groups: readonly LearnedGroup[] }) {
  const { at } = useLists()
  const looked = groups.flatMap((it) => it.list).find((it) => it.id === at)
  return (
    <>
      <Head title="Learned">Feats, and what class, species and background have brought so far.</Head>
      <div className="cs-two">
        <div className="cs-main"><Cards groups={groups.map(({ title, list }) => ({ name: title, cards: list.map(({ id, name, text, glyph }): Card => ({ id, name, text, glyph, group: title, tags: [], on: false, because: null })) }))} empty="" deedOf={() => ''} onPick={() => {}} /></div>
        <Detail idle={!looked}>{looked ? <><h3>{looked.name}</h3>{looked.from && <p className="g-soft">{looked.from}</p>}<p><Told>{looked.text}</Told><ComesTo of={looked.comesTo} /></p></> : <p className="g-soft">Put the light on something to read about it.</p>}</Detail>
      </div>
    </>
  )
}
/** An ability goes up. */
function RaisePage({ rising }: { rising: Rising }) {
  const { at } = useLists()
  const press = usePress()
  const { sheet, picks, content } = rising
  const cards = raiseCards(sheet)
  const pick = (id: string) => void press(pressRaise(picks, sheet, id))
  const row = sheet.raises.rows.find((it) => it.id === at)
  const card = cards.find((it) => it.id === at)
  const more = useMemo(() => {
    if (!row || sheet.open.raises === 0) return []
    const did = pressRaise(picks, sheet, row.id)
    return 'plan' in did ? changed(rising.as(), rising.as(did.plan), content) : []
  }, [rising, at])
  return (
    <>
      <Head title="Abilities">One more, and it stays.</Head>
      <div className="cs-two">
        <div className="cs-main">
          <Places places={[{ name: 'Points', room: sheet.raises.room, filled: cards.flatMap((it) => Array.from({ length: sheet.raises.rows.find((r) => r.id === it.id)!.now }, () => it)) }]} onOut={(id) => rising.plan(addRaise(picks, id as 'str', -1))} />
          <Cards groups={[{ name: '', cards }]} empty="" notes={new Map(sheet.raises.rows.map((it) => [it.id, String(it.had + it.now)]))} onPick={pick} />
        </div>
        <Detail idle={!card}>{card && row ? <><h3>{card.name}</h3><p>{MEANS[row.id as 'str']}</p><p className="cs-total">{row.had + row.now}</p>{sheet.open.raises > 0 && more.length === 0 && <p className="g-soft">On its own it changes no basic number: every second point counts.</p>}<Compare list={more} /></> : <p className="g-soft">Put the light on an ability.</p>}</Detail>
      </div>
    </>
  )
}
