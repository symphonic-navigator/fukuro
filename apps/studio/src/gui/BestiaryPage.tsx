// The bestiary, and the window for looking closely at an enemy. Both show a creature the same way. What the buttons do is written in game/bestiary.ts, what the
// party knows comes from packages/crpg/src/bestiary.ts. Nobody writes an entry: all of it is read from the creature.
import { BEAST_ORDERS, beastWord, challengeWord, hurtsIt, oddsBetween, timesBeaten, type Beast, type BeastPage as Creature, type BeastPart } from '@fukuro/crpg'
import type { LoreStep } from '@fukuro/rules'
import { Cap, Frame, Glyph, hears, lightUp, Plank, useHand, type Control, type GlyphName } from '@fukuro/ui'
import { useEffect, useLayoutEffect, useRef, type ReactNode, type WheelEvent } from 'react'
import { lookOfKind } from '../game/looks.ts'
import { signed } from '../game/numbers.ts'
import { content, type Studio } from '../studio.ts'
import { personOf } from '../ui/people.tsx'
import { Snapshot } from '../ui/Snapshot.tsx'
import type { PageProps } from './Book.tsx'
import { FaceOf, Foot } from './parts.tsx'

const PARTS: Record<LoreStep, { name: string; glyph: GlyphName; missing: string }> = {
  defence: { name: 'Defence', glyph: 'shield', missing: 'Hit points, armor class and saves.' }, nature: { name: 'Nature', glyph: 'drop', missing: 'What hurts it, and what does nothing to it.' },
  attack: { name: 'Attacks', glyph: 'sword', missing: 'How well it hits, how hard, how fast.' }, gifts: { name: 'Abilities', glyph: 'star', missing: 'What it can do besides.' },
}
/** Seconds after which somebody has read what is new. */
const READ = 0.9

/** How much of the four parts is known. */
const Pips = ({ of }: { of: Creature }) => <span className="g-pips" role="img" aria-label={`${of.count} of ${of.parts.length} known`}>{of.parts.map((p) => <i key={p.step} data-on={p.how !== null || undefined} />)}</span>
const Picture = ({ studio, of }: { studio: Studio; of: Creature }) => <Snapshot key={of.key} plain className="g-beast-picture" wish={() => { const look = lookOfKind(content, studio.session!.snapshot.state, of.key); return look && { look, pixels: 288 } }} />
const Fact = ({ name, children }: { name: string; children: ReactNode }) => <div><dt>{name}</dt><dd>{children}</dd></div>
const words = (list: readonly string[]) => list.map((w, i) => (i ? w.replaceAll('-', ' ') : beastWord(w))).join(', ')

