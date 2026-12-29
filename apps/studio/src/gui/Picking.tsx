// The pages of the hero editor on which feats, skills and spells are picked. What there is comes from the same sheet as a new level (game/level.ts); what suits the
// class is picked already, so nobody has to do anything here.
import { ABILITY_NAMES, insteadOf, look, splitChoice, type Ability } from '@fukuro/rules'
import { Choice, Glyph, Row, Told } from '@fukuro/ui'
import type { ReactNode } from 'react'
import { addRank, addSpell, nameFor, optionsAfter, shelfName, togglePick, type PickGroup, type SpellGroup } from '../game/level.ts'
import type { Making, Picking } from '../game/making.ts'
import { content } from '../studio.ts'
import { signed } from '../ui/parts.tsx'
import { after } from './after.ts'

/** How much is left, and what to do if it is nothing and somebody wants another one. */
const Left = ({ title, left, full }: { title: string; left: number; full: string }) => <h3>{title}<small className={left > 0 ? 'g-left' : ''}>{left > 0 ? `${left} left` : full}</small></h3>
/** Something that is in or out. `because`: why it cannot be picked now. */
function Pickable({ first, name, text, on, because, note, value, onPick }: { first: boolean; name: ReactNode; text: string; on: boolean; because?: string | null | undefined; note?: string | undefined; value?: ReactNode; onPick: () => void }) {
  return (
    <Row data-first={first ? '' : undefined} on={on} aria-pressed={on} aria-disabled={Boolean(because) || undefined} data-deed={because ? '' : on ? 'Take out' : 'Choose'} title={because ?? ''} className="g-calling g-pickable" onClick={() => { if (!because) onPick() }}>
      <i className="g-in" aria-hidden>{on && <i />}</i>
      <span className="words"><b>{name}</b><small>{typeof text === 'string' ? <Told>{text}</Told> : text}</small>{note && <small className="g-pick-note">{note}</small>}</span>
      {value !== undefined && <b className="g-pick-value">{value}</b>}
    </Row>
  )
}
/** For the buttons: as suggested, or all of it anew, and the rest if something is left. */
function Ways({ making, page }: { making: Making; page: Picking }) {
  const suggested = making.suggested(page)
  return (
    <>
      <button type="button" hidden data-ui-key="x" data-ui-words={suggested ? 'Take all out' : 'As suggested'} onClick={() => (suggested ? making.empty(page) : making.suggest(page))} />
      <button type="button" hidden data-ui-key="y" data-ui-words="Choose the rest" disabled={!making.incomplete} onClick={() => making.fillUp()} />
    </>
  )
}

/** What a people has from birth, line by line. */
function gifts({ ancestry, birth }: Making): { name: string; text: string }[] {
  const scores = Object.entries(ancestry.scores).map(([a, n]) => `${ABILITY_NAMES[a as Ability]} ${signed(n)}`)
  const { freeScores, bonusFeats, bonusSkills, features } = birth
  const usual = features.filter((f) => !ancestry.alternates.some((it) => it.feature === f))
  return [
    ...(scores.length > 0 ? [{ name: 'Scores', text: `${scores.join(', ').replace(/^./, (c) => c.toUpperCase())}.` }] : []),
    ...(ancestry.size !== 'medium' || ancestry.speed !== 30 ? [{ name: 'Build', text: `${ancestry.size.replace(/^./, (c) => c.toUpperCase())}, and ${ancestry.speed} feet in one move.` }] : []),
    ...(freeScores > 0 ? [{ name: 'Gifted', text: `${freeScores === 1 ? 'One score' : 'Two scores'} of your choice ${freeScores === 1 ? 'is' : 'are'} 2 higher. You choose on the page of the scores.` }] : []),
    ...(bonusFeats > 0 ? [{ name: 'Versatile', text: `${bonusFeats} ${bonusFeats === 1 ? 'feat' : 'feats'} more at the beginning.` }] : []),
    ...(bonusSkills > 0 ? [{ name: 'Skilled', text: `${bonusSkills} skill ${bonusSkills === 1 ? 'point' : 'points'} more with each level.` }] : []),
    ...usual.map((f) => { const { name, text = '' } = content.feature(f); return { name, text } }),
  ]
}
export function People({ making }: { making: Making }) {
  const { peoples, ancestry, choice } = making
  const { alternates } = ancestry
  return (
    <>
      {peoples.length > 1 ? peoples.map((it) => (
        <Row key={it.id} data-first={it === ancestry ? '' : undefined} on={it === ancestry} aria-pressed={it === ancestry} data-deed={it === ancestry ? '' : 'Choose'} className="g-calling" onClick={() => making.people(it.id)}>
          <span className="words"><b>{it.name}</b><small>{it.text && <Told>{it.text}</Told>}</small></span>
        </Row>
      )) : <p className="g-points"><b>{ancestry.name}</b> <span className="g-soft">{ancestry.text}</span></p>}
      <section className="g-slides"><h3>What they have from birth</h3><ul className="g-gifts">{gifts(making).map((it) => <li key={it.name}><b>{it.name}.</b> {it.text && <Told>{it.text}</Told>}</li>)}</ul></section>
      {alternates.length > 0 && <section className="g-slides">
        <h3>Or instead of that</h3>
        {alternates.map((it, i) => {
          const { name, text = '' } = content.feature(it.feature)
          return <Pickable key={it.feature} first={peoples.length === 1 && i === 0} name={name} text={text} on={choice.traits.includes(it.feature)} note={`Instead of ${insteadOf(content, it).join(', ')}.`} onPick={() => making.trait(it.feature)} />
        })}
      </section>}
    </>
  )
}
export function Feats({ making }: { making: Making }) {
  const groups = making.sheet.picks.filter((g) => g.room > 0)
  return <>{groups.map((group, i) => <Shelf key={shelfName(group.shelf)} making={making} group={group} first={i === 0} />)}<Ways making={making} page="feats" /></>
}
function Shelf({ making, group: { shelf, room, picked, options }, first }: { making: Making; group: PickGroup; first: boolean }) {
  const mine = new Map(picked.map((f) => splitChoice(f)))
  const nameOf = (feature: string) => content.feature(feature).name
  const others = options.filter((o) => mine.has(o.id) || !o.taken)
  const reach = (o: (typeof options)[number]) => mine.has(o.id) || o.because.length === 0 || (o.way !== undefined && o.way.length <= room)
  const fits = others.filter(reach)
  return (
    <section className="g-slides">
      <Left title={shelfName(shelf)} left={room - picked.length} full={room === 1 ? 'one' : `${room} of ${room}. Another one takes the place of the oldest`} />
      {fits.map((o, i) => {
        const whatFor = mine.has(o.id) ? optionsAfter(content, o.id) : null
        const now = whatFor?.find((it) => it.value === mine.get(o.id))
        return [
          <Pickable key={o.id} first={first && i === 0} name={o.name} text={o.text} on={mine.has(o.id)} note={!mine.has(o.id) && o.way ? `Brings ${o.way.slice(0, -1).map(nameOf).join(' and ')} along, which it needs.` : undefined}
            onPick={() => making.plan(togglePick(making.made.picks, shelf, o.id, room, content, { way: o.way, prefer: making.things }))} />,
          whatFor && <Choice key={`${o.id} for`} className="g-pick-for" name="For" value={now?.label} turn={(by) => making.plan(nameFor(making.made.picks, shelf, o.id, after(whatFor, now ?? whatFor[0]!, by).value))} />,
        ]
      })}
      {fits.length < others.length && <><h3>Not yet possible</h3>{others.filter((o) => !reach(o)).map((o) => <Pickable key={o.id} first={false} name={o.name} text={o.text} on={false} because={o.because.join(' ')} note={o.because.join(' ')} onPick={() => {}} />)}</>}
    </section>
  )
}

