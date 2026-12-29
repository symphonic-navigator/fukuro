/** @jsxImportSource @fukuro/game */
// Whom the party has met, and what it has found out about them. What is not known is not in the data: then a sentence says who can find it out.
import { definePart, type Beast, type BeastPart, type Pages } from '@fukuro/game'
import { useEffect, useLayoutEffect, useRef, type ReactNode, type WheelEvent } from '@fukuro/game/react'
import { Cap, Creature, Face, Frame, Glyph, hears, lightUp, Page, signed, useHand, type Control, type GlyphName, Told } from '@fukuro/game/ui'

type Data = Pages['bestiary']['data']
type Orders = Pages['bestiary']['orders']
type Entry = Data['groups'][number]['beasts'][number]
const PARTS: Record<BeastPart['id'], { name: string; glyph: GlyphName; missing: string }> = {
  defence: { name: 'Defence', glyph: 'shield', missing: 'Hit points, armor class and saves.' }, nature: { name: 'Nature', glyph: 'drop', missing: 'What hurts it, and what does nothing to it.' },
  attack: { name: 'Attacks', glyph: 'sword', missing: 'How well it hits, how hard, how fast.' }, gifts: { name: 'Abilities', glyph: 'star', missing: 'What it can do besides.' },
}
/** Seconds after which somebody has read what is new. */
const READ = 0.9

/** How much of the four parts is known. */
function Pips({ of: { parts } }: { of: Beast }) {
  return <span className="g-pips" role="img" aria-label={`${parts.filter((p) => p.how).length} of ${parts.length} known`}>{parts.map((p) => <i key={p.id} data-on={p.how !== null || undefined} />)}</span>
}
const Fact = ({ name, children }: { name: string; children: ReactNode }) => <div><dt>{name}</dt><dd>{children}</dd></div>

function Known({ of: { defence, nature, attack, gifts, trained }, part }: { of: Beast; part: BeastPart['id'] }) {
  if (part === 'defence' && defence) return <><div className="g-beast-numbers"><p><b>{defence.hp}</b>hit points</p><p><b>{defence.ac}</b>armor class</p><p><b>{defence.touch}</b>touch</p><p><b>{defence.flat}</b>surprised</p></div><dl><Fact name="Saves">Fortitude {signed(defence.fort)}, Reflex {signed(defence.ref)}, Will {signed(defence.will)}</Fact><Fact name="Against maneuvers">{defence.cmd}</Fact></dl></>
  if (part === 'nature' && nature) {
    const { hurts, reductions, resists, immune, spellResistance, heals } = nature
    return <>
      <dl>
        {hurts.length > 0 && <Fact name="Hurts it"><span className="g-good">{hurts.join(', ')}</span></Fact>}
        {reductions.map((r) => <Fact key={r.but.join()} name={r.but.length > 0 ? `Not ${r.but.join(', ').toLowerCase()}` : 'Every hit'}>{r.amount} damage less</Fact>)}
        {resists.length > 0 && <Fact name="Resists">{resists.map((r) => `${r.what} ${r.amount}`).join(', ')}</Fact>}
        {immune.length > 0 && <Fact name="Immune to"><span className="g-bad">{immune.join(', ')}</span></Fact>}
        {spellResistance > 0 && <Fact name="Spell resistance">{spellResistance}</Fact>}
        {heals > 0 && <Fact name="Heals each round">{heals}</Fact>}
      </dl>
      {hurts.length + reductions.length + resists.length + immune.length === 0 && !spellResistance && !heals && <p className="g-soft">Nothing out of the ordinary. Steel, fire and spells work as they do on anybody.</p>}
    </>
  }
  if (part === 'attack' && attack) return <>
    <dl>
      {attack.attacks.map((a) => <Fact key={`${a.name} ${a.bonus}`} name={`${a.count > 1 ? `${a.count} × ` : ''}${a.name}`}>{signed(a.bonus)} to hit, {a.dice}{a.damage ? signed(a.damage) : ''}{a.crit && `, ${a.crit}`}</Fact>)}
      <Fact name="Moves">{attack.speed} feet</Fact><Fact name="Initiative">{signed(attack.initiative)}</Fact>
    </dl>
    {attack.attacks.length === 0 && <p className="g-soft">It has no weapon and no teeth. It does something else.</p>}
    <div className="g-beast-scores">{Object.entries(attack.scores).map(([id, n]) => <p key={id}>{id.toUpperCase()}<b>{n ?? '–'}</b></p>)}</div>
  </>
  if (part === 'gifts' && gifts) return <>
    {gifts.map((g) => <p key={g.id}><b>{g.name}</b> <Told>{g.text}</Told></p>)}
    {gifts.length === 0 && <p className="g-soft">Nothing one would have to know.</p>}
    {trained && trained.length > 0 && <p><b>Trained in</b> {trained.map((t) => `${t.name} ${signed(t.bonus)}`).join(', ')}</p>}
  </>
  return null
}
/** What is not known yet says who can find it out. */
const Missing = ({ part: { id, some, finder } }: { part: BeastPart }) => <>
  {some.map((g) => <p key={g.id}><b>{g.name}</b> <Told>{g.text}</Told></p>)}
  <p className="g-soft">{some.length > 0 ? 'There is more to find out.' : PARTS[id].missing}</p>
  {finder && <p className="g-beast-how">{finder.who ? <><Face id={finder.who} /><span>{finder.words}</span></> : finder.words}</p>}
