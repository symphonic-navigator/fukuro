// Everything a hero can do, and the wheel the eight most wanted things lie on. A press takes something, the next one lays it down.
import { BAR_SIZE, keyOf, type Ability, type Group } from '@fukuro/crpg'
import { Cap, Glyph, Plank, Row, SpokeWheel } from '@fukuro/ui'
import { carrierOf, landOn } from '../game/carry.ts'
import { WHEEL_SIZE } from '../game/desk.ts'
import { spokeOf } from '../game/menu.ts'
import { symbolOf } from '../game/symbols.ts'
import { content } from '../studio.ts'
import { AbilityFacts, COST } from '../ui/ability.tsx'
import { personOf } from '../ui/people.tsx'
import type { PageProps } from './Book.tsx'
import { Foot } from './parts.tsx'
import { BarSlot, Carried } from './Slots.tsx'
import { Who } from './Who.tsx'

const GROUPS: [Group, string][] = [['attack', 'Attacks'], ['ability', 'Abilities'], ['stance', 'Stances, on until switched off'], ['maneuver', 'Maneuvers'], ['tactic', 'Tactics'], ['potion', 'Potions'], ['device', 'Scrolls and wands']]
/** The list in chapters: what belongs together, then the spells by their level. */
export function chaptersOfKit(kit: readonly Ability[]): { title: string; abilities: Ability[] }[] {
  const spells = kit.filter((a) => a.spell !== null)
  const levels = [...new Set(spells.map((a) => a.spell!.level))].sort((a, b) => a - b)
  return [
    ...GROUPS.map(([group, title]) => ({ title, abilities: kit.filter((a) => a.group === group && a.spell === null) })),
    ...levels.map((level) => ({ title: level === 0 ? 'Cantrips, as often as you like' : `Spells of level ${level}`, abilities: spells.filter((a) => a.spell!.level === level) })),
  ].filter((c) => c.abilities.length > 0)
}
export function SkillsPage({ studio, id }: PageProps) {
  const desk = studio.desk!
  const commander = studio.commander!
  const { state } = commander.session.snapshot
  const kit = commander.kitOf(id)
  const chapters = chaptersOfKit(kit)
  const slots = desk.slots(id)
  const { carried, chosen } = desk
  const at = slots.findIndex((a) => a?.key === chosen)
  const about = kit.find((a) => a.key === (carried ? keyOf(carried.shortcut) : chosen)) ?? slots.find((a) => a?.key === chosen) ?? chapters[0]?.abilities[0]
  const mine = desk.onTheRoad || commander.actor === id
  const lay = (slot: number) => {
    if (carried) return desk.lay(slot)
    const there = slots[slot]
    if (!there) return
    if (studio.pad.active) desk.take(there.shortcut, slot)
    else desk.choose(there.key)
  }
  if (!about) return <div className="g-page" data-page="skills"><section className="g-skills"><Who studio={studio} /><p className="g-none">{personOf(state, id).dead ? 'Beyond doing anything.' : 'Nothing here.'}</p></section><Foot studio={studio} plain /></div>
  return (
    <div className="g-page" data-page="skills">
      <section className="g-skills">
        <Who studio={studio} />
        <div className="g-scroll">
          {chapters.map(({ title, abilities }) => (
            <section key={title}><h3>{title}</h3>{abilities.map((a) => {
              const symbol = symbolOf(a, state, content)
              const slot = slots.findIndex((s) => s?.key === a.key)
              return (
                <Row key={a.key} className="g-skill" data-ability={a.key} data-deed="Put on the wheel" data-off={a.problem ? '' : undefined} data-ui-start={a.key === about.key ? '' : undefined} data-ui-skip={carried && studio.pad.active ? '' : undefined} on={a.key === about.key}
                  onPointerDown={(e) => carrierOf(desk).press(e, a.shortcut, null, landOn(desk))} onPointerEnter={(e) => { if (e.pointerType !== 'touch' && !desk.carried && !studio.pad.active) desk.choose(a.key) }}
                  onClick={() => { if (studio.pad.active) desk.take(a.shortcut); else desk.choose(a.key) }} onDoubleClick={() => desk.add(a.shortcut)}>
                  <Glyph name={symbol.glyph} color={symbol.color} size={30} /><span className="words"><b>{a.name}</b></span><small>{a.left === null ? COST[a.cost].replace(' action', '') : `${a.left} left`}</small>
                  {slot >= 0 && (slot < WHEEL_SIZE ? <i className="g-on-wheel" title="On the wheel" style={{ '--a': `${slot * 45}deg` } as React.CSSProperties} /> : <i className="g-on-wheel" data-bar title="In the second row" />)}
                </Row>
              )
            })}</section>
          ))}
          {kit.some((a) => a.spell !== null) && <Row aria-pressed={commander.defensive} title="No attacks of opportunity, but a concentration check" onClick={() => commander.setDefensive(!commander.defensive)}><Glyph name={commander.defensive ? 'done' : 'shield'} size={24} /><span className="words"><b>Cast defensively</b><small>{commander.defensive ? 'Yes' : 'No'}</small></span></Row>}
          {desk.isOwn(id) && <Row onClick={() => desk.reset()}><Glyph name="hourglass" size={24} /><span>Everything back to its usual place</span></Row>}
        </div>
      </section>
      <section className="g-wheel-side" data-put={carried ? '' : undefined}>
        <SpokeWheel title="The wheel of skills" spokes={slots.slice(0, WHEEL_SIZE).map((a) => spokeOf(a, state))} picked={!carried && at >= 0 && at < WHEEL_SIZE ? at : null} start={carried ? carried.from !== null && carried.from < WHEEL_SIZE ? carried.from : 0 : undefined} onPick={lay} deed={carried ? 'Put here' : 'Take'} onTake={(e, i) => { const a = slots[i]; if (a && !desk.carried) carrierOf(desk).press(e, a.shortcut, i, landOn(desk)) }}>
          {carried ? <span>Where should <b>{about.name}</b> go?</span> : studio.pad.active && !studio.pad.keys ? <span>Hold <Cap name="x" type={studio.pad.type} /> to use it</span> : <span>Hold C to use it</span>}
        </SpokeWheel>
        <div className="g-belt" data-small role="group" aria-label="Second row">{Array.from({ length: BAR_SIZE - WHEEL_SIZE }, (_, i) => <BarSlot key={i} studio={studio} index={WHEEL_SIZE + i} ability={slots[WHEEL_SIZE + i] ?? null} mine={false} onPress={() => lay(WHEEL_SIZE + i)} />)}</div>
      </section>
      <aside className="g-about">
        <AbilityFacts ability={about} state={state} id={id}>
          <div className="g-acts" data-ui-skip={studio.pad.active || undefined}>
            {carried ? <Plank onClick={() => desk.lay(null)}>Never mind</Plank> : <Plank onClick={() => desk.take(about.shortcut)}>Put on the wheel</Plank>}
            {mine && !carried && <button type="button" className="btn" data-ui-key="y" disabled={about.problem !== null} onClick={() => desk.useAbility(about)}>Use now</button>}
            {at >= 0 && !carried && <button type="button" className="btn" data-ui-key="x" onClick={() => desk.clear(at)}>{at < WHEEL_SIZE ? 'Off the wheel' : 'Out of the row'}</button>}
          </div>
          {!carried && !studio.pad.active && <p className="g-soft">Or drag it there.</p>}
        </AbilityFacts>
      </aside>
      <Foot studio={studio} plain />
      <Carried studio={studio} />
    </div>
  )
}
