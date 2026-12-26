// The pages of a hero: numbers, skills, spells, gear. To add a page: its id in game/desk.ts, a line in PAGES_SHOWN, and a component.
import type { Ability, Group } from '@fukuro/crpg'
import { BAG, SLOTS } from '@fukuro/rules'
import { Glyph, Keycap, Pages, Portrait, Slot, type Page } from '@fukuro/ui'
import { useState, type ComponentType } from 'react'
import type { PageId } from '../game/desk.ts'
import { markOf, symbolOf } from '../game/symbols.ts'
import { content, type Studio } from '../studio.ts'
import { AbilityFacts, COST } from './ability.tsx'
import { carrierOf, landOn } from './Dock.tsx'
import { describeItem, fitsInto, SLOT_NAMES } from './items.ts'
import { Numbers } from './Numbers.tsx'
import { Pick } from './parts.tsx'
import { kinOf } from '../game/kin.ts'
import { PortraitWindow } from './PortraitWindow.tsx'
import { personOf, pictureOf } from './people.tsx'

interface PageProps { studio: Studio; id: string }
const PAGES_SHOWN: (Page & { id: PageId; view: ComponentType<PageProps> })[] = [
  { id: 'hero', name: 'Hero', glyph: 'person', view: HeroPage },
  { id: 'skills', name: 'Skills', glyph: 'fist', view: (props) => <Book {...props} chapters={skillChapters} /> },
  { id: 'spells', name: 'Spells', glyph: 'book', view: (props) => <Book {...props} chapters={spellChapters} /> },
  { id: 'gear', name: 'Gear', glyph: 'bag', view: GearPage },
]
export function HeroWindow({ studio }: { studio: Studio }) {
  const desk = studio.desk!
  const { shown } = studio.session!.snapshot
  const { selected, page, party } = desk
  if (!selected || !page || !shown.creatures[selected]) return null
  const { view: View } = PAGES_SHOWN.find((p) => p.id === page)!
  const { active, type } = studio.pad
  const cap = (name: 'lb' | 'rb' | 'lt' | 'rt') => <Keycap key={name} name={name} type={type} />
  return (
    <div className="hero-window">
      <Pages
        title={shown.creatures[selected]!.name} pages={PAGES_SHOWN} page={page} onPage={(id) => desk.open(id as PageId)} people={party.map((id) => { const p = personOf(shown, id); return { id, name: p.name, face: p.face, picture: pictureOf(studio, p) } })} person={selected} onPerson={(id) => desk.select(id)} onClose={() => desk.close()}
        keys={active ? { pages: [cap('lb'), cap('rb')], people: [cap('lt'), cap('rt')] } : undefined}
      ><View studio={studio} id={selected} /></Pages>
    </div>
  )
}

// ---- the book ----

