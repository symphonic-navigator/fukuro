// Feats, skills and spells: places to fill, tags that narrow things down, and cards to choose from. What there is and what a press does comes from game/picking.ts.
import { ABILITY_NAMES, look, needsOf, spellbooks, splitChoice, type Content, type GameState } from '@fukuro/rules'
import { TagBar, Told } from '@fukuro/ui'
import { useMemo, useState, type ReactNode } from 'react'
import { pickName } from '../../game/chapters.ts'
import { addRank, swapSpell } from '../../game/level.ts'
import { bracketsOf, grown } from '../../game/brackets.ts'
import { numbersOf } from '../../game/numbers.ts'
import { canGoOn, featCards, featPlaces, forWhat, forWhich, lostWith, OF_CLASS, POSSIBLE, pressFeat, pressSkill, pressSpell, sift, skillCards, skillsIn, skillWorths, spellCards, type Card, type ListName, type Pressed, type SkillWorth } from '../../game/picking.ts'
import { actionFacts, saveWords } from '../action-facts.ts'
import { Asked } from './Asked.tsx'
import { Cards, ComesTo, Compare, Detail, Head, Leaves, listed, Places, TagKey, TagWords, type Place } from './parts.tsx'
import { useLists } from './page.ts'

const NONE: readonly string[] = []
/** Most feats need others first: whoever comes to choose sees what they can take. */
const FEASIBLE: readonly string[] = [POSSIBLE]
/** The cards, with the tags above them. `at`: what the light is on. */
function Shelves({ list, cards, begin = NONE, notes, onPick }: { list: ListName; /** The tags that are on at first. */ begin?: readonly string[]; cards: readonly Card[]; notes?: ReadonlyMap<string, ReactNode>; onPick: (id: string) => void }) {
  const { studio } = useLists()
  const [on, setOn] = useState<readonly string[]>(begin)
  const { pills, groups } = sift(list, cards, on)
  const clear = () => setOn([])
  return (
    <>
      <TagBar rows={[{ pills }]} type={studio.pad.type} control="x" onTag={(tag) => setOn(on.includes(tag) ? on.filter((it) => it !== tag) : [...on, tag])} onClear={clear} />
      <Cards groups={groups} empty="Nothing has all of these tags." {...(notes ? { notes } : {})} onPick={onPick} />
      <TagKey studio={studio} onClear={clear} />
    </>
  )
}
/** Nobody can say yet how much there is to choose. The cards can be read all the same. */
function Closed({ children }: { children: ReactNode }) {
  const { before } = useLists()
  return <button type="button" className="cs-closed" data-deed="Go there" onClick={() => before?.go()}>You can look around already. {children} <b>{before?.name} ›</b></button>
}
/** Does what a press has said, and tells why if it did nothing. */
export function usePress(): (did: Pressed, id?: string) => string | null {
  const { who, say } = useLists()
  return (did, id) => {
    if ('ask' in did) return did.ask
    if (!('plan' in did)) { say(did.say); return null }
    const before = who.picks
    who.plan(did.plan)
    // Where a hero is made, what stood on it has fallen out by now.
    say(did.say ?? (id ? lostWith(who.content, id, before, who.picks === before ? did.plan : who.picks) : null))
    return null
  }
}
const first = 'Species and class come first: they say how many there are.'
/** Before that nothing stands in the way of a card, because nobody knows. */
const unsaid = (cards: Card[], known: boolean) => (known ? cards : cards.map((it) => ({ ...it, on: false, because: null })))

