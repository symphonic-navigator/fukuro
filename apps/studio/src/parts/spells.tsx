/** @jsxImportSource @fukuro/game */
// Preparing spells: on the left the slots of the day, in the middle what can go into them, on the right what the light is on.
import { definePart, type Pages, type PartProps, type Spell } from '@fukuro/game'
import { useLayoutEffect, useRef } from '@fukuro/game/react'
import { Facts, Glyph, hears, lightUp, NameIt, Page, Question, Row, Sign, useHand, Who, type GlyphName, Key } from '@fukuro/game/ui'

type Data = Pages['spells']['data']
type Orders = Pages['spells']['orders']
interface Point { chosen: string | null; choose(key: string): void }
const large = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`
const levelName = (level: number) => `Level ${level}`
/** Waits for the next night. */
const Moon = () => <svg className="g-moon" viewBox="0 0 24 24" aria-hidden><path d="M15 3A9.500 9.500 0 1 0 21 15.500 8 8 0 0 1 15 3Z" /></svg>
/** The mouse chooses by pointing, a finger with its press, and the light by itself. */
function usePointing(choose: (key: string) => void) {
  const mouse = useHand() === 'mouse'
  return (about: string) => ({ 'data-about': about, onPointerEnter: (e: { pointerType: string }) => { if (e.pointerType !== 'touch' && mouse) choose(about) } })
}

function Spells({ data, orders, party, selected, chosen, choose }: PartProps<'spells'>) {
  const { book, books, written, holder, fresh, problem, slots, levels, scrolls, missing, always, known, now, canUndo, plans, naming } = data
  const hand = useHand()
  const pointing = usePointing(choose)
  const list = useRef<HTMLElement | null>(null)
  const prepared = useRef<HTMLElement>(null)
  const name = party.find((it) => it.id === selected)?.name ?? ''
  const spell = levels.flatMap((l) => l.spells).find((it) => it.id === now)
  const level = spell ? spell.goes ?? spell.level : scrolls.find((it) => it.id === now)?.level ?? null
  const rowOf = (it: string | null) => [...(list.current?.querySelectorAll<HTMLElement>('[data-about]') ?? [])].find((row) => row.dataset['about'] === it)
  // The slots go along with the light, however many there are. Only this column moves, and nothing around it.
  useLayoutEffect(() => {
    const [box, part] = [prepared.current, prepared.current?.querySelector<HTMLElement>(`[data-level="${level}"]`)]
    if (!box || !part) return
    const [b, p] = [box.getBoundingClientRect(), part.getBoundingClientRect()]
    if (p.top < b.top) box.scrollTop += p.top - b.top
    else if (p.bottom > b.bottom) box.scrollTop += Math.min(p.bottom - b.bottom, p.top - b.top)
  }, [level, selected, book?.id])
  // A scroll that was copied leaves the list: the light goes to the spell it has brought.
  const before = useRef(scrolls.length)
  useLayoutEffect(() => { if (scrolls.length !== before.current) lightUp(rowOf(chosen), hand !== 'mouse'); before.current = scrolls.length }, [scrolls.length])
  if (!book && known.length > 0) return <Known data={data} orders={orders} name={name} pointing={pointing} />
  if (!book) return <Page name="spells"><header className="g-spells-head"><Who /></header><p className="g-none">{name} casts no spells.</p></Page>
  /** To the next level, from wherever the light is. */
  const leap = (way: 1 | -1) => {
    const parts = [...list.current!.querySelectorAll('section')]
    const at = parts.findIndex((part) => part.contains(rowOf(now) ?? null))
    const next = parts[(at + way + parts.length) % parts.length]?.querySelector<HTMLElement>('[data-about]')
    choose(next?.dataset['about'] ?? null)
    lightUp(next, hand !== 'mouse')
  }
  // Held, so that nobody pays for a scroll by accident.
  const first = data.makes[0]?.because === null ? data.makes[0] : null
  const empty = slots.flatMap((l) => l.slots).filter((s) => s.spell === null).length
  return (
    <Page name="spells">
      <header className="g-spells-head">
        <Who />
        {books.length > 1 && <div className="g-spells-books">{books.map((it) => <button key={it.id} type="button" className="btn" aria-pressed={it.id === book.id} data-deed="Open this book" onClick={() => orders.openBook(it.id)}>{it.name}</button>)}</div>}
        <p className="g-spells-day" data-fresh={(fresh && !problem) || undefined}>{problem ?? (fresh ? 'No spell cast today: every change is ready at once.' : <><Moon />Already cast today: what you swap waits for the next night.</>)}</p>
        <span className="g-spells-acts" data-ui-skip>
          {canUndo && <button type="button" tabIndex={-1} className="btn" title="Takes the last change back (Z)" onClick={() => orders.undo()}>{hand !== 'pad' && <Key>Z</Key>} Undo</button>}
          <button type="button" tabIndex={-1} className="btn" title="What everybody prepares, under a name" onClick={() => orders.openPlans(true)}>Lists</button>
        </span>
      </header>
      <aside className="g-slots" ref={prepared} data-ui-skip aria-label="Prepared">
        <header><h2>Prepared</h2><p>{empty === 0 ? 'Every slot is filled' : empty === 1 ? 'One slot is empty' : `${empty} slots are empty`}</p></header>
        {slots.map(({ level: l, slots: all }) => (
          <section key={l} data-level={l} data-here={spell?.goes === l || undefined}>
            <h3>{levelName(l)}<small>{all.filter((s) => s.spell).length} of {all.length}</small></h3>
            <div>{all.map(({ spell: it, ready, more, only }, i) => (
              <button key={i} type="button" tabIndex={-1} className="g-spell-slot" data-empty={it === null || undefined} data-lit={(it !== null && it.id === now) || undefined} data-waits={!ready || undefined} data-more={more || undefined} data-only={only !== null || undefined}
                title={it ? `${it.name}${more ? ', which takes more than one slot' : ''}${ready ? '' : ', after the next night'}. A click takes it out.` : `${only ? `Only for ${only}. ` : ''}${ready ? 'Empty, and can be filled today' : 'Empty until the next night'}`}
                onClick={() => { if (it) { choose(it.id); orders.less(it.id, l) } }}>{it && <Sign of={it} size={26} />}{only !== null && <small>{only}</small>}{!ready && <Moon />}</button>
            ))}</div>
          </section>
        ))}
      </aside>
      <section className="g-spells" ref={(it) => { list.current = it; return hears({ 'ui-turn': leap })(it) }} data-ui-group="spells" data-ui-stick aria-label={book.name}>
        <header><h2>{written ? large(holder) : `${book.name} spells`}</h2><p>{written ? (holder === 'spellbook' ? `What ${name} has written down` : `What the ${holder} keeps in mind for ${name}`) : 'All of the list'}. A press puts one into a slot.</p></header>
        {scrolls.length > 0 && <section><h3>Scrolls for the {holder === 'spellbook' ? 'book' : holder}</h3>{scrolls.map((it) => (
          <Row key={it.id} className="g-spell" on={it.id === now} {...pointing(it.id)} data-ui-start={it.id === now ? '' : undefined} data-deed={holder === 'spellbook' ? 'Copy into the book' : `Teach the ${holder}`} onClick={() => orders.press(it.id)}><Sign of={it} size={26} /><span className="words"><b>{it.name}</b></span><small>Level {it.level}</small><Glyph name="scroll" size={24} /></Row>
        ))}</section>}
        {levels.map(({ level: l, spells }) => <section key={l}><h3>{levelName(l)}</h3>{spells.map((it) => <Line key={it.id} spell={it} on={it.id === now} orders={orders} choose={choose} pointing={pointing(it.id)} />)}</section>)}
        {always.length > 0 && <p className="g-soft g-spells-missing">Cantrips are always there and need no slot: {always.join(', ')}.</p>}
        {missing.length > 0 && <p className="g-soft g-spells-missing">Not {holder === 'spellbook' ? 'in the book' : `known to the ${holder}`} yet: {missing.join(', ')}. A new level or a scroll brings them.</p>}
      </section>
      <About data={data} orders={orders} spell={spell} name={name} />
      {spell && <button type="button" hidden data-ui-key="x" data-ui-words="One less" disabled={spell.count === 0} onClick={() => orders.less(spell.id)} />}
      <button type="button" hidden data-ui-key="y" data-ui-words="Lists" data-ui-hold={first ? 'Make it' : undefined} ref={hears({ 'ui-hold': () => first && orders.make(first.id) })} onClick={() => orders.openPlans(true)} />
      <button type="button" hidden data-ui-key="rs" data-ui-words="Next level" onClick={() => leap(1)} />
      <button type="button" hidden data-ui-key="back" data-ui-words={hand === 'pad' && canUndo ? 'Undo' : ''} onClick={() => orders.undo()} />
      <Said data={data} />
      {naming ? <NameIt key={naming.plan} title="Name of the list" value={naming.name} most={naming.longest} onDone={(to) => orders.rename(to)} /> : plans && <Plans data={data} plans={plans} orders={orders} chosen={chosen} choose={choose} />}
    </Page>
  )
}
/** For those who prepare nothing: what they know, and the power that is left for today. */
function Known({ data, orders, name, pointing }: { data: Data; orders: Orders; name: string; pointing: (about: string) => object }) {
  const { known, now, about } = data
  return (
    <Page name="spells">
      <header className="g-spells-head"><Who /><p className="g-spells-day" data-fresh>{name} prepares nothing, and decides at every cast which spell it is.</p></header>
      <aside className="g-slots" data-ui-skip aria-label="Left today">
        <header><h2>Left today</h2><p>A night brings all of it back</p></header>
        {known.flatMap((book) => book.levels.filter((it) => it.of > 0).map(({ level, left, of }) => (
          <section key={`${book.id} ${level}`}><h3>{levelName(level)}<small>{left} of {of}</small></h3><div className="g-spell-power">{Array.from({ length: of }, (_, i) => <i key={i} data-left={i < left || undefined} />)}</div></section>
        )))}
      </aside>
      <section className="g-spells" data-ui-group="spells" data-ui-stick aria-label="Known spells">
        {known.map((book) => (
          <div key={book.id}>
            <header><h2>{book.name} spells</h2><p>What {name} knows by heart. A new level brings more.</p></header>
            {book.levels.filter((it) => it.spells.length > 0).map(({ level, spells }) => <section key={level}><h3>{levelName(level)}</h3>{spells.map((it) => (
              <Row key={it.id} className="g-spell" data-in on={it.id === now} {...pointing(it.id)} data-ui-start={it.id === now ? '' : undefined}><Sign of={it} size={26} /><span className="words"><b>{it.name}</b></span></Row>
            ))}</section>)}
            {book.always.length > 0 && <p className="g-soft g-spells-missing">Cantrips are never used up: {book.always.join(', ')}.</p>}
          </div>
        ))}
      </section>
      <aside className="g-about" data-ui-scroll>{about && <><Facts of={about} /><Makes data={data} orders={orders} /></>}</aside>
      <Said data={data} />
    </Page>
  )
}
/** What came of the last press. What was said before this part was there is old news. */
function Said({ data: { said } }: { data: Data }) {
  const old = useRef(said?.key)
  return <div role="status">{said && said.key !== old.current && <p key={said.key} className="g-spells-said">{said.text}</p>}</div>
}
function Line({ spell: { id, name, level, count, ready, goes, takes, ...it }, on, orders, choose, pointing }: { spell: Spell; on: boolean; orders: Orders; choose: Point['choose']; pointing: object }) {
  const by = (way: 1 | -1) => { choose(id); way > 0 ? orders.more(id) : orders.less(id) }
  const step = (way: 1 | -1) => <i role="button" aria-label={`One ${name} ${way > 0 ? 'more' : 'less'}`} data-off={(way > 0 ? goes === null : count === 0) || undefined} onClick={(e) => { e.stopPropagation(); by(way) }}>{way > 0 ? '+' : '−'}</i>
  return (
    <Row className="g-spell" on={on} data-in={count > 0 || undefined} {...pointing} data-ui-start={on ? '' : undefined} data-ui-turn data-deed="One more" ref={hears({ 'ui-turn': by })} onClick={() => { choose(id); orders.press(id) }}>
      <Sign of={it} size={26} /><span className="words"><b>{name}</b></span>
      {on && goes !== null && goes > level && <small className="g-spell-up">into level {goes}</small>}
      {takes > 1 && <small className="g-spell-takes" title="Every one of them takes so many slots">{takes} slots</small>}
      <span className="g-spell-count">{step(-1)}<b data-none={count === 0 || undefined}>{count}{count > ready && <Moon />}</b>{step(1)}</span>
    </Row>
  )
}
function About({ data, orders, spell, name }: { data: Data; orders: Orders; spell: Spell | undefined; name: string }) {
  const { about, fresh } = data
  if (!about) return <aside className="g-about" />
  const waits = spell ? spell.count - spell.ready : 0
  return (
    <aside className="g-about" data-ui-scroll>
      <Facts of={about}>
        {!spell && <p className="g-spells-note" data-good>Copying it uses up the scroll. From then on {name} can prepare it every day.</p>}
        {spell && <p className="g-spells-note" data-good={spell.atOnce || undefined}>{spell.goes === null ? spell.full : `One more ${spell.goes > spell.level ? `goes into level ${spell.goes}` : 'fits'}${spell.atOnce ? ' and is ready at once.' : ', and is ready after the next night.'}`}</p>}
        {spell && spell.takes > 1 && <p className="g-spells-note">{name} has turned away from this school: each of its spells takes {spell.takes} slots.</p>}
        {spell && waits > 0 && <p className="g-spells-note"><Moon /> {waits === 1 ? 'One of them waits' : `${waits} of them wait`} for the next night{fresh ? '' : ', cast or swapped'}.</p>}
      </Facts>
      <Makes data={data} orders={orders} />
    </aside>
  )
}
/** What can be made out of the spell, such as a scroll. Y held makes the first one. */
function Makes({ data: { makes }, orders }: { data: Data; orders: Orders }) {
  return makes.length > 0 && <div className="g-spells-makes">{makes.map(({ id, name, price, because }) => (
    <div key={id}>
      <button type="button" className="btn" tabIndex={-1} data-ui-skip disabled={because !== null} onClick={() => orders.make(id)}><Glyph name="scroll" size={22} /><span>{name}</span></button>
      <p className="g-soft">{because ? <>{because} <b>{price}</b></> : <><b>{price}</b>, and the spell for today.</>}</p>
    </div>
  ))}</div>
}
/** Plans for everybody at once. */
function Plans({ data, plans, orders, chosen, choose }: { data: Data; plans: NonNullable<Data['plans']>; orders: Orders } & Point) {
  const pointing = usePointing(choose)
  const hand = useHand()
  const pointed = chosen?.startsWith('list:') ? chosen.slice('list:'.length) : '0'
  const pick = pointed === 'new' || plans.length === 0 ? null : Math.min(Number(pointed), plans.length - 1)
  const act = (key: string, words: string, run: () => void) => <button type="button" className="btn" tabIndex={-1} data-ui-skip data-ui-key={key} data-ui-words={words} disabled={pick === null} onClick={run}>{words}</button>
  return (
    <Question className="g-lists" title="Lists" note="One press lays out the spells of everybody." onClose={() => orders.openPlans(false)}>
      <div className="g-lists-in">
        <div className="g-lists-all" data-ui-group="lists">
          {plans.map(({ name, people }, i) => {
            const changes = people.flatMap((it) => it.changes)
            const more = changes.reduce((sum, it) => sum + Math.max(0, it.by), 0)
            return <Row key={i} on={i === pick} {...pointing(`list:${i}`)} data-first={i === 0 ? '' : undefined} data-deed="Lay it out" onClick={() => orders.take(i)}><Glyph name="scroll" size={24} /><span className="words"><b>{name}</b></span><small>{changes.length === 0 ? 'As it is now' : more === 0 ? 'Takes some out' : `${more} to change`}</small></Row>
          })}
          <Row on={pick === null} {...pointing('list:new')} data-first={plans.length === 0 ? '' : undefined} data-deed="Keep it" onClick={() => orders.keep()}><Glyph name="star" size={24} /><span className="words"><b>Keep what lies in the slots now</b></span><small>New list</small></Row>
        </div>
        <div className="g-lists-changes" data-ui-scroll>
          {pick === null ? <p className="g-soft">A list holds what {data.people.join(' and ')} prepared, under a name you give it. Later one press brings it back.</p>
            : <><div className="g-lists-acts">{act('x', 'Keep the slots here', () => orders.keep(pick))}{act('y', 'Rename', () => orders.name(pick))}{act('rs', 'Remove', () => orders.remove(pick))}</div>
              {plans[pick]!.people.length === 0 && <p className="g-soft">Nobody of this list is with you.</p>}
              {plans[pick]!.people.map(({ id, name, changes }) => <section key={id}><h4>{name}</h4>{changes.length === 0 ? <p className="g-soft">Nothing changes.</p> : <ul>{changes.map((it) => <li key={it.id} data-in={it.by > 0 || undefined}><Sign of={it} size={20} /><span>{it.name}</span><b>{it.by > 0 ? '+' : '−'}{Math.abs(it.by)}</b></li>)}</ul>}</section>)}</>}
        </div>
      </div>
      {data.canUndo && <button type="button" hidden data-ui-key="back" data-ui-words={hand === 'pad' ? 'Undo' : ''} onClick={() => orders.undo()} />}
      <Said data={data} />
    </Question>
  )
}
export default definePart({ id: 'spells', doc: 'The spells of the day: the slots, and what can go into them.', show: Spells })
