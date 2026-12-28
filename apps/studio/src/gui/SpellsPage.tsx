// Preparing spells: on the left the slots of the day, in the middle what can go into them, on the right what the light is on.
// What the buttons do is written in game/spells.ts, and what the page knows comes from packages/crpg/src/spells.ts.
import { LONGEST_LIST_NAME, lineOf, type SpellCopy, type SpellLine, type SpellPage } from '@fukuro/crpg'
import { Facts, Glyph, hears, lightUp, Row, useHand } from '@fukuro/ui'
import { useLayoutEffect, useRef } from 'react'
import type { SpellDesk } from '../game/spells.ts'
import { symbolOfAction } from '../game/symbols.ts'
import { content, type Studio } from '../studio.ts'
import { NameIt, Question } from './Asking.tsx'
import type { PageProps } from './Book.tsx'
import { Foot } from './parts.tsx'
import { Who } from './Who.tsx'

const levelName = (level: number) => (level === 0 ? 'Cantrips' : `Level ${level}`)
const SpellMark = ({ spell, size }: { spell: string; size: number }) => { const { glyph, color } = symbolOfAction(content.action(spell), content); return <Glyph name={glyph} color={color} size={size} /> }
/** Waits for the next night. */
const Moon = () => <svg className="g-moon" viewBox="0 0 24 24" aria-hidden><path d="M15 3A9.500 9.500 0 1 0 21 15.500 8 8 0 0 1 15 3Z" /></svg>
/** By level, the highest on top. */
const fromTop = <T,>(levels: readonly T[][]): { level: number; all: T[] }[] => levels.map((all, level) => ({ level, all })).filter((l) => l.all.length > 0).reverse()