function Inside({ of: { study: c, known }, step }: { of: Creature; step: LoreStep }) {
  if (step === 'defence') return <><div className="g-beast-numbers"><p><b>{c.hp}</b>hit points</p><p><b>{c.ac}</b>armor class</p><p><b>{c.touch}</b>touch</p><p><b>{c.flat}</b>surprised</p></div><dl><Fact name="Saves">Fortitude {signed(c.saves.fort)}, Reflex {signed(c.saves.ref)}, Will {signed(c.saves.will)}</Fact><Fact name="Against maneuvers">{c.cmd}</Fact></dl></>
  if (step === 'nature') {
    const works = hurtsIt(c)
    const plain = works.length + c.reductions.length + c.resist.length + c.immune.length === 0 && !c.spellResistance && !c.fastHealing
    return <>
      <dl>
        {works.length > 0 && <Fact name="Hurts it"><span className="g-good">{works.join(', ')}</span></Fact>}
        {c.reductions.map((r) => <Fact key={r.bypass.join()} name={r.bypass.length > 0 ? `Not ${words(r.bypass).toLowerCase()}` : 'Every hit'}>{r.amount} damage less</Fact>)}
        {c.resist.length > 0 && <Fact name="Resists">{c.resist.map((r) => `${beastWord(r.type)} ${r.amount}`).join(', ')}</Fact>}
        {c.immune.length > 0 && <Fact name="Immune to"><span className="g-bad">{words(c.immune)}</span></Fact>}
        {c.spellResistance > 0 && <Fact name="Spell resistance">{c.spellResistance}</Fact>}
        {c.fastHealing > 0 && <Fact name="Heals each round">{c.fastHealing}</Fact>}
      </dl>
      {plain && <p className="g-soft">Nothing out of the ordinary. Steel, fire and spells work as they do on anybody.</p>}
    </>
  }
  if (step === 'attack') return <>
    <dl>
      {c.attacks.map((a) => <Fact key={`${a.name} ${a.bonus}`} name={`${a.count > 1 ? `${a.count} × ` : ''}${a.name}`}>{signed(a.bonus)} to hit, {a.dice}{a.damage ? signed(a.damage) : ''}{a.crit[0] < 20 || a.crit[1] > 2 ? `, ${a.crit[0] < 20 ? `${a.crit[0]}–20 ` : ''}×${a.crit[1]}` : ''}</Fact>)}
      <Fact name="Moves">{c.speed} feet</Fact><Fact name="Initiative">{signed(c.initiative)}</Fact>
    </dl>
    {c.attacks.length === 0 && <p className="g-soft">It has no weapon and no teeth. It does something else.</p>}
    <div className="g-beast-scores">{Object.entries(c.scores).map(([id, n]) => <p key={id}>{id.toUpperCase()}<b>{n ?? '–'}</b></p>)}</div>
  </>
  const gifts = [...new Map([...c.attacks.flatMap((a) => a.riders), ...c.gifts].map((g) => [g.id, g])).values()]
  return <>
    {gifts.map((g) => <p key={g.id}><b>{g.name}</b> {g.text}</p>)}
    {gifts.length === 0 && <p className="g-soft">Nothing one would have to know.</p>}
    {known.level >= 4 && c.trained.length > 0 && <p><b>Trained in</b> {c.trained.map((t) => `${content.skill(t.skill)?.name ?? t.skill} ${signed(t.bonus)}`).join(', ')}</p>}
  </>
}
/** What is not known yet says who can find it out. */
function Missing({ studio, of, part: { step, roll } }: { studio: Studio; of: Creature; part: BeastPart }) {
  const { shown } = studio.session!.snapshot
  const who = roll && shown.creatures[roll.who] ? personOf(shown, roll.who) : null
  // Of an ability that its kin has too, the party may know this one and not the others.
  const some = step === 'nature' || step === 'gifts' ? [...of.study.gifts.filter((g) => g.nature === (step === 'nature')), ...(step === 'gifts' ? of.study.attacks.flatMap((a) => a.riders) : [])].filter((g) => of.known.features.has(g.id)) : []
  return <>
    {some.map((g) => <p key={g.id}><b>{g.name}</b> {g.text}</p>)}
    <p className="g-soft">{some.length > 0 ? 'There is more to find out.' : PARTS[step].missing}</p>
    <p className="g-beast-how">{!who || !roll ? `Nobody here is trained in ${of.study.skills.map((s) => content.skill(s)?.name ?? s).join(' or ')}.`
      : roll.die > 20 ? `Too hard for now: ${who.name} would need ${roll.die} on the die.`
      : <><FaceOf studio={studio} person={who} /><span>{who.name} finds out with {roll.die <= 1 ? 'any roll' : `${roll.die} or more`}, next time you meet.</span></>}</p>
  </>
}
interface EntryProps {
  studio: Studio; of: Creature
  /** Only to compare: the light passes by. */
  still?: boolean
  /** Between the head and the text. */
  children?: ReactNode
  /** The first line below the text about it. */
  line?: ReactNode
  /** Leads back to the list. */
  onBack?: (() => void) | undefined
}
/** One creature: the same in the fight, in the book, and beside another one. */
function Entry({ studio, of, still = false, children, line, onBack }: EntryProps) {
  const { study: c, known, place, parts } = of
  const kinds = c.subtypes.filter((t) => t !== 'extraplanar')
  const back = hears({ 'ui-back': onBack, 'ui-turn': onBack && ((by: 1 | -1) => { if (by < 0) onBack() }) } as Parameters<typeof hears>[0])
  return (
    <article className="g-beast" data-still={still || undefined} data-ui-skip={onBack ? undefined : ''} aria-label={c.name}>
      <header onWheel={rolls}>
        <Picture studio={studio} of={of} />
        <div><h3>{c.name}</h3><p>{beastWord(c.size)} {c.type}{kinds.length > 0 ? `, ${kinds.join(', ')}` : ''}</p><p className="g-beast-cr">Challenge <b>{challengeWord(c.challenge)}</b><Pips of={of} /></p></div>
      </header>
      {children}
      <div className="g-beast-text" data-ui-scroll={still ? undefined : ''}>
        {c.text && <p className="lore">{c.text}</p>}
        <p className="g-soft">{known.met === 0 ? 'Never met, only heard of' : `Met ${known.met === 1 ? 'once' : `${known.met} times`}, ${known.beaten === 0 ? 'never beaten' : known.beaten === 1 ? 'beaten once' : `beaten ${known.beaten} times`}`}.{place && ` First seen: ${place}.`}</p>
        {line}
        {parts.map((part) => (
          <section key={part.step} className="g-beast-part" data-open={part.how ?? undefined} {...(onBack ? { 'data-ui-turn': '', 'data-ui-back': 'To the list', 'data-deed': '', ref: back } : {})} aria-label={PARTS[part.step].name}>
            <h4><Glyph name={PARTS[part.step].glyph} size="1.2em" />{PARTS[part.step].name}{part.from.length > 0 && <span>as with the {part.from.join(', ')}</span>}</h4>
            {part.how ? <Inside of={of} step={part.step} /> : <Missing studio={studio} of={of} part={part} />}
          </section>
        ))}
      </div>
    </article>
  )
}
/** Rolling the wheel over something that does not scroll moves what belongs to it. */
const rolls = (event: WheelEvent) => { const to = event.currentTarget.parentElement?.querySelector('.g-beast-text, .g-beast-list'); if (to) to.scrollTop += event.deltaY }