export function FeatsPage() {
  const { who, at, say } = useLists()
  const { content, sheet, known, picks: plan } = who
  const press = usePress()
  const [ask, setAsk] = useState<string | null>(null)
  const cards = unsaid(featCards(sheet, content), known)
  const glyphs = new Map(cards.map((it) => [it.id, it.glyph]))
  const pick = (id: string, what?: string): void => { if (!known) return say(first); setAsk(press(pressFeat(plan, sheet, content, id, what), id)) }
  const places = featPlaces(sheet, content).map(({ shelf, room, picked }): Place => ({
    name: shelf === 'feat' ? 'Any feat' : content.progression(shelf.progression).choices[shelf.choice]?.name ?? 'From your class', room,
    filled: picked.map((f) => ({ id: splitChoice(f)[0], name: pickName(content, f), glyph: glyphs.get(splitChoice(f)[0]) ?? 'rise' })),
  }))
  const later = useMemo(() => who.ahead.slice(0, 6), [who.stamp])
  const card = cards.find((it) => it.id === at)
  const asked = cards.find((it) => it.id === ask)
  return (
    <>
      <Head title="Feats">What you can do that others cannot.{known ? ' The list is empty until you fill it.' : ''}</Head>
      <div className="cs-two">
        <div className="cs-main">
          {known ? <Places places={places} onOut={(id) => pick(id)} /> : <Closed>How many you may choose depends on class and species.</Closed>}
          <Shelves list="feats" cards={cards} begin={known ? FEASIBLE : NONE} onPick={(id) => pick(id)} />
        </div>
        <Detail idle={!card}>{card ? <FeatFacts card={card} cards={cards} /> : <><p className="g-soft">Put the light on a feat.</p>{later.length > 0 && <><h4>You learn more on level</h4><ul className="cs-soon">{later.map((it, i) => <li key={i}><i>{it.level}</i>{it.name}</li>)}</ul></>}</>}</Detail>
      </div>
      {asked && <Asked title={`${asked.name}: which one?`} options={forWhich(who.as().state, content, who.as().id, asked)} onPick={(what) => pick(asked.id, what)} onClose={() => setAsk(null)} />}
    </>
  )
}
function FeatFacts({ card, cards }: { card: Card; cards: readonly Card[] }) {
  const { who } = useLists()
  const { content, known } = who
  const alone = useMemo(() => who.as(), [who.stamp])
  const { id } = alone
  const needs = useMemo(() => look(alone.state, content, (w) => needsOf(w, id, card.id)), [alone, card.id])
  const more = useMemo(() => {
    if (!known || card.on || card.because) return null
    // Where it has to be said what for, anything shows the same numbers, or none.
    const what = forWhat(content, card)?.find((it) => !it.there)?.value
    const did = pressFeat(who.picks, who.sheet, content, card.id, what)
    if (!('plan' in did)) return null
    return changed(alone, who.as(did.plan), content)
  }, [alone, card.id, card.on, card.because])
  const comesTo = useMemo(() => {
    if (!known) return null
    const mine = [...(who.picks.feats ?? []), ...Object.values(who.picks.choices ?? {}).flatMap((it) => Object.values(it).flat())].find((it) => splitChoice(it)[0] === card.id)
    return bracketsOf(alone.state, content, id, mine ?? card.id)
  }, [alone, card.id])
  const had = card.on ? [] : (forWhat(content, card) ?? []).filter((it) => it.there).map((it) => it.label)
  const suits = useMemo(() => (known ? forWhich(alone.state, content, id, card).filter((it) => it.ready && (!it.there || card.on)) : []), [alone, card.id, card.on])
  const opens = cards.filter((it) => content.feature(it.id).prerequisites.some((p) => 'feature' in p && p.feature === card.id))
  return (
    <>
      <h3>{card.name}</h3><TagWords tags={card.tags} /><p><Told>{card.text}</Told><ComesTo of={comesTo} /></p>
      {suits.length > 0 && <p className="cs-suits">In your weapon sets: {listed(suits.map((it) => `${it.label} (${it.mine})`))}.</p>}
      {had.length > 0 && <p className="g-soft">There already for: {listed(had)}.</p>}
      {more && (more.length > 0 ? <Compare list={more} /> : <p className="g-soft">Your basic numbers stay the same. It counts when the moment comes.</p>)}
      {needs.length > 0 && <><h4>It needs</h4><ul className="cs-needs">{needs.map((it) => <li key={it.text} data-met={known ? (it.met ? 'yes' : 'no') : undefined}>{known && <span aria-hidden>{it.met ? '✓' : '✗'}</span>}{capital(it.text)}</li>)}</ul></>}
      {opens.length > 0 && <><h4>It opens the way to</h4><p>{listed(opens.map((it) => it.name))}</p></>}
    </>
  )
}
/** The basic numbers that are others with one more choice, and what it makes of the feats and features they have. */
export function changed(before: { state: GameState; id: string }, after: { state: GameState; id: string }, content: Content): { name: string; from: string; to: string }[] {
  const was = numbersOf(before.state, before.id, content).main
  return [...numbersOf(after.state, after.id, content).main.flatMap((it, i) => (it.value === was[i]!.value ? [] : [{ name: it.name, from: was[i]!.value, to: it.value }])), ...(before.id === after.id ? grown(before.state, after.state, after.id, content) : [])]
}
const capital = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