interface Chapter { title: string; abilities: Ability[] }
const GROUPS: [Group, string][] = [['attack', 'Attacks'], ['ability', 'Abilities'], ['stance', 'Stances, on until switched off'], ['maneuver', 'Maneuvers'], ['tactic', 'Tactics'], ['potion', 'Potions']]
const skillChapters = (kit: Ability[]): Chapter[] => GROUPS.map(([group, title]) => ({ title, abilities: kit.filter((a) => a.group === group) }))
const spellChapters = (kit: Ability[]): Chapter[] => {
  const spells = kit.filter((a) => a.spell !== null)
  const levels = [...new Set(spells.map((a) => a.spell!.level))].sort((a, b) => a - b)
  return levels.map((level) => ({ title: level === 0 ? 'Cantrips, as often as you like' : `Level ${level}`, abilities: spells.filter((a) => a.spell!.level === level) }))
}
function Book({ studio, id, chapters }: PageProps & { chapters: (kit: Ability[]) => Chapter[] }) {
  const desk = studio.desk!
  const commander = studio.commander!
  const { state } = commander.session.snapshot
  const shown = chapters(commander.kitOf(id)).filter((c) => c.abilities.length > 0)
  const all = shown.flatMap((c) => c.abilities)
  if (all.length === 0) return <p className="p-6 text-center text-lg text-dim">{personOf(state, id).dead ? 'Beyond doing anything.' : desk.page === 'spells' ? 'Casts no spells.' : 'Nothing here.'}</p>
  const chosen = all.find((a) => a.key === desk.chosen) ?? all[0]!
  const onBar = new Set(desk.slots(id).flatMap((a) => (a ? [a.key] : [])))
  const mine = commander.actor === id
  return (
    <div className="beside">
      <div className="grid gap-4">
        <div className="chapters">{shown.map((chapter) => (
          <section key={chapter.title}>
            <h3 className="mb-1.5 text-lg font-bold">{chapter.title}</h3>
            <div className="tiles">
              {chapter.abilities.map((a) => {
                const symbol = symbolOf(a, state, content)
                return (
                  <button
                    key={a.key} type="button" className="tile" data-ability={a.key} data-ui-start={a.key === chosen.key ? '' : undefined} aria-pressed={a.key === chosen.key} onClick={() => desk.choose(a.key)} onDoubleClick={() => desk.add(a.shortcut)}
                    onPointerDown={(e) => carrierOf(desk).press(e, a.shortcut, null, landOn(desk))} onPointerEnter={(e) => { if (e.pointerType !== 'touch' && !desk.carried) desk.choose(a.key) }}
                  >
                    <Slot glyph={symbol.glyph} color={symbol.color} problem={a.problem} on={a.on === true} count={a.left} />
                    <span className="min-w-0"><b>{a.name}</b><small>{COST[a.cost]}{onBar.has(a.key) ? ', on bar' : ''}</small></span>
                  </button>
                )
              })}
            </div>
          </section>
        ))}</div>
        {desk.page === 'spells' && <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={commander.defensive} onChange={(e) => commander.setDefensive(e.target.checked)} />Cast defensively: no attacks of opportunity, but a concentration check</label>}
        <div className="flex flex-wrap items-center gap-3 text-dim"><p className="min-w-0 flex-1">Drag something onto the bar, or point at it and press a number.</p>{desk.isOwn(id) && <button className="btn" onClick={() => desk.reset()}>Reset the bar</button>}</div>
      </div>
      <AbilityFacts ability={chosen} state={state} id={id}>
        <div className="flex flex-wrap gap-2 pt-1" data-ui-skip={studio.pad.active || undefined}>
          {mine && <button className="btn btn-main" disabled={chosen.problem !== null} onClick={() => desk.useAbility(chosen)}>Use now</button>}
          {desk.carried ? <button className="btn" onClick={() => desk.lay(null)}>Never mind</button> : <button className="btn" onClick={() => desk.take(chosen.shortcut)}>Put on the bar</button>}
        </div>
        {desk.carried && <p className="font-bold text-jade">Now choose a slot below.</p>}
      </AbilityFacts>
    </div>
  )
}

// ---- hero and gear ----