export function SpellsPage({ studio, id }: PageProps) {
  const desk = studio.desk!
  const { spells } = desk
  const { page } = spells
  const hand = useHand()
  const list = useRef<HTMLElement | null>(null)
  const slots = useRef<HTMLElement>(null)
  const ids = page ? [...page.copies.map((c) => c.item), ...fromTop(page.lines).flatMap((l) => l.all.map((it) => it.spell))] : []
  const chosen = desk.chosen !== null && ids.includes(desk.chosen) ? desk.chosen : ids[0] ?? null
  const line = page ? lineOf(page, chosen) : null
  const copy = page?.copies.find((c) => c.item === chosen) ?? null
  const level = line ? line.goes ?? line.level : copy?.level ?? null
  const rowOf = (it: string | null) => [...(list.current?.querySelectorAll<HTMLElement>('[data-about]') ?? [])].find((row) => row.dataset['about'] === it)
  // The slots go along with the light, however many there are. Only this column moves, and nothing around it.
  useLayoutEffect(() => {
    const [box, part] = [slots.current, slots.current?.querySelector<HTMLElement>(`[data-level="${level}"]`)]
    if (!box || !part) return
    const [b, p] = [box.getBoundingClientRect(), part.getBoundingClientRect()]
    if (p.top < b.top) box.scrollTop += p.top - b.top
    else if (p.bottom > b.bottom) box.scrollTop += Math.min(p.bottom - b.bottom, p.top - b.top)
  }, [level, id, page?.book])
  // A scroll that was copied leaves the list: the light goes to the spell it has brought.
  const copies = page?.copies.length ?? 0
  const before = useRef(copies)
  useLayoutEffect(() => { if (copies !== before.current) lightUp(rowOf(desk.chosen), studio.pad.active); before.current = copies }, [copies])
  if (!page) return (
    <div className="g-page" data-page="spells">
      <header className="g-spells-head"><Who studio={studio} /></header>
      <p className="g-none">{studio.session!.snapshot.shown.creatures[id]!.name} prepares no spells.</p>
      <Foot studio={studio} plain />
    </div>
  )
  /** To the next level, from wherever the light is. */
  const leap = (way: 1 | -1) => {
    const parts = [...list.current!.querySelectorAll('section')]
    const now = parts.findIndex((part) => part.contains(rowOf(chosen) ?? null))
    const next = parts[(now + way + parts.length) % parts.length]?.querySelector<HTMLElement>('[data-about]')
    desk.choose(next?.dataset['about'] ?? null)
    lightUp(next, studio.pad.active)
  }
  const books = spells.booksOf(id)
  const empty = page.slots.flat().filter((s) => s.spell === null).length
  return (
    <div className="g-page" data-page="spells">
      <header className="g-spells-head">
        <Who studio={studio} />
        {books.length > 1 && <div className="g-spells-books">{books.map((book) => <button key={book} type="button" className="btn" aria-pressed={book === page.book} data-deed="Open this book" onClick={() => spells.turnBook(book)}>{content.progression(book).name}</button>)}</div>}
        <p className="g-spells-day" data-fresh={(page.fresh && !spells.problem) || undefined}>{spells.problem ?? (page.fresh ? 'No spell cast today: every change is ready at once.' : <><Moon />Already cast today: what you swap waits for the next night.</>)}</p>
        <span className="g-spells-acts" data-ui-skip>
          {spells.canUndo && <button type="button" tabIndex={-1} className="btn" title="Takes the last change back (Z)" onClick={() => spells.undo()}>{hand !== 'pad' && <kbd className="ui-key">Z</kbd>} Undo</button>}
          <button type="button" tabIndex={-1} className="btn" title="What everybody prepares, under a name" onClick={() => spells.open(true)}>Lists</button>
        </span>
      </header>
      <aside className="g-slots" ref={slots} data-ui-skip aria-label="Prepared">
        <header><h2>Prepared</h2><p>{empty === 0 ? 'Every slot is filled' : empty === 1 ? 'One slot is empty' : `${empty} slots are empty`}</p></header>
        {fromTop(page.slots).map(({ level: l, all }) => (
          <section key={l} data-level={l} data-here={(line !== null && line.goes === l) || undefined}>
            <h3>{levelName(l)}<small>{all.filter((s) => s.spell).length} of {all.length}</small></h3>
            <div>{all.map(({ spell, ready }, i) => (
              <button key={i} type="button" tabIndex={-1} className="g-spell-slot" data-empty={spell === null || undefined} data-lit={(spell !== null && spell === chosen) || undefined} data-waits={!ready || undefined}
                title={spell ? `${content.action(spell).name}${ready ? '' : ', after the next night'}. A click takes it out.` : ready ? 'Empty, and can be filled today' : 'Empty until the next night'}
                onClick={() => { if (spell) { desk.choose(spell); spells.less(spell, l) } }}>{spell && <SpellMark spell={spell} size={26} />}{!ready && <Moon />}</button>
            ))}</div>
          </section>
        ))}
      </aside>
      <section className="g-spells" ref={(it) => { list.current = it; return hears({ 'ui-turn': leap })(it) }} data-ui-group="spells" data-ui-stick aria-label={page.name}>
        <header><h2>{page.written ? 'Spellbook' : `${page.name} spells`}</h2><p>{page.written ? `What ${studio.session!.snapshot.shown.creatures[id]!.name} has written down` : 'All of the list'}. A press puts one into a slot.</p></header>
        {page.copies.length > 0 && <section><h3>Scrolls that fit into the book</h3>{page.copies.map((it) => <CopyRow key={it.item} studio={studio} it={it} on={it.item === chosen} start={it.item === chosen} />)}</section>}
        {fromTop(page.lines).map(({ level: l, all }) => <section key={l}><h3>{l === 0 ? 'Cantrips, as often as you like' : levelName(l)}</h3>{all.map((it) => <SpellRow key={it.spell} studio={studio} line={it} on={it.spell === chosen} />)}</section>)}
        {page.missing.length > 0 && <p className="g-soft g-spells-missing">Not in the book yet: {page.missing.join(', ')}. A new level or a scroll brings them.</p>}
      </section>
      <About page={page} line={line} copy={copy} name={studio.session!.snapshot.shown.creatures[id]!.name} />
      {line && line.level > 0 && <button type="button" hidden data-ui-key="x" data-ui-words="One less" disabled={line.count === 0} onClick={() => spells.less(line.spell)} />}
      <button type="button" hidden data-ui-key="y" data-ui-words="Lists" onClick={() => spells.open(true)} />
      <button type="button" hidden data-ui-key="rs" data-ui-words="Next level" onClick={() => leap(1)} />
      <button type="button" hidden data-ui-key="back" data-ui-words={hand === 'pad' && spells.canUndo ? 'Undo' : ''} onClick={() => spells.undo()} />
      <Said spells={spells} />
      <Foot studio={studio} plain />
      {spells.naming !== null && spells.lists[spells.naming] ? <NameIt key={spells.naming} studio={studio} title="Name of the list" value={spells.lists[spells.naming]!.name} most={LONGEST_LIST_NAME} onDone={(name) => (name === null ? spells.name(null) : spells.rename(spells.naming!, name))} />
        : spells.listing && <Lists studio={studio} />}
    </div>
  )
}
/** What came of the last press. What was said before this part was there is old news. */
function Said({ spells: { said } }: { spells: SpellDesk }) {
  const old = useRef(said?.key)
  return <div role="status">{said && said.key !== old.current && <p key={said.key} className="g-spells-said">{said.text}</p>}</div>
}
/** The mouse chooses by pointing, a finger with its press, and the light by itself. */
const pointing = (studio: Studio, about: string) => ({ 'data-about': about, onPointerEnter: (e: React.PointerEvent) => { if (e.pointerType !== 'touch' && !studio.pad.active) studio.desk!.choose(about) } })
function CopyRow({ studio, it, on, start }: { studio: Studio; it: SpellCopy; on: boolean; start: boolean }) {
  return <Row className="g-spell" on={on} {...pointing(studio, it.item)} data-ui-start={start ? '' : undefined} data-deed="Copy into the book" onClick={() => studio.desk!.spells.copy(it.item)}><SpellMark spell={it.spell} size={26} /><span className="words"><b>{it.name}</b></span><small>Level {it.level}</small><Glyph name="scroll" size={24} /></Row>
}
function SpellRow({ studio, line: { spell, name, level, count, ready, goes }, on }: { studio: Studio; line: SpellLine; on: boolean }) {
  const desk = studio.desk!
  const { spells } = desk
  const by = (way: 1 | -1) => { desk.choose(spell); if (level === 0 && (way > 0) === count > 0) return; way > 0 ? spells.more(spell) : spells.less(spell) }
  const step = (way: 1 | -1) => <i role="button" aria-label={`One ${name} ${way > 0 ? 'more' : 'less'}`} data-off={(way > 0 ? goes === null : count === 0) || undefined} onClick={(e) => { e.stopPropagation(); by(way) }}>{way > 0 ? '+' : '−'}</i>
  return (
    <Row className="g-spell" on={on} data-in={count > 0 || undefined} {...pointing(studio, spell)} data-ui-start={on ? '' : undefined} data-ui-turn data-deed={level > 0 ? 'One more' : count > 0 ? 'Take out' : 'Choose'} ref={hears({ 'ui-turn': by })} onClick={() => { desk.choose(spell); spells.press(spell) }}>
      <SpellMark spell={spell} size={26} /><span className="words"><b>{name}</b></span>
      {on && goes !== null && goes > level && <small className="g-spell-up">into level {goes}</small>}
      {level === 0 ? <small className="g-spell-in">{count > 0 && 'Chosen'}</small> : <span className="g-spell-count">{step(-1)}<b data-none={count === 0 || undefined}>{count}{count > ready && <Moon />}</b>{step(1)}</span>}
    </Row>
  )
}
const SAVES = { fort: 'Fortitude', ref: 'Reflex', will: 'Will' }
function About({ page, line, copy, name }: { page: SpellPage; line: SpellLine | null; copy: SpellCopy | null; name: string }) {
  const it = line ?? copy
  if (!it) return <aside className="g-about" />
  const action = content.action(it.spell)
  const { glyph, color } = symbolOfAction(action, content)
  const facts: [string, string][] = [['School', action.spell!.school.replace(/^./, (c) => c.toUpperCase())]]
  if (action.save && line?.dc) facts.push([action.save.harmless ? 'Save (harmless)' : 'Save', `${SAVES[action.save.type]} ${line.dc}`])
  const waits = line ? line.count - line.ready : 0
  return (
    <aside className="g-about" data-ui-scroll>
      <Facts glyph={glyph} color={color} name={action.name} line={it.level === 0 ? 'Cantrip' : `Level ${it.level}`} text={action.text} facts={facts}>
        {copy && <p className="g-spells-note" data-good>Copying it uses up the scroll. From then on {name} can prepare it every day.</p>}
        {line?.level === 0 && <p className="g-spells-note" data-good={line.count > 0 || undefined}>{line.count > 0 ? 'Chosen. It can be cast as often as you like.' : 'Can be cast as often as you like, so once is enough.'}</p>}
        {line && line.level > 0 && <p className="g-spells-note" data-good={line.atOnce || undefined}>{line.goes === null ? `No slot is free from level ${line.level} on.` : `One more ${line.goes > line.level ? `goes into level ${line.goes}` : 'fits'}${line.atOnce ? ' and is ready at once.' : ', and is ready after the next night.'}`}</p>}
        {line && line.level > 0 && waits > 0 && <p className="g-spells-note"><Moon /> {waits === 1 ? 'One of them waits' : `${waits} of them wait`} for the next night{page.fresh ? '' : ', cast or swapped'}.</p>}
      </Facts>
    </aside>
  )
}
/** Plans for everybody at once. */
function Lists({ studio }: { studio: Studio }) {
  const desk = studio.desk!
  const { spells } = desk
  const { lists } = spells
  const pointed = desk.chosen?.startsWith('list:') ? desk.chosen.slice('list:'.length) : '0'
  const pick = pointed === 'new' || lists.length === 0 ? null : Math.min(Number(pointed), lists.length - 1)
  const changes = pick === null ? [] : spells.differences(pick)
  const hand = useHand()
  const act = (key: string, words: string, run: () => void) => <button type="button" className="btn" tabIndex={-1} data-ui-skip data-ui-key={key} data-ui-words={words} disabled={pick === null} onClick={run}>{words}</button>
  return (
    <Question studio={studio} className="g-lists" title="Lists" note="One press lays out the spells of everybody." onClose={() => spells.open(false)}>
      <div className="g-lists-in">
        <div className="g-lists-all" data-ui-group="lists">
          {lists.map((it, i) => {
            const n = spells.differences(i).flatMap((d) => d.changes).reduce((sum, c) => sum + Math.max(0, c.by), 0)
            const same = spells.differences(i).every((d) => d.changes.length === 0)
            return <Row key={i} on={i === pick} {...pointing(studio, `list:${i}`)} data-first={i === 0 ? '' : undefined} data-deed="Lay it out" onClick={() => spells.take(i)}><Glyph name="scroll" size={24} /><span className="words"><b>{it.name}</b></span><small>{same ? 'As it is now' : n === 0 ? 'Takes some out' : `${n} to change`}</small></Row>
          })}
          <Row on={pick === null} {...pointing(studio, 'list:new')} data-first={lists.length === 0 ? '' : undefined} data-deed="Keep it" onClick={() => spells.keep()}><Glyph name="star" size={24} /><span className="words"><b>Keep what lies in the slots now</b></span><small>New list</small></Row>
        </div>
        <div className="g-lists-changes" data-ui-scroll>
          {pick === null ? <p className="g-soft">A list holds what {spells.people.map((who) => studio.session!.snapshot.shown.creatures[who]!.name).join(' and ')} prepared, under a name you give it. Later one press brings it back.</p>
            : <><div className="g-lists-acts">{act('x', 'Keep the slots here', () => spells.keep(pick))}{act('y', 'Rename', () => spells.name(pick))}{act('rs', 'Remove', () => spells.remove(pick))}</div>
              {changes.length === 0 && <p className="g-soft">Nobody of this list is with you.</p>}
              {changes.map(({ who, name, changes: all }) => <section key={who}><h4>{name}</h4>{all.length === 0 ? <p className="g-soft">Nothing changes.</p> : <ul>{all.map(({ spell, by }) => <li key={spell} data-in={by > 0 || undefined}><SpellMark spell={spell} size={20} /><span>{content.action(spell).name}</span><b>{by > 0 ? '+' : '−'}{Math.abs(by)}</b></li>)}</ul>}</section>)}</>}
        </div>
      </div>
      {spells.canUndo && <button type="button" hidden data-ui-key="back" data-ui-words={hand === 'pad' ? 'Undo' : ''} onClick={() => spells.undo()} />}
      <Said spells={spells} />
    </Question>
  )
}
