// Feats, skills and spells: places to fill, tags that narrow things down, and cards to choose from. What there is and what a press does comes from game/picking.ts.
import { ABILITY_NAMES, look, needsOf, outlook, splitChoice, type LevelUp } from '@fukuro/rules'
import { TagBar, Told } from '@fukuro/ui'
import { useMemo, useState, type ReactNode } from 'react'
import { pickName } from '../../game/chapters.ts'
import { optionsAfter } from '../../game/level.ts'
import { numbersOf } from '../../game/numbers.ts'
import { featCards, featPlaces, lostWith, OF_CLASS, pressFeat, pressSkill, pressSpell, sift, skillCards, spellCards, type Card, type ListName, type Pressed } from '../../game/picking.ts'
import { Asked } from './Asked.tsx'
import { Cards, Compare, Detail, Head, Leaves, listed, Places, TagKey, TagWords, type Place } from './parts.tsx'
import { usePage } from './page.ts'

/** The cards, with the tags above them. `at`: what the light is on. */
function Shelves({ list, cards, notes, onPick }: { list: ListName; cards: readonly Card[]; notes?: ReadonlyMap<string, ReactNode>; onPick: (id: string) => void }) {
  const { studio } = usePage()
  const [on, setOn] = useState<readonly string[]>([])
  const { pills, groups } = sift(list, cards, on)
  const clear = () => setOn([])
  return (
    <>
      <TagBar rows={[{ pills }]} type={studio.pad.type} onTag={(tag) => setOn(on.includes(tag) ? on.filter((it) => it !== tag) : [...on, tag])} onClear={clear} />
      <Cards groups={groups} empty="Nothing has all of these tags." {...(notes ? { notes } : {})} onPick={onPick} />
      <TagKey studio={studio} onClear={clear} />
    </>
  )
}
/** Nobody can say yet how much there is to choose. The cards can be read all the same. */
function Closed({ children }: { children: ReactNode }) {
  const { making, go } = usePage()
  const to = making.has('class') ? 'species' : 'class'
  return <button type="button" className="cs-closed" data-deed="Go there" onClick={() => go(to)}>You can look around already. {children} <b>{to === 'class' ? 'Class' : 'Species'} ›</b></button>
}
/** Does what a press has said, and tells why if it did nothing. */
function usePress(): (did: Pressed, id?: string) => string | null {
  const { making, say } = usePage()
  return (did, id) => {
    if ('ask' in did) return did.ask
    if (!('plan' in did)) { say(did.say); return null }
    const before = making.made.picks
    making.plan(did.plan)
    say(did.say ?? (id ? lostWith(making.content, id, before, making.made.picks) : null))
    return null
  }
}
const first = 'Species and class come first: they say how many there are.'
/** Before that nothing stands in the way of a card, because nobody knows. */
const unsaid = (cards: Card[], known: boolean) => (known ? cards : cards.map((it) => ({ ...it, on: false, because: null })))

export function FeatsPage() {
  const { making, at, say } = usePage()
  const { content, sheet, known } = making
  const press = usePress()
  const [ask, setAsk] = useState<string | null>(null)
  const plan = making.made.picks as LevelUp
  const cards = unsaid(featCards(sheet, content), known)
  const glyphs = new Map(cards.map((it) => [it.id, it.glyph]))
  const pick = (id: string, what?: string): void => { if (!known) return say(first); setAsk(press(pressFeat(plan, sheet, content, id, what), id)) }
  const places = featPlaces(sheet, content).map(({ shelf, room, picked }): Place => ({
    name: shelf === 'feat' ? 'Any feat' : content.progression(shelf.progression).choices[shelf.choice]?.name ?? 'From your class', room,
    filled: picked.map((f) => ({ id: splitChoice(f)[0], name: pickName(content, f), glyph: glyphs.get(splitChoice(f)[0]) ?? 'rise' })),
  }))
  const later = useMemo(() => (making.has('class') ? outlook(content, making.now.class, making.choice.archetypes).filter((it) => it.level > 1 && !it.out && (it.is === 'feat' || it.is === 'choice')).slice(0, 6) : []), [making.choice])
  const card = cards.find((it) => it.id === at)
  return (
    <>
      <Head title="Feats">What you can do that others cannot.{known ? ' The list is empty until you fill it.' : ''}</Head>
      <div className="cs-two">
        <div className="cs-main">
          {known ? <Places places={places} onOut={(id) => pick(id)} /> : <Closed>How many you may choose depends on class and species.</Closed>}
          <Shelves list="feats" cards={cards} onPick={(id) => pick(id)} />
        </div>
        <Detail idle={!card}>{card ? <FeatFacts card={card} cards={cards} /> : <><p className="g-soft">Put the light on a feat.</p>{later.length > 0 && <><h4>You learn more on level</h4><ul className="cs-soon">{later.map((it, i) => <li key={i}><i>{it.level}</i>{it.name}</li>)}</ul></>}</>}</Detail>
      </div>
      {ask && <Asked title={`${content.feature(ask).name}: for what?`} options={optionsAfter(content, ask)!} onPick={(what) => pick(ask, what)} onClose={() => setAsk(null)} />}
    </>
  )
}
function FeatFacts({ card, cards }: { card: Card; cards: readonly Card[] }) {
  const { making } = usePage()
  const { content, choice, known } = making
  const alone = useMemo(() => making.with(), [choice])
  const id = alone.ids[making.key]!
  const needs = useMemo(() => look(alone.state, content, (w) => needsOf(w, id, card.id)), [alone, card.id])
  const more = useMemo(() => {
    if (!known || card.on || card.because) return null
    const { picks } = making.made
    // Where it has to be said what for, anything shows the same numbers, or none.
    const what = optionsAfter(content, card.id)?.[0]?.value
    const did = pressFeat(picks, making.sheet, content, card.id, what)
    if (!('plan' in did)) return null
    const next = making.with({ picks: did.plan })
    const [before, after] = [numbersOf(alone.state, id, content).main, numbersOf(next.state, next.ids[making.key]!, content).main]
    return after.flatMap((it, i) => (it.value === before[i]!.value ? [] : [{ name: it.name, from: before[i]!.value, to: it.value }]))
  }, [alone, card.id, card.on, card.because])
  const opens = cards.filter((it) => content.feature(it.id).prerequisites.some((p) => 'feature' in p && p.feature === card.id))
  return (
    <>
      <h3>{card.name}</h3><TagWords tags={card.tags} /><p><Told>{card.text}</Told></p>
      {more && (more.length > 0 ? <Compare list={more} /> : <p className="g-soft">Your basic numbers stay the same. It counts when the moment comes.</p>)}
      {needs.length > 0 && <><h4>It needs</h4><ul className="cs-needs">{needs.map((it) => <li key={it.text} data-met={known ? (it.met ? 'yes' : 'no') : undefined}>{known && <span aria-hidden>{it.met ? '✓' : '✗'}</span>}{capital(it.text)}</li>)}</ul></>}
      {opens.length > 0 && <><h4>It opens the way to</h4><p>{listed(opens.map((it) => it.name))}</p></>}
    </>
  )
}
const capital = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

