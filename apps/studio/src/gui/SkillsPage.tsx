// The book of skills above the action bar: everything a hero can do. A press takes something in the hand, the next one lays it into the bar.
// Marked together they go as a group. What lies where: game/desk.ts.
import { everything, keyOf, type Ability, type Group } from '@fukuro/crpg'
import { Glyph, hears, picking, picks, Row, type GlyphName } from '@fukuro/ui'
import { useLayoutEffect, useRef } from 'react'
import { carrierOf, landOn } from '../game/carry.ts'
import { symbolOf } from '../game/symbols.ts'
import { content, type Studio } from '../studio.ts'
import { AbilityFacts, COST } from '../ui/ability.tsx'
import { personOf } from '../ui/people.tsx'
import type { PageProps } from './Book.tsx'
import { Foot } from './parts.tsx'
import { Belt, dragged, Hand } from './Slots.tsx'
import { Who } from './Who.tsx'

/** The kinds of the book. "spell" is whatever has a level. */
const KINDS: { id: Group | 'spell'; name: string; short: string; glyph: GlyphName }[] = [
  { id: 'attack', name: 'Attacks', short: 'Attacks', glyph: 'sword' }, { id: 'ability', name: 'Abilities', short: 'Abilities', glyph: 'star' }, { id: 'stance', name: 'Stances, on until switched off', short: 'Stances', glyph: 'shield' },
  { id: 'maneuver', name: 'Maneuvers', short: 'Maneuvers', glyph: 'trip' }, { id: 'tactic', name: 'Tactics', short: 'Tactics', glyph: 'hourglass' }, { id: 'potion', name: 'Potions', short: 'Potions', glyph: 'potion' }, { id: 'device', name: 'Scrolls and wands', short: 'Scrolls and wands', glyph: 'scroll' }, { id: 'spell', name: 'Spells', short: 'Spells', glyph: 'spiral' },
]
const kindOf = (a: Ability): string => (a.spell !== null ? 'spell' : a.group)
/** The list in chapters: what belongs together, then the spells by their level. */
export function chaptersOfKit(kit: readonly Ability[]): { title: string; abilities: Ability[] }[] {
  const spells = kit.filter((a) => a.spell !== null)
  const levels = [...new Set(spells.map((a) => a.spell!.level))].sort((a, b) => a - b)
  return [
    ...KINDS.filter((k) => k.id !== 'spell').map(({ id, name }) => ({ title: name, abilities: kit.filter((a) => kindOf(a) === id) })),
    ...levels.map((level) => ({ title: level === 0 ? 'Cantrips, as often as you like' : `Spells of level ${level}`, abilities: spells.filter((a) => a.spell!.level === level) })),
  ].filter((c) => c.abilities.length > 0)
}
export function SkillsPage({ studio, id }: PageProps) {
  const desk = studio.desk!
  const commander = studio.commander!
  const { state } = commander.session.snapshot
  const kit = commander.kitOf(id)
  const there = KINDS.filter((k) => kit.some((a) => kindOf(a) === k.id))
  const sort = there.some((k) => k.id === desk.sort) ? desk.sort : null
  const chapters = chaptersOfKit(sort ? kit.filter((a) => kindOf(a) === sort) : kit)
  const { carried, light, marks } = desk
  const inBar = new Set(desk.bar(id).flatMap((it) => everything(it).map(keyOf)))
  const row = kit.find((a) => a.key === desk.chosen)
  const about = carried ? kit.find((a) => a.key === keyOf(everything(carried.what)[0]!)) : light ? desk.abilityAt(light) : row
  const first = row && (!sort || kindOf(row) === sort) ? row : chapters[0]?.abilities[0]
  const marked = marks.flatMap((key) => kit.find((a) => a.key === key) ?? [])
  const turn = (way: 1 | -1) => { const all = [null, ...there.map((k) => k.id)]; desk.setSort(all[(all.indexOf(sort as Group | null) + way + all.length) % all.length] ?? null) }
  // Coming back from the bar one is where one was.
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { list.current?.querySelector('[data-ui-start]')?.scrollIntoView({ block: 'nearest' }) }, [id, sort])
  return (
    <div className="g-page" data-page="skills" data-asleep={(light !== null && studio.pad.active) || undefined}>
      <header className="g-skills-head">
        <Who studio={studio} />
        <div className="g-sieve"><div className="g-kinds" role="spinbutton" aria-label={`Show: ${there.find((k) => k.id === sort)?.short ?? 'all'}`} data-ui-turn data-ui-stick data-deed="Next kind" ref={hears({ 'ui-turn': turn })} onClick={(e) => { if (e.target === e.currentTarget) turn(1) }}>
          <button type="button" tabIndex={-1} data-ui-skip data-on={sort === null || undefined} onClick={() => desk.setSort(null)}>All</button>
          {there.map((k) => <button key={k.id} type="button" tabIndex={-1} data-ui-skip data-on={sort === k.id || undefined} title={k.short} aria-label={k.short} onClick={() => desk.setSort(sort === k.id ? null : k.id)}><Glyph name={k.glyph} size={22} />{sort === k.id && <span>{k.short}</span>}</button>)}
        </div></div>
        <span className="g-skills-acts">
          {desk.isOwn(id) && <button type="button" className="btn" title="The bar as it was in the beginning" onClick={() => desk.reset()}>Usual bar</button>}
          <button type="button" className="btn" onClick={() => desk.done()}>Done</button>
        </span>
      </header>
      <section className="g-skills" ref={list} data-ui-group="skills">
        {kit.length === 0 && <p className="g-none">{personOf(state, id).dead ? 'Beyond doing anything.' : 'Nothing here.'}</p>}
        {chapters.map(({ title, abilities }) => (
          <section key={title}><h3>{title}</h3><div>{abilities.map((a) => {
            const symbol = symbolOf(a, state, content)
            const on = marks.includes(a.key)
            return (
              <Row key={a.key} className="g-skill" data-ability={a.key} data-deed={marks.length > 1 ? `Take the ${marks.length} marked` : 'Take it'} data-ui-mark={on} data-ui-mark-words={on ? 'Unmark' : 'Mark for a group'} data-ui-start={a.key === first?.key ? '' : undefined} data-marked={on || undefined} on={a.key === desk.chosen && light === null}
                ref={hears({ 'ui-mark': (to?: boolean) => desk.markSkill(a.key, to) })} {...picking}
                onPointerDown={(e: React.PointerEvent<HTMLButtonElement>) => { picking.onPointerDown(e); if (!carried) carrierOf(desk).press(e, dragged(marked, a), null, landOn(desk)) }} onPointerEnter={(e: React.PointerEvent) => { if (e.pointerType !== 'touch' && !desk.carried && !studio.pad.active) desk.choose(a.key) }}
                onClick={(e: React.MouseEvent<HTMLButtonElement>) => { if (picks(e)) return; if (desk.carried) desk.drop(); else desk.take(desk.bundleOf(a.shortcut)) }}>
                <Glyph name={symbol.glyph} color={symbol.color} size={30} /><span className="words"><b>{a.name}</b></span><small>{a.left === null ? COST[a.cost].replace(' action', '') : `${a.left} left`}</small>
                {on ? <i className="g-tick"><Glyph name="done" /></i> : <i className="g-in-bar" data-in={inBar.has(a.key) || undefined} title={inBar.has(a.key) ? 'In the bar' : undefined} />}
              </Row>
            )
          })}</div></section>
        ))}
        {kit.some((a) => a.spell !== null) && <Row aria-pressed={commander.defensive} title="No attacks of opportunity, but a concentration check" onClick={() => commander.setDefensive(!commander.defensive)}><Glyph name={commander.defensive ? 'done' : 'shield'} size={24} /><span className="words"><b>Cast defensively</b><small>{commander.defensive ? 'Yes' : 'No'}</small></span></Row>}
      </section>
      <aside className="g-about" data-ui-scroll>{about ? <AbilityFacts ability={about} state={state} id={id} /> : <p className="g-soft">Take a skill, then choose its place in the bar. Mark several to make a group of them.</p>}</aside>
    </div>
  )
}
/** Below the book: the bar itself, and what the buttons do. */
export function SkillsBar({ studio, id }: { studio: Studio; id: string }) {
  const desk = studio.desk!
  return (
    <>
      <div className="g-book-bar">{desk.complaint && <p className="g-book-said" role="status">{desk.complaint}</p>}<Belt studio={studio} id={id} mine={false} /></div>
      <Foot studio={studio} silent />
      <Hand studio={studio} />
    </>
  )
}