</>
interface AboutProps {
  of: Beast
  /** Only to compare: the light passes by. */
  still?: boolean
  /** Between the head and the text. */
  children?: ReactNode
  /** The first line below the text about it. */
  line?: ReactNode
  /** Leads back to the list. */
  onBack?: () => void
}
/** One creature: the same in the fight, in the book, and beside another one. */
export function About({ of, still = false, children, line, onBack }: AboutProps) {
  const { name, met, beaten, place, parts } = of
  const back = hears({ 'ui-back': onBack, 'ui-turn': onBack && ((by: 1 | -1) => { if (by < 0) onBack() }) })
  return (
    <article className="g-beast" data-still={still || undefined} data-ui-skip={onBack ? undefined : ''} aria-label={name}>
      <header onWheel={rolls}>
        <Creature of={of.key} />
        <div><h3>{name}</h3><p>{of.kind}</p><p className="g-beast-cr">Challenge <b>{of.challenge}</b><Pips of={of} /></p></div>
      </header>
      {children}
      <div className="g-beast-text" data-ui-scroll={still ? undefined : ''}>
        {of.text && <p className="lore">{of.text}</p>}
        <p className="g-soft">{met === 0 ? 'Never met, only heard of' : `Met ${met === 1 ? 'once' : `${met} times`}, ${beaten === 0 ? 'never beaten' : beaten === 1 ? 'beaten once' : `beaten ${beaten} times`}`}.{place && ` First seen: ${place}.`}</p>
        {line}
        {parts.map((part) => (
          <section key={part.id} className="g-beast-part" data-open={part.how ?? undefined} {...(onBack ? { 'data-ui-turn': '', 'data-ui-back': 'To the list', 'data-deed': '', ref: back } : {})} aria-label={PARTS[part.id].name}>
            <h4><Glyph name={PARTS[part.id].glyph} size="1.2em" />{PARTS[part.id].name}{part.from.length > 0 && <span>as with the {part.from.join(', ')}</span>}</h4>
            {part.how ? <Known of={of} part={part.id} /> : <Missing part={part} />}
          </section>
        ))}
      </div>
    </article>
  )
}
/** Rolling the wheel over something that does not scroll moves what belongs to it. */
const rolls = (event: WheelEvent) => { const to = event.currentTarget.parentElement?.querySelector('.g-beast-text, .g-beast-list'); if (to) to.scrollTop += event.deltaY }