// ---- in the fight ----

/** Everything the party knows about whoever is looked at. The chance to hit is always there. */
export function LookClosely({ studio }: { studio: Studio }) {
  const desk = studio.desk!
  const { bestiary } = desk
  const { subject, looking } = bestiary
  const { shown, state } = studio.session!.snapshot
  const hero = desk.selected && shown.creatures[desk.selected] ? personOf(shown, desk.selected) : null
  const key = subject?.key
  useEffect(() => { if (key) bestiary.read(key) }, [key, subject?.known.level])
  if (!subject || !looking) return null
  const odds = hero && !hero.dead ? oddsBetween(state, content, hero.id, looking) : null
  return (
    <Frame kind="small" className="g-look" role="dialog" aria-label={`Looking closely at ${subject.study.name}`} data-ui-window="look">
      <button type="button" tabIndex={-1} data-ui-skip className="g-look-close" aria-label="Close" title="Close (Esc)" onClick={() => bestiary.look(null)}>×</button>
      <Entry key={looking} studio={studio} of={subject} line={hero && odds && <p className="g-beast-odds"><FaceOf studio={studio} person={hero} /><span>{hero.name} hits it with <b>{odds.hits} %</b>{odds.hit !== null && <>, and it hits {hero.name} with <b>{odds.hit} %</b></>}.</span></p>} />
      <Plank data-ui-start data-deed="Open in the bestiary" onClick={() => desk.open('bestiary', subject.key)}>Open in the bestiary</Plank>
      <Foot studio={studio} plain />
    </Frame>
  )
}

// ---- the page of the book ----