export function Skills({ making }: { making: Making }) {
  const { skills, open } = making.sheet
  const { state, ids } = making.prepared
  const id = ids[making.key]!
  const totals = look(state, content, (w) => new Map(skills.rows.map((r) => [r.id, w.stat(id, r.id).total])))
  return (
    <section className="g-slides">
      <Left title="Skill points" left={open.skills} full={`${skills.room} of ${skills.room}. Take one out to choose another`} />
      <p className="g-soft g-pick-hint"><Glyph name="star" size="1em" /> A skill of the class: whoever has learned it is 3 better.</p>
      {skills.rows.map((r, i) => (
        <Pickable key={r.id} first={i === 0} name={<>{r.name}{r.own && <Glyph name="star" size="0.9em" title="A skill of the class" />}</>} text={r.text} on={r.now > 0} value={signed(totals.get(r.id) ?? 0)}
          because={r.now === 0 && open.skills === 0 ? 'No skill point is left. Take another skill out first.' : null} onPick={() => making.plan(addRank(making.made.picks, r.id, r.now > 0 ? -1 : 1))} />
      ))}
      <Ways making={making} page="skills" />
    </section>
  )
}

const titleOf = ({ upTo, level, kind }: SpellGroup) => (upTo ? 'Written into the spellbook' : `${level === 0 ? 'Cantrips' : `Level ${level}`}${kind === 'prepared' ? level === 0 ? ', as often as you like' : ', prepared for the first day' : ''}`)
export function Spells({ making }: { making: Making }) {
  return <>{making.sheet.spells.map((group, i) => <Slots key={`${group.book}${group.kind}${group.level}`} making={making} group={group} first={i === 0} />)}<Ways making={making} page="spells" /></>
}
function Slots({ making, group, first }: { making: Making; group: SpellGroup; first: boolean }) {
  const { rows, room } = group
  const left = room - rows.reduce((sum, r) => sum + r.now, 0)
  const step = (spell: string, by: 1 | -1) => making.plan(addSpell(making.made.picks, group, spell, by))
  return (
    <section className="g-slides">
      <Left title={titleOf(group)} left={left} full={`${room} of ${room}. Take one out to choose another`} />
      {rows.map((r, i) => (group.kind === 'prepared' && group.level > 0
        ? <Choice key={r.id} data-first={first && i === 0 ? '' : undefined} className="g-pick-count" name={r.name} title={r.text} value={r.now} aria-valuenow={r.now} data-least={r.now === 0 || undefined} data-most={left === 0 || undefined} turn={(by) => { if (by > 0 ? left > 0 : r.now > 0) step(r.id, by) }} />
        : <Pickable key={r.id} first={first && i === 0} name={r.name} text={r.text} on={r.now > 0} because={r.now === 0 && left === 0 ? 'There is no room left. Take another one out first.' : null} onPick={() => step(r.id, r.now > 0 ? -1 : 1)} />))}
    </section>
  )
}