/** A filter with its own buttons beside it. With a mouse there are arrows instead. */
function Sort({ name, value, note, turn, keys }: { name: string; value: string; note: ReactNode; turn: (by: 1 | -1) => void; keys: [Control | null, Control] }) {
  const hand = useHand()
  const side = (by: 1 | -1, key: Control | null) => <button type="button" tabIndex={-1} className="arrow" aria-label={`${name}: ${by < 0 ? 'back' : 'on'}`} {...(key ? { 'data-ui-key': key, 'data-ui-words': '' } : {})} onClick={(event) => { event.stopPropagation(); turn(by) }}>{hand === 'mouse' ? (by < 0 ? '‹' : '›') : key && <Cap name={key} />}</button>
  return <div className="g-beast-sort" role="group" aria-label={name} onClick={() => turn(1)}><span className="g-soft">{name}</span>{side(-1, keys[0])}<b>{value}</b>{side(1, keys[1])}<span className="g-soft g-beast-note">{note}</span></div>
}
/** The same creature at other levels, the strongest on top. */
function Versions({ entry, now, orders }: { entry: Entry; now: string; orders: Orders }) {
  const hand = useHand()
  const rows = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { rows.current?.querySelector('[data-on]')?.scrollIntoView({ block: 'nearest' }) }, [now])
  if (entry.versions.length < 2) return null
  const key = (name: Control, by: 1 | -1) => <button type="button" hidden data-ui-key={name} data-ui-words="" onClick={() => orders.turnVersion(by)} />
  return (
    <div className="g-beast-versions" data-ui-skip role="group" aria-label="Versions">
      {key('up', -1)}{key('down', 1)}
      {hand !== 'mouse' && <span className="keys"><Cap name="up" /><Cap name="down" /></span>}
      <div ref={rows}>{entry.versions.map((v) => <button type="button" tabIndex={-1} key={v.key} data-on={v.key === now || undefined} aria-pressed={v.key === now} onClick={() => orders.version(v.key)}><b>{v.name}</b>{v.fresh && <i>New</i>}<span className="g-soft">Challenge {v.challenge}</span><Pips of={v} /></button>)}</div>
    </div>
  )
}
function Tile({ entry: { id, name, versions, beaten }, data: { now, beside, order }, start, orders, onRead }: { entry: Entry; data: Data; start: boolean; orders: Orders; onRead: () => void }) {
  const top = versions[0]!
  const on = now?.id === id
  const pinned = versions.find((v) => v.key === beside)
  return (
    <button type="button" className="g-beast-tile" data-about={id} data-on={on || undefined} data-ui-start={start ? '' : undefined} data-deed="Read" aria-label={name}
      // A click of the mouse only chooses, so that nothing changes on the way over to the text. The button of a controller goes on into it.
      onClick={(event) => { orders.choose(id); if (event.detail === 0) onRead() }}
      onContextMenu={(event) => { event.preventDefault(); orders.pin(pinned ? pinned.key : on ? now.key : top.key) }}>
      <Frame kind="slot" as="span"><Creature of={top.key} />{versions.some((v) => v.fresh) && <i className="fresh">New</i>}{pinned && <i className="tick"><Glyph name="done" size="1.1em" /></i>}</Frame>
      <span className="under"><b>{name}</b><Pips of={top} />{versions.length > 1 && <small>{versions.length} versions</small>}
        {order === 'Challenge' && <small>Challenge {[...new Set([versions.at(-1)!, top])].map((v) => v.challenge).join(' to ')}</small>}{order === 'Beaten' && <small>Beaten {beaten}</small>}</span>
    </button>
  )
}
function Bestiary({ data, orders }: { data: Data; orders: Orders }) {
  const { groups, now, beside, other, group, order, show } = data
  const mouse = useHand() === 'mouse'
  const list = useRef<HTMLDivElement | null>(null)
  const page = useRef<HTMLDivElement>(null)
  /** In which of its groups the light was: with "What hurts it" one creature stands in several. */
  const groupAt = useRef('')
  const [id, key] = [now?.id ?? null, now?.key ?? null]
  const entry = groups.flatMap((g) => g.beasts).find((b) => b.id === id)
  const read = entry?.versions.find((v) => v.key === key)
  const tiles = () => [...(list.current?.querySelectorAll<HTMLElement>('.g-beast-tile') ?? [])]
  const lit = () => page.current?.querySelector<HTMLElement>('[data-pad-on]') ?? null
  const tileOf = () => { const mine = tiles().filter((t) => t.dataset['about'] === id); return mine.find((t) => t.closest<HTMLElement>('[data-group]')?.dataset['group'] === groupAt.current) ?? mine[0] ?? null }
  const toList = () => lightUp(tileOf(), !mouse)
  const toText = () => { groupAt.current = lit()?.closest<HTMLElement>('[data-group]')?.dataset['group'] ?? ''; lightUp(page.current?.querySelector<HTMLElement>('.g-beast:not([data-still]) .g-beast-part'), !mouse) }
  /** To the next group, from wherever the light is. */
  const leap = (way: 1 | -1) => {
    const all = [...list.current!.querySelectorAll<HTMLElement>('[data-group]')]
    const from = lit()?.closest<HTMLElement>('[data-group]') ?? tileOf()?.closest<HTMLElement>('[data-group]') ?? null
    const to = all[(all.indexOf(from!) + way + all.length) % all.length]
    if (!to) return
    groupAt.current = to.dataset['group']!
    orders.choose(to.querySelector<HTMLElement>('.g-beast-tile')!.dataset['about']!)
    lightUp(to.querySelector<HTMLElement>('.g-beast-tile'), !mouse)
    to.scrollIntoView({ block: 'start' })
  }
  // The tiles change places under the light. It stays with the creature, and the creature stays in sight.
  const begun = useRef(false)
  useLayoutEffect(() => {
    if (begun.current && !lit()?.closest('.g-beast')) toList()
    begun.current = true
    tileOf()?.scrollIntoView({ block: 'center' })
  }, [group, order, show])
  useEffect(() => { if (!key) return; const timer = setTimeout(() => orders.read(key), READ * 1000); return () => clearTimeout(timer) }, [key])
  const first = groups.findIndex((g) => g.beasts.some((b) => b.id === id))
  const none = data.met === 0 ? 'Whomever you meet in a fight will stand here, with everything your heroes find out about them.' : show === 'News' ? 'Nothing new since you last looked.' : 'You know everything about everybody you have met.'
  return (
    <Page name="bestiary" data-two={other ? '' : undefined} ref={page}>
      <section className="g-beasts" ref={hears({ 'ui-turn': leap })} data-ui-stick aria-label="Whom you have met">
        <div className="g-beast-sorting" data-ui-skip onWheel={rolls}>
          <Sort name="Groups" value={group} turn={orders.turnGroup} keys={['lt', 'rt']} note={groups.length} />
          <Sort name="Order" value={order} turn={orders.turnOrder} keys={[null, 'y']} note={data.direction} />
          <Sort name="Show" value={show} turn={orders.turnShow} keys={['left', 'right']} note={new Set(groups.flatMap((g) => g.beasts.map((b) => b.id))).size} />
        </div>
        <div className="g-beast-list" ref={list} data-ui-group="beasts">
          {groups.map((g, i) => (
            <section key={g.title} data-group={g.title}>
              {g.title && <h3>{g.title}<small>{g.beasts.length}</small></h3>}
              <div>{g.beasts.map((b) => <Tile key={b.id} entry={b} data={data} start={i === first && b.id === id} orders={orders} onRead={toText} />)}</div>
            </section>
          ))}
          {!now && <p className="g-none">{none}</p>}
        </div>
      </section>
      {other && <About of={other} still />}
      {entry && read && <About key={entry.id} of={read} onBack={toList}><Versions entry={entry} now={read.key} orders={orders} /></About>}
      {/* The cross belongs to "Show" and to the versions; the stick walks through the list. */}
      <button type="button" hidden data-ui-key="dpad" data-ui-words="" />
      {key && <button type="button" hidden data-ui-key="x" data-ui-words={beside === key ? 'Not beside' : beside ? 'This one beside' : 'Put beside'} onClick={() => orders.pin(key)} />}
      {groups.length > 1 && <button type="button" hidden data-ui-key="right-stick" data-ui-words="Next group, scroll" />}
      {beside !== null && <button type="button" hidden data-ui-key="b" data-ui-words="Only one" onClick={() => orders.pin(beside)} />}
    </Page>
  )
}
export default definePart({ id: 'bestiary', doc: 'Whom the party has met, and what it knows about them.', show: Bestiary })