/** A filter with its own buttons beside it. With a mouse there are arrows instead. */
function Sort({ studio, name, value, note, turn, keys }: { studio: Studio; name: string; value: string; note: ReactNode; turn: (by: 1 | -1) => void; keys: [Control | null, Control] }) {
  const hand = useHand()
  const side = (by: 1 | -1, key: Control | null) => <button type="button" tabIndex={-1} className="arrow" aria-label={`${name}: ${by < 0 ? 'back' : 'on'}`} {...(key ? { 'data-ui-key': key, 'data-ui-words': '' } : {})} onClick={(event) => { event.stopPropagation(); turn(by) }}>{hand === 'mouse' ? (by < 0 ? '‹' : '›') : key && <Cap name={key} type={studio.pad.type} />}</button>
  return <div className="g-beast-sort" role="group" aria-label={name} onClick={() => turn(1)}><span className="g-soft">{name}</span>{side(-1, keys[0])}<b>{value}</b>{side(1, keys[1])}<span className="g-soft g-beast-note">{note}</span></div>
}
/** The same creature at other levels, the strongest on top. */
function Versions({ studio, beast, now }: { studio: Studio; beast: Beast; now: Creature }) {
  const { bestiary } = studio.desk!
  const hand = useHand()
  const rows = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { rows.current?.querySelector('[data-on]')?.scrollIntoView({ block: 'nearest' }) }, [now.key])
  if (beast.versions.length < 2) return null
  const key = (name: Control, by: 1 | -1) => <button type="button" hidden data-ui-key={name} data-ui-words="" onClick={() => bestiary.turnVersion(by)} />
  return (
    <div className="g-beast-versions" data-ui-skip role="group" aria-label="Versions">
      {key('up', -1)}{key('down', 1)}
      {hand !== 'mouse' && <span className="keys"><Cap name="up" type={studio.pad.type} /><Cap name="down" type={studio.pad.type} /></span>}
      <div ref={rows}>{beast.versions.map((v) => <button type="button" tabIndex={-1} key={v.key} data-on={v === now || undefined} aria-pressed={v === now} onClick={() => bestiary.version(v.key)}><b>{v.study.name}</b>{v.fresh && <i>New</i>}<span className="g-soft">Challenge {challengeWord(v.study.challenge)}</span><Pips of={v} /></button>)}</div>
    </div>
  )
}
function Tile({ studio, beast, on, start, onRead }: { studio: Studio; beast: Beast; on: boolean; start: boolean; onRead: () => void }) {
  const { bestiary } = studio.desk!
  const { versions, name, id } = beast
  const top = versions[0]!
  const pinned = versions.some((v) => v.key === bestiary.beside)
  return (
    <button type="button" className="g-beast-tile" data-about={id} data-on={on || undefined} data-ui-start={start ? '' : undefined} data-deed="Read" aria-label={name}
      // A click of the mouse only chooses, so that nothing changes on the way over to the text. The button of a controller goes on into it.
      onClick={(event) => { bestiary.choose(id); if (event.detail === 0) onRead() }}
      onContextMenu={(event) => { event.preventDefault(); bestiary.pin(pinned ? bestiary.beside : on ? bestiary.now!.page.key : top.key) }}>
      <Frame kind="slot" as="span"><Picture studio={studio} of={top} />{versions.some((v) => v.fresh) && <i className="fresh">New</i>}{pinned && <i className="tick"><Glyph name="done" size="1.1em" /></i>}</Frame>
      <span className="under"><b>{name}</b><Pips of={top} />{versions.length > 1 && <small>{versions.length} versions</small>}
        {bestiary.order === 'Challenge' && <small>Challenge {[...new Set([versions.at(-1)!, top])].map((v) => challengeWord(v.study.challenge)).join(' to ')}</small>}{bestiary.order === 'Beaten' && <small>Beaten {timesBeaten(beast)}</small>}</span>
    </button>
  )
}
export function BestiaryPage({ studio }: PageProps) {
  const { bestiary } = studio.desk!
  const { chapters, now, group, order, show } = bestiary
  const list = useRef<HTMLDivElement | null>(null)
  const page = useRef<HTMLDivElement>(null)
  /** In which of its groups the light was: with "What hurts it" one creature stands in several. */
  const groupAt = useRef('')
  const key = now?.page.key ?? null
  const id = now?.beast.id ?? null
  const tiles = () => [...(list.current?.querySelectorAll<HTMLElement>('.g-beast-tile') ?? [])]
  const lit = () => page.current?.querySelector<HTMLElement>('[data-pad-on]') ?? null
  const tileOf = () => { const mine = tiles().filter((t) => t.dataset['about'] === id); return mine.find((t) => t.closest<HTMLElement>('[data-group]')?.dataset['group'] === groupAt.current) ?? mine[0] ?? null }
  const toList = () => lightUp(tileOf(), studio.pad.active)
  const toText = () => { groupAt.current = lit()?.closest<HTMLElement>('[data-group]')?.dataset['group'] ?? ''; lightUp(page.current?.querySelector<HTMLElement>('.g-beast:not([data-still]) .g-beast-part'), studio.pad.active) }
  /** To the next group, from wherever the light is. */
  const leap = (way: 1 | -1) => {
    const all = [...list.current!.querySelectorAll<HTMLElement>('[data-group]')]
    const from = lit()?.closest<HTMLElement>('[data-group]') ?? tileOf()?.closest<HTMLElement>('[data-group]') ?? null
    const to = all[(all.indexOf(from!) + way + all.length) % all.length]
    if (!to) return
    groupAt.current = to.dataset['group']!
    bestiary.choose(to.querySelector<HTMLElement>('.g-beast-tile')!.dataset['about']!)
    lightUp(to.querySelector<HTMLElement>('.g-beast-tile'), studio.pad.active)
    to.scrollIntoView({ block: 'start' })
  }
  // The tiles change places under the light. It stays with the creature, and the creature stays in sight.
  const begun = useRef(false)
  useLayoutEffect(() => {
    if (!begun.current) { begun.current = true; if (bestiary.open !== null) tileOf()?.scrollIntoView({ block: 'center' }); return }
    if (!lit()?.closest('.g-beast')) toList()
    tileOf()?.scrollIntoView({ block: 'center' })
  }, [group, order, show])
  useEffect(() => { if (!key) return; const timer = setTimeout(() => bestiary.read(key), READ * 1000); return () => clearTimeout(timer) }, [key])
  const pinned = bestiary.beside !== key ? bestiary.pageOf(bestiary.beside) : null
  const same = bestiary.beside !== null && bestiary.beside === key
  const first = chapters.findIndex((c) => c.beasts.some((b) => b.id === id))
  const none = bestiary.beasts.length === 0 ? 'Whomever you meet in a fight will stand here, with everything your heroes find out about them.' : show === 'News' ? 'Nothing new since you last looked.' : 'You know everything about everybody you have met.'
  return (
    <div className="g-page" data-page="bestiary" data-two={pinned ? '' : undefined} ref={page}>
      <section className="g-beasts" ref={hears({ 'ui-turn': leap })} data-ui-stick aria-label="Whom you have met">
        <div className="g-beast-sorting" data-ui-skip onWheel={rolls}>
          <Sort studio={studio} name="Groups" value={group} turn={(by) => bestiary.turnGroup(by)} keys={['lt', 'rt']} note={chapters.length} />
          <Sort studio={studio} name="Order" value={order} turn={(by) => bestiary.turnOrder(by)} keys={[null, 'y']} note={BEAST_ORDERS[order].words} />
          <Sort studio={studio} name="Show" value={show} turn={(by) => bestiary.turnShow(by)} keys={['left', 'right']} note={new Set(chapters.flatMap((c) => c.beasts)).size} />
        </div>
        <div className="g-beast-list" ref={list} data-ui-group="beasts">
          {chapters.map((c, i) => (
            <section key={c.title} data-group={c.title}>
              {c.title && <h3>{c.title}<small>{c.beasts.length}</small></h3>}
              <div>{c.beasts.map((beast) => <Tile key={beast.id} studio={studio} beast={beast} on={beast.id === id} start={i === first && beast.id === id} onRead={toText} />)}</div>
            </section>
          ))}
          {!now && <p className="g-none">{none}</p>}
        </div>
      </section>
      {pinned && <Entry studio={studio} of={pinned} still />}
      {now && <Entry key={now.beast.id} studio={studio} of={now.page} onBack={toList}><Versions studio={studio} beast={now.beast} now={now.page} /></Entry>}
      {/* The cross belongs to "Show" and to the versions; the stick walks through the list. */}
      <button type="button" hidden data-ui-key="dpad" data-ui-words="" />
      {key && <button type="button" hidden data-ui-key="x" data-ui-words={same ? 'Not beside' : bestiary.beside ? 'This one beside' : 'Put beside'} onClick={() => bestiary.pin(key)} />}
      {chapters.length > 1 && <button type="button" hidden data-ui-key="right-stick" data-ui-words="Next group, scroll" />}
      {bestiary.beside !== null && <button type="button" hidden data-ui-key="b" data-ui-words="Only one" onClick={() => bestiary.pin(null)} />}
      <Foot studio={studio} plain />
    </div>
  )
}