export function SkillsPage() {
  const { making, at, say } = usePage()
  const { content, sheet, known, choice } = making
  const press = usePress()
  const cards = unsaid(skillCards(sheet, content), known)
  const totals = useMemo(() => { if (!known) return new Map<string, string>(); const { state, ids } = making.with(); return new Map(numbersOf(state, ids[making.key]!, content).skills.map((it) => [it.key, it.value])) }, [choice])
  const pick = (id: string) => { if (known) press(pressSkill(making.made.picks, sheet, id)); else say(first) }
  const card = cards.find((it) => it.id === at)
  const ability = card && content.skill(card.id)?.ability
  const favors = making.ancestry.favoredClasses > 0
  return (
    <>
      <Head title="Skills">For everything that is not a fight. One point makes you trained, and in a skill of your class it counts for three more.</Head>
      <div className="cs-two">
        <div className="cs-main">
          {known ? <Places places={[{ name: 'Points', room: sheet.skills.room, filled: cards.filter((it) => it.on) }]} onOut={pick}>
            {favors && <section><h4>Your favored class brings</h4><div>{([['hp', '1 hit point more'], ['skill', '1 skill point more']] as const).map(([it, name]) => { const on = making.has('favored') && choice.favored === it; return <button key={it} type="button" className="cs-place" data-on={on || undefined} data-deed="Choose" aria-pressed={on} onClick={() => making.favor(it)}>{name}</button> })}</div></section>}
          </Places> : <Closed>How many you may learn depends on class, species and Intelligence.</Closed>}
          <Shelves list="skills" cards={cards} notes={totals} onPick={pick} />
        </div>
        <Detail idle={!card}>{card ? <><h3>{card.name}</h3><TagWords tags={card.tags} /><p><Told>{card.text}</Told></p>{ability && <p className="g-soft">Goes by {capital(ABILITY_NAMES[ability])}.</p>}{known && <p className="cs-total">{totals.get(card.id)}</p>}{known && totals.get(card.id) === '–' && <p className="g-soft">Only for those who have learned it.</p>}{card.tags.includes(OF_CLASS) && <p className="g-soft">A skill of your class.</p>}</> : <p className="g-soft">Put the light on a skill.</p>}</Detail>
      </div>
    </>
  )
}

export function SpellsPage() {
  const { studio, making, at } = usePage()
  const { content, sheet, known } = making
  const press = usePress()
  const [turned, setTurned] = useState('0')
  const groups = sheet.spells.filter((it) => it.kind === 'known')
  const group = groups[Number(turned)] ?? groups[0]
  if (!known || !group) return <><Head title="Spells">What you write down is yours for good.</Head><div className="cs-two"><div className="cs-main"><Closed>Which ones there are depends on class and species.</Closed></div></div></>
  const cards = spellCards(group, content)
  const count = ({ rows }: typeof group) => rows.reduce((sum, it) => sum + it.now, 0)
  const pick = (id: string) => void press(pressSpell(making.made.picks, group, id))
  const card = cards.find((it) => it.id === at)
  const action = card && content.action(card.id)
  return (
    <>
      <Head title="Spells">What you write down is yours for good. Which of them you have in mind, you decide on your first morning.</Head>
      <div className="cs-two">
        <div className="cs-main" key={turned}>
          {groups.length > 1 && <Leaves leaves={groups.map((it, i) => ({ id: String(i), name: it.level > 0 ? `Level ${it.level}` : it.name, left: it.room - count(it) }))} now={turned} type={studio.pad.type} onTurn={setTurned} />}
          <Places places={[{ name: group.upTo ? 'Pages of the spellbook' : 'Places', room: group.room, filled: cards.filter((it) => it.on) }]} onOut={pick} />
          <Shelves list="spells" cards={cards} onPick={pick} />
        </div>
        <Detail idle={!card}>{card && action ? <><h3>{card.name}</h3><TagWords tags={card.tags} /><p><Told>{card.text}</Told></p>{action.spell && <dl><div><dt>School</dt><dd>{content.school(action.spell.school)?.name ?? capital(action.spell.school)}</dd></div></dl>}</> : <p className="g-soft">Put the light on a spell.</p>}</Detail>
      </div>
    </>
  )
}