function HeroPage({ studio, id }: PageProps) {
  const session = studio.session!
  const { shown } = session.snapshot
  const [painting, setPainting] = useState(false)
  const creature = shown.creatures[id]!
  const person = personOf(shown, id)
  const classes = creature.progressions.filter((p) => p.id.startsWith('class.')).map((p) => `${content.progression(p.id).name} ${p.level}`).join(', ')
  const picture = studio.pictureOf(id, person.hp / Math.max(1, person.max), true)
  const entry = session.scene.creatures.find((c) => session.ids[c.key] === id)
  const kin = creature.ancestry ? content.ancestry(creature.ancestry).name : creature.definition ? content.creature(creature.definition).type : ''
  return (
    <div className="grid items-start gap-5 sm:grid-cols-[220px_minmax(0,1fr)]">
      <div className="grid gap-3">
        <div className={`overflow-hidden rounded ${picture ? 'aspect-[5/7]' : 'aspect-[5/6]'}`}><Portrait face={person.face} picture={picture} name={person.name} back={person.back} /></div>
        <button className="btn" onClick={() => setPainting(true)}>{picture ? 'Change the portrait' : 'Give a portrait'}</button>
        {painting && (
          <PortraitWindow
            studio={studio} name={person.name} kin={kinOf(shown, id, content)} face={person.face} back={person.back} portrait={session.portraits[id] ?? null} character={entry}
            onDone={(portrait) => { studio.setPortrait(id, portrait); setPainting(false) }} onClose={() => setPainting(false)}
          />
        )}
        <p className="text-lg"><b>{kin}</b>{classes && <span className="block">{classes}</span>}</p>
        {person.effects.length > 0 && <ul className="grid gap-1">{person.effects.map((e, i) => <li key={i} className="flex items-center gap-2"><Glyph name={e.glyph} color={e.color} size={20} />{e.name}</li>)}</ul>}
        <div className="flex gap-1" role="group" aria-label="Played by">{(['player', 'ai'] as const).map((c) => <button key={c} className="btn flex-1 px-1" aria-pressed={creature.controller === c} onClick={() => session.setController(id, c)}>{c === 'ai' ? 'Computer' : 'I play'}</button>)}</div>
        <label className="grid gap-1"><span className="text-dim">Attacks of opportunity</span><Pick label="Attacks of opportunity" value={creature.policies['opportunity'] ?? ''} empty="Ask me" onPick={(v) => session.setPolicy(id, 'opportunity', v || null)} options={[{ value: 'yes', label: 'Always' }, { value: 'no', label: 'Never' }]} /></label>
      </div>
      <Numbers state={shown} id={id} />
    </div>
  )
}
function GearPage({ studio, id }: PageProps) {
  const commander = studio.commander!
  const { state } = commander.session.snapshot
  const items = Object.values(state.items)
  const nameOf = (i: (typeof items)[number]) => describeItem({ item: i.base, ...(i.name ? { name: i.name } : {}), enhancement: i.enhancement, masterwork: i.masterwork, properties: i.properties })
  const worn = items.filter((i) => i.where.at === 'worn' && i.where.creature === id)
  const carried = items.filter((i) => (i.where.at === 'carried' && i.where.creature === id) || (i.where.at === 'in' && i.where.container === BAG && state.party.some((m) => m.creature === id)))
  const here = state.encounter?.positions[id]
  const lying = items.filter((i) => here && i.where.at === 'ground' && i.where.point && Math.max(Math.abs(i.where.point.x - here.x), Math.abs(i.where.point.y - here.y)) <= 2)
  const mine = commander.actor === id
  const turn = commander.options?.turn
  const problem = !mine ? 'Not their turn' : turn!.move >= 1 || turn!.standard >= 1 ? null : 'No move action left'
  const act = (key: string, words: string, run: () => void) => <button key={key} className="btn" disabled={problem !== null} title={problem ?? 'Move action'} onClick={run}>{words}</button>
  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <section><h3 className="mb-1.5 text-lg font-bold">Worn</h3>
        <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1">{SLOTS.map((slot) => { const item = worn.find((i) => i.where.at === 'worn' && i.where.slot === slot); return <div key={slot} className="contents"><dt className="text-dim">{SLOT_NAMES[slot]}</dt><dd className={item ? 'font-bold' : 'text-dim'}>{item ? nameOf(item) : 'empty'}</dd></div> })}</dl>
      </section>
      <section className="grid gap-2"><h3 className="text-lg font-bold">In the bag</h3>
        {carried.length === 0 && <p className="text-dim">Nothing.</p>}
        {carried.map((i) => (
          <div key={i.id} className="flex flex-wrap items-center gap-2"><span className="mr-auto">{nameOf(i)}</span>
            {(['main-hand', 'off-hand'] as const).filter((slot) => fitsInto(i.base, slot) && !(slot === 'off-hand' && content.item(i.base).weapon)).map((slot) => act(slot, `Take in the ${SLOT_NAMES[slot].toLowerCase()}`, () => commander.order({ type: 'equip', actor: id, item: i.id, slot })))}
          </div>
        ))}
        {lying.length > 0 && <h3 className="pt-2 text-lg font-bold">On the ground, close by</h3>}
        {lying.map((i) => <div key={i.id} className="flex items-center gap-2"><span className="mr-auto">{nameOf(i)}</span>{act('up', 'Pick up', () => commander.order({ type: 'pick-up', actor: id, item: i.id }))}</div>)}
      </section>
    </div>
  )
}