/** On the card: what it is, and below it in brackets what a point would make of it. */
const Worth = ({ now, then }: SkillWorth) => <span className="cs-worth" title={now === null ? 'Needs a point before anybody can try it' : undefined}>{now ?? <small>needs training</small>}{then && <small>({then})</small>}</span>
export function SkillsPage() {
  const { who, at, say } = useLists()
  const { content, sheet, known, bonus } = who
  const press = usePress()
  const cards = unsaid(skillCards(sheet, content), known)
  const worths = useMemo(() => (known ? skillWorths(who) : new Map<string, SkillWorth>()), [who.stamp])
  const notes = useMemo(() => new Map([...worths].map(([id, it]) => [id, <Worth key={id} {...it} />])), [worths])
  const pick = (id: string) => { if (known) press(pressSkill(who.picks, sheet, id)); else say(first) }
  /** From its place a point comes out alone. */
  const out = (id: string) => who.plan(addRank(who.picks, id, -1))
  const card = cards.find((it) => it.id === at)
  const ability = card && content.skill(card.id)?.ability
  const had = sheet.skills.rows.find((it) => it.id === at)
  const worth = card && worths.get(card.id)
  return (
    <>
      <Head title="Skills">For everything that is not a fight. One point makes you trained, and in a skill of your class it counts for three more.</Head>
      <div className="cs-two">
        <div className="cs-main">
          {known ? <Places places={[{ name: 'Points', room: sheet.skills.room, filled: skillsIn(sheet, content) }]} onOut={out}>
            {bonus && <section><h4>Your favored class brings</h4><div>{([['hp', '1 hit point more'], ['skill', '1 skill point more']] as const).map(([it, name]) => { const on = bonus.picked === it; return <button key={it} type="button" className="cs-place" data-on={on || undefined} data-deed="Choose" aria-pressed={on} onClick={() => who.favor(it)}>{name}</button> })}</div></section>}
            {who.asBefore && canGoOn(sheet) && (() => { const on = who.goesOn === true && sheet.open.skills < sheet.skills.room; return <section><h4>No wish of your own?</h4><div><button type="button" className="cs-place" data-on={on || undefined} aria-pressed={on} data-deed={on ? 'Choose by hand' : 'Go on as before'} title={on ? 'The points are in the skills they have already. Press to take them all out' : 'Puts the points into the skills they have already, the best one first'} onClick={() => who.asBefore!(!on)}>Go on as before</button></div></section> })()}
          </Places> : <Closed>How many you may learn depends on class, species and Intelligence.</Closed>}
          <Shelves list="skills" cards={cards} notes={notes} onPick={pick} />
        </div>
        <Detail idle={!card}>{card ? <><h3>{card.name}</h3><TagWords tags={card.tags} /><p><Told>{card.text}</Told></p>{ability && <p className="g-soft">Goes by {capital(ABILITY_NAMES[ability])}.</p>}{worth && <><p className="cs-total">{worth.now ?? '–'}{worth.then && <small> ({worth.then} with a point)</small>}</p>{worth.now === null && <p className="g-soft">Without a point in it nobody can even try.</p>}{worth.made.length > 0 && <><h4>{had && had.had + had.now === 0 && worth.then ? `What makes the ${worth.then}` : 'What it is made of'}</h4><ul className="cs-made">{worth.made.map((it) => <li key={it.label}><b>{it.value}</b> {capital(it.label)}</li>)}</ul></>}</>}{known && had && had.had + had.now > 0 && <p className="g-soft">{had.had + had.now} {had.had + had.now === 1 ? 'point' : 'points'} in it{had.had > 0 && had.now > 0 ? `, ${had.now} of them new` : ''}.</p>}{card.tags.includes(OF_CLASS) && <p className="g-soft">A skill of your class.</p>}</> : <p className="g-soft">Put the light on a skill.</p>}</Detail>
      </div>
    </>
  )
}

