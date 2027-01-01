// Pages on which one thing is chosen out of a few: species, sex, background, class, archetype, and what a class lets somebody pick. Whatever the light is on is
// worn by the figure at once, and everything about it stands beside it.
import { ABILITY_NAMES, birthright, insteadOf, outlook, splitChoice, type Ability, type Content, type OutlookStep } from '@fukuro/rules'
import { isGlyph, Plank, Told, type GlyphName } from '@fukuro/ui'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { bracketsOf } from '../../game/brackets.ts'
import { chaptersOf, type ChapterId } from '../../game/chapters.ts'
import { FIGURES } from '../../game/making.ts'
import type { PickGroup } from '../../game/level.ts'
import { forWhich, pickCards, pressPick, type Card } from '../../game/picking.ts'
import { symbolOfClass } from '../../game/symbols.ts'
import { signed } from '../../ui/parts.tsx'
import { Asked } from './Asked.tsx'
import { usePress } from './Lists.tsx'
import { Cards, ComesTo, Detail, Gifts, Head, Option, Stage } from './parts.tsx'
import { useLists, usePage } from './page.ts'

interface One { id: string; name: string; text: string; glyph?: GlyphName | undefined; group?: string }
export const capital = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`
/** The class as it is written, without an archetype. */
const PLAIN = 'as-written'
type Choosing = 'species' | 'sex' | 'background' | 'class' | 'archetype'
const WORDS: Record<Choosing, [string, string]> = {
  species: ['Species', 'What you were born as. It gives you a body, senses, and something that others cannot do.'],
  sex: ['Sex', 'How your figure is built to begin with. Every slider still goes both ways.'],
  background: ['Background', 'What you did before anybody called you a hero. It has left you a small gift.'],
  class: ['Class', 'What you have learned to do in earnest.'],
  archetype: ['Archetype', 'A class with some of its abilities swapped for others. Nobody needs one.'],
}

export function OptionsPage({ chapter }: { chapter: Choosing }) {
  const { making, at, onward } = usePage()
  const { leap } = useLists()
  const { content, choice, now } = making
  const options: One[] = chapter === 'species' ? making.peoples.map(({ id, name, text = '' }) => ({ id, name, text }))
    : chapter === 'sex' ? FIGURES.map((it) => ({ id: it.id, name: it.name, text: `Everybody in the story will say "${it.pronoun}".` }))
    : chapter === 'background' ? making.backgrounds.map(({ id, name, line, group, glyph }) => ({ id, name, text: line, group, ...(glyph && isGlyph(glyph) ? { glyph } : {}) }))
    : chapter === 'class' ? making.kinds.map((it) => ({ id: it.id, name: it.name, text: it.text ?? '', glyph: symbolOfClass(it.class, content) }))
    : [{ id: PLAIN, name: `${now.name}, as written`, text: 'Everything the class has, and nothing swapped.', glyph: symbolOfClass(now.class, content) }, ...making.archetypes.map(({ id, name, text = '' }) => ({ id, name, text }))]
  const chosen = !making.has(chapter) ? null : { species: choice.ancestry, sex: choice.looks.figure, background: choice.background, class: choice.kind, archetype: choice.archetypes[0] ?? PLAIN }[chapter]
  const choose = (id: string) => {
    if (id === chosen) return onward()
    if (chapter === 'species') making.people(id)
    else if (chapter === 'sex') making.figure(id)
    else if (chapter === 'background') making.background(id)
    else if (chapter === 'class') making.kind(id)
    else making.archetype(id === PLAIN ? null : id)
    leap()
  }
  const tries = chapter === 'species' || chapter === 'sex' || chapter === 'class' ? chapter : null
  const looked = options.find((it) => it.id === at) ?? options.find((it) => it.id === chosen) ?? null
  const trying = looked?.id ?? null
  useEffect(() => { if (tries) making.try(trying === null ? null : tries, trying ?? '') }, [tries, trying, choice])
  useEffect(() => () => making.try(null), [making, tries])
  const [title, text] = WORDS[chapter]
  if (chapter === 'archetype' && !making.has('class')) return <><Head title={title}>{text}</Head><Missing to="class">An archetype changes a class, so the class comes first.</Missing></>
  const groups = [...new Set(options.map((it) => it.group ?? ''))]
  const traits = chapter === 'species' && chosen ? making.ancestry.alternates : []
  const trait = traits.find((it) => it.feature === at)
  return (
    <>
      <Head title={title}>{text}</Head>
      <div className="cs-three">
        <div className="cs-options" role="tabpanel" data-ui-lane>
          {groups.map((group, g) => <section key={group}>{group && <h3>{group}</h3>}{options.filter((it) => (it.group ?? '') === group).map((it, i) => (
            <Option key={it.id} at={it.id} name={it.name} text={it.text} glyph={it.glyph} on={it.id === chosen} first={chosen ? it.id === chosen : g === 0 && i === 0} deed={it.id === chosen ? 'Go on' : 'Choose'} onPick={() => choose(it.id)} />
          ))}</section>)}
          {traits.length > 0 && <section><h3>Instead of what is usual</h3>{traits.map((it) => { const { name, text = '' } = content.feature(it.feature); return <Option key={it.feature} at={it.feature} name={name} text={text} on={choice.traits.includes(it.feature)} onPick={() => making.trait(it.feature)} /> })}</section>}
        </div>
        <Stage />
        <Detail>
          {trait ? <><h3>{content.feature(trait.feature).name}</h3><p><Told>{content.feature(trait.feature).text ?? ''}</Told></p><p className="g-soft">Instead of {insteadOf(content, trait).join(', ')}.</p></>
            : looked ? <About chapter={chapter} one={looked} /> : <p className="g-soft">Nothing is chosen for you here.</p>}
        </Detail>
      </div>
      {(chapter === 'class' || chapter === 'archetype') && <Levels one={looked} />}
    </>
  )
}
/** X shows all levels, here and from the button beside it. */
function Levels({ one }: { one: One | null }) {
  const { making, levels, say } = usePage()
  const isKind = one !== null && making.kinds.some((it) => it.id === one.id)
  const show = () => (one ? levels(isKind ? one.id : making.now.id, isKind || one.id === PLAIN ? null : one.id) : say('Put the light on a class first.'))
  return <button type="button" hidden data-ui-key="x" data-ui-words="All levels" onClick={show} />
}
const All = ({ kind, archetype }: { kind: string; archetype: string | null }) => { const { levels } = usePage(); return <Plank data-ui-skip className="cs-all" onClick={() => levels(kind, archetype)}>All levels</Plank> }
export function Missing({ to, children }: { to: ChapterId; children: ReactNode }) {
  const { making, go } = usePage()
  return <div className="cs-missing" role="tabpanel"><p>{children}</p><Plank data-first="" onClick={() => go(to)}>{`To: ${chaptersOf(making).find((it) => it.id === to)!.name}`}</Plank></div>
}

const BAB = { full: 'Best', 'three-quarters': 'Good', half: 'Weak', none: 'None' } as const
const SAVES = { fort: 'Fortitude', ref: 'Reflex', will: 'Will' } as const
function About({ chapter, one: { id, name, text } }: { chapter: Choosing; one: One }) {
  const { making } = usePage()
  const { content } = making
  if (chapter === 'species') {
    const it = content.ancestry(id)
    const { freeScores, bonusFeats, bonusSkills, features } = birthright(content, id, id === making.choice.ancestry ? making.choice.traits : [])
    return (
      <>
        <h3>{name}</h3>{text && <p><Told>{text}</Told></p>}
        <Gifts list={[
          ...Object.entries(it.scores).flatMap(([ability, n]) => (n ? [{ by: signed(n), bad: n < 0, name: capital(ABILITY_NAMES[ability as Ability]) }] : [])),
          ...(freeScores > 0 ? [{ by: '+2', name: 'Gifted', text: `${freeScores === 1 ? 'One ability' : 'Two abilities'} of your choice.` }] : []),
          ...(bonusFeats > 0 ? [{ by: `+${bonusFeats}`, name: 'Versatile', text: `${bonusFeats === 1 ? 'A feat' : 'Feats'} more at the beginning.` }] : []),
          ...(bonusSkills > 0 ? [{ by: `+${bonusSkills}`, name: 'Skilled', text: `Skill ${bonusSkills === 1 ? 'point' : 'points'} more with every level.` }] : []),
          ...(it.size !== 'medium' || it.speed !== 30 ? [{ name: 'Build', text: `${capital(it.size)}, and ${it.speed} feet in one move.` }] : []),
          ...features.map((f) => { const { name, text = '' } = content.feature(f); return { name, text } }),
        ]} />
        {it.alternates.length > 0 && !making.has('species') && <p className="g-soft">{it.alternates.length} other gifts can take the place of these, once you have chosen.</p>}
      </>
    )
  }
  if (chapter === 'background') {
    const it = content.background(id)
    return <><h3>{name}</h3><p className="cs-lore">{it.line}</p>{it.text && <p>{it.text}</p>}<Gifts list={it.features.map((f) => { const { name, text = '' } = content.feature(f); return { name, text } })} /></>
  }
  if (chapter === 'sex') return <><h3>{name}</h3><p>{text}</p>{!making.has('species') && <p className="g-soft">Without a species you are still made of clay.</p>}</>
  const kind = chapter === 'class' ? making.kinds.find((it) => it.id === id)! : making.now
  if (chapter === 'class') return <><h3>{name}</h3><ClassFacts content={content} cls={kind.class} /><Soon content={content} cls={kind.class} /><All kind={id} archetype={null} /></>
  return (
    <>
      <h3>{name}</h3>{text && <p><Told>{text}</Told></p>}
      {id === PLAIN ? <Soon content={content} cls={kind.class} /> : <Swaps content={content} cls={kind.class} archetype={id} />}
      <All kind={kind.id} archetype={id === PLAIN ? null : id} />
    </>
  )
}
/** What a class is good at. */
export function ClassFacts({ content, cls: id }: { content: Content; cls: string }) {
  const cls = content.progression(id)
  return (
    <>
      {cls.text && <p><Told>{cls.text}</Told></p>}
      <dl><div><dt>Hit die</dt><dd>d{cls.hitDie}</dd></div><div><dt>In a fight</dt><dd>{BAB[cls.bab]}</dd></div><div><dt>Strong saves</dt><dd>{cls.goodSaves.map((it) => SAVES[it]).join(', ')}</dd></div><div><dt>Skill points</dt><dd>{cls.skillPoints} + Intelligence</dd></div>{cls.casting && <div><dt>Spells</dt><dd>{capital(ABILITY_NAMES[cls.casting.ability])}, {cls.casting.kind}</dd></div>}</dl>
    </>
  )
}
/** What an archetype swaps, level by level. */
export function Swaps({ content, cls, archetype }: { content: Content; cls: string; archetype: string }) {
  const steps = outlook(content, cls, [archetype]).filter((it) => it.by || it.out)
  return <ul className="cs-swaps">{[...new Set(steps.map((it) => it.level))].map((level) => { const mine = steps.filter((it) => it.level === level); return <li key={level}><i>{level}</i><span>{mine.filter((it) => it.out).map((it, i) => <s key={i}>{it.name}</s>)}{mine.filter((it) => it.by).map((it, i) => <span key={i}><b>{it.name}</b> <small><Told>{it.text}</Told></small></span>)}</span></li> })}</ul>
}
/** What the first levels bring. */
function Soon({ content, cls }: { content: Content; cls: string }) { return <Steps steps={outlook(content, cls, [], Math.min(5, content.experience['highest-level'] ?? 20))} /> }
/** What comes on which level. What one chooses oneself stands out. */
export const Steps = ({ steps }: { steps: readonly OutlookStep[] }) => <ul className="cs-soon">{[...new Set(steps.map((it) => it.level))].map((level) => <li key={level}><i>{level}</i><span>{steps.filter((it) => it.level === level).map((it, i) => <span key={i} data-is={it.is}>{it.name}{it.count > 1 ? ` ×${it.count}` : ''}</span>)}</span></li>)}</ul>

/** What a class lets somebody pick and what is no feat: domains, a school. */
export function PicksPage({ choice }: { choice: string }) {
  const { making } = usePage()
  const chapter = chaptersOf(making).find((it) => it.id === `pick:${choice}`)
  const group = making.sheet.picks.find(({ shelf }) => shelf !== 'feat' && shelf.choice === choice)
  if (!group || !chapter) return null
  const { text = '' } = making.content.progression((group.shelf as { progression: string }).progression).choices[choice] ?? {}
  if (!making.known) return <><Head title={chapter.name}>{text}</Head><Missing to="species">Species and class come first.</Missing></>
  return <PickList group={group} name={chapter.name} text={text} stage={<Stage />} />
}
/** `stage`: whatever stands between the list and what is said about it. */
export function PickList({ group, name, text, stage }: { group: PickGroup; name: string; text: string; stage?: ReactNode }) {
  const { who, at, leap } = useLists()
  const press = usePress()
  const cards = pickCards(group, who.content)
  const looked = cards.find((it) => it.id === at) ?? cards.find((it) => it.on)
  const comesTo = useMemo(() => { if (!looked || !who.known) return null; const { state, id } = who.as(); return bracketsOf(state, who.content, id, group.picked.find((it) => it === looked.id || splitChoice(it)[0] === looked.id) ?? looked.id) }, [who.stamp, looked?.id])
  const left = group.room - group.picked.length
  const [ask, setAsk] = useState<string | null>(null)
  const asked = group.options.find((it) => it.id === ask)
  const pick = (id: string, what?: string) => {
    const did = pressPick(who.picks, group, who.content, id, what)
    setAsk(press(did))
    // Where there is only one to choose, that was it. Whoever takes it out again stays.
    if ('plan' in did && group.room === 1 && !group.picked.includes(id)) leap()
  }
  const option = (it: Card, i: number) => <Option key={it.id} at={it.id} name={it.name} text={it.text} glyph={it.glyph} on={it.on} because={it.because} first={i === 0} onPick={() => pick(it.id)} />
  return (
    <>
      <Head title={name}>{text} {group.room > 1 && <b className="cs-count">{left > 0 ? `${left} still open.` : 'All chosen.'}</b>}</Head>
      <div className={stage ? 'cs-three' : 'cs-two'}>
        {stage ? <div className="cs-options" role="tabpanel" data-ui-lane><section>{cards.map(option)}</section></div>
          : <div className="cs-main"><Cards groups={[{ name: '', cards }]} empty="There is nothing to choose here." onPick={pick} /></div>}
        {stage}
        <Detail>{looked ? <><h3>{looked.name}</h3><p><Told>{looked.text}</Told><ComesTo of={comesTo} /></p>{looked.because && <p className="g-bad">{looked.because}</p>}</> : <p className="g-soft">Nothing is chosen for you here.</p>}</Detail>
      </div>
      {asked && <Asked title={`${asked.name}: which one?`} options={forWhich(who.as().state, who.content, who.as().id, asked)} onPick={(what) => pick(asked.id, what)} onClose={() => setAsk(null)} />}
    </>
  )
}