export function SpellsPage() {
  const { studio, who, at } = useLists()
  const { content, sheet, known } = who
  const press = usePress()
  const [turned, setTurned] = useState('0')
  const groups = sheet.spells.filter((it) => it.kind === 'known')
  const group = groups[Number(turned)] ?? groups[0]
  const cards = group ? spellCards(group, content) : []
  const card = cards.find((it) => it.id === at)
  const action = card && content.action(card.id)
  const facts = useMemo((): [string, string][] => {
    if (!action) return []
    const { state, id } = who.as()
    const { save, spell } = action
    return [...(spell ? [['School', content.school(spell.school)?.name ?? capital(spell.school)] as [string, string]] : []),
      ...look(state, content, (w) => actionFacts(w, action, id, Math.max(1, spellbooks(w, id).find((it) => it.id === group!.book)?.casterLevel ?? 1))), ...(save && !save.harmless ? [['Save', saveWords(save)] as [string, string]] : [])]
  }, [action?.id, who.stamp])
  if (!known || !group) return <><Head title="Spells">What you learn is yours for good.</Head><div className="cs-two"><div className="cs-main"><Closed>Which ones there are depends on class and species.</Closed></div></div></>
  const count = ({ rows }: NonNullable<typeof group>) => rows.reduce((sum, it) => sum + it.now, 0)
  const pick = (id: string) => void press(pressSpell(who.picks, group, id))
  return (
    <>
      <Head title="Spells">{group.upTo ? `${group.holder === 'spellbook' ? 'What you write down' : `What you teach your ${group.holder}`} is yours for good. Which of them you have in mind, you decide ${who.fresh ? 'on your first morning' : 'every morning'}.` : 'What you know is yours for good. Every morning you have the power for some spells, and decide only when you cast which ones.'}</Head>
      <div className="cs-two">
        <div className="cs-main" key={turned}>
          {groups.length > 1 && <Leaves leaves={groups.map((it, i) => ({ id: String(i), name: it.level > 0 ? `${groups.some((other) => other.book !== it.book) ? `${it.name}, level` : 'Level'} ${it.level}` : it.name, left: it.room - count(it) }))} now={turned} type={studio.pad.type} onTurn={setTurned} />}
          <Places places={[{ name: group.upTo ? (group.holder === 'spellbook' ? 'Pages of the spellbook' : `What the ${group.holder} keeps in mind`) : 'Places', room: group.room, filled: cards.filter((it) => it.on) }]} onOut={pick}>
            {group.swap && <section><h4>One can go for another</h4><div>{group.swap.spells.map(({ id, name }) => { const on = group.swap!.given === id; return <button key={id} type="button" className="cs-place" data-on={!on || undefined} aria-pressed={on} data-deed={on ? 'Keep it' : 'Give it up'} title={on ? 'Given up. Press to keep it after all' : `Gives up ${name} for another spell of this level`} onClick={() => who.plan(swapSpell(who.picks, sheet, group.book, id))}>{on ? <s>{name}</s> : name}</button> })}</div></section>}
          </Places>
          <Shelves list="spells" cards={cards} onPick={pick} />
        </div>
        <Detail idle={!card}>{card && action ? <><h3>{card.name}</h3><TagWords tags={card.tags} /><p><Told>{card.text}</Told></p><dl>{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl></> : <p className="g-soft">Put the light on a spell.</p>}</Detail>
      </div>
    </>
  )
}
