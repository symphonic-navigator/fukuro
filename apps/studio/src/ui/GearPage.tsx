// What a hero wears and carries. Pointing at a thing in the bag tries it on: the figure wears it and the numbers move, before anything is done.
// What is worn already stays on the figure. A click keeps a thing in view, a double click or the button on the card does something with it.
import { measures, placeFor, sortStacks, stacksOf, type Measure } from '@fukuro/crpg'
import { BAG, look, slotsFor, whyNot, type AnyCommand, type GameState, type ItemState, type Slot } from '@fukuro/rules'
import { Booth } from '@fukuro/render'
import { ItemSlot, Portrait, type Press } from '@fukuro/ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Held } from '../game/desk.ts'
import { PLACE_GLYPHS } from '../game/item-looks.ts'
import { lookOf } from '../game/looks.ts'
import { catalog, content, drawing, type Studio } from '../studio.ts'
import { changesFor, ItemCard, ItemTile, likeOf, nameOfItem, takeItem } from './item.tsx'
import { SLOT_NAMES } from './items.ts'
import { personOf, pictureOf } from './people.tsx'

const LEFT: Slot[] = ['head', 'neck', 'cloak', 'armor']
const RIGHT: Slot[] = ['hands', 'belt', 'ring-1', 'ring-2']
const BELOW: Slot[] = ['main-hand', 'feet', 'off-hand']
const SHOWN = ['ac', 'attack', 'damage', 'speed', 'hp', 'save.fort', 'save.ref', 'save.will']
/** The backpack always shows some room. */
const ROOM = 15

export function GearPage({ studio, id }: { studio: Studio; id: string }) {
  const desk = studio.desk!
  const { state } = studio.commander!.session.snapshot
  const items = Object.values(state.items)
  const worn = new Map(items.flatMap((i) => (i.where.at === 'worn' && i.where.creature === id ? [[i.where.slot, i] as const] : [])))
  const ours = state.party.some((m) => m.creature === id)
  // What the party carries lies in one bag. The same things lie on top of each other.
  const inBag = (i: ItemState) => (i.where.at === 'in' ? i.where.container === BAG && ours : i.where.at === 'carried' && i.where.creature === id)
  const stacks = sortStacks(stacksOf({ content }, items.filter(inBag)), 'category')
  const carried = stacks.map((s) => state.items[s.items.find((it) => it === desk.chosen) ?? s.items[0]!]!)
  const countOf = (i: ItemState) => stacks.find((s) => s.items.includes(i.id))!.count
  const here = state.encounter?.positions[id]
  const lying = items.filter((i) => here && i.where.at === 'ground' && i.where.point && Math.max(Math.abs(i.where.point.x - here.x), Math.abs(i.where.point.y - here.y)) <= 2)

  // What is pointed at: an item by its id, or an empty place.
  const { chosen } = desk
  const item = [...worn.values(), ...carried, ...lying].find((i) => i.id === chosen) ?? null
  const emptySlot = !item && chosen?.startsWith('slot:') ? (chosen.slice(5) as Slot) : null
  const slotsOf = (i: ItemState): Slot[] => look(state, content, (w) => slotsFor(w, i.id))
  const best = (i: ItemState): Slot | null => look(state, content, (w) => placeFor(w, id, i.id))
  const now = useMemo(() => measures(state, content, id), [state, id])
  const trial = useMemo(() => {
    const it = item && changesFor(state, id, likeOf(item), item.id)
    return it && !it.worn ? it.state : null
  }, [state, id, item])

  // ---- what can be done ----

  const commandFor = (i: ItemState, slot?: Slot): AnyCommand | null => {
    if (i.where.at === 'ground') return { type: 'pick-up', actor: id, item: i.id }
    if (i.where.at === 'worn' && !slot) return { type: 'stow', actor: id, item: i.id }
    const place = slot ?? best(i)
    return place && { type: 'equip', actor: id, item: i.id, slot: place }
  }
  const wordsFor = (i: ItemState) => (i.where.at === 'ground' ? 'Pick up' : i.where.at === 'worn' ? (i.where.slot.endsWith('hand') ? 'Put away' : 'Take off') : content.item(i.base).weapon || content.item(i.base).armor?.kind === 'shield' ? 'Take in hand' : 'Put on')
  const problemOf = (command: AnyCommand | null) => (command ? whyNot(state, command, content) : 'nothing to wear')
  const run = (command: AnyCommand | null) => {
    const problem = problemOf(command) ?? studio.dress(command!)
    if (problem) desk.complain(`Not possible: ${problem}.`)
  }
  const press = (i: ItemState) => (how: Press) => { if (desk.does(how, i.id)) run(commandFor(i)); else desk.mark(i.id) }
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(leaving.current), [])
  /** Tiles may also move under a mouse that lies still while somebody plays with a controller. */
  const point = (key: string) => (on: boolean) => {
    clearTimeout(leaving.current)
    if (desk.held || studio.pad.active) return
    if (on) desk.glance(key)
    // On the way from one tile to the next the figure does not change its clothes twice.
    else leaving.current = setTimeout(() => { if (!desk.held && !studio.pad.active) desk.glance(null) }, 150)
  }

  // ---- dragging ----

  const heldOf = (i: ItemState, from: string): Held => ({ item: likeOf(i), id: i.id, count: 1, from })
  useEffect(() => {
    const commandTo = (held: Held, to: string) => {
      const i = held.id ? state.items[held.id] : undefined
      if (!i || (to.startsWith('bag') && inBag(i))) return null
      return commandFor(i, to.startsWith('worn:') ? (to.slice(5) as Slot) : undefined)
    }
    const place = { problem: (held: Held, to: string) => problemOf(commandTo(held, to)), put: (held: Held, to: string) => { desk.mark(held.id); run(commandTo(held, to)) } }
    desk.itemPlaces.set('worn', place).set('bag', { ...place, put: (held, to) => { const command = commandTo(held, to); if (command) { desk.mark(held.id); run(command) } }, problem: (held, to) => { const command = commandTo(held, to); return command && problemOf(command) } })
    return () => { desk.itemPlaces.delete('worn'); desk.itemPlaces.delete('bag') }
  })

  const tile = (i: ItemState, place: string, extra: { label?: string; start?: boolean; count?: number } = {}) => (
    <ItemTile
      key={i.id} item={likeOf(i)} place={place} about={i.id} deed={wordsFor(i)} chosen={i.id === chosen} wanting={desk.welcomes(place)} problem={problemOf(commandFor(i))} {...extra}
      shade={desk.held?.id === i.id || (emptySlot !== null && place === 'bag' && !slotsOf(i).includes(emptySlot))} onPress={press(i)} onLook={point(i.id)} onTake={(e) => takeItem(desk, e, heldOf(i, place))}
    />
  )
  const slot = (it: Slot) => {
    const there = worn.get(it)
    if (there) return tile(there, `worn:${it}`, { label: SLOT_NAMES[it] })
    const main = worn.get('main-hand')
    const both = it === 'off-hand' && main && content.item(main.base).weapon?.hands === 'two' ? main : null
    if (both) return <ItemTile key={it} item={likeOf(both)} label="Both hands" place={`worn:${it}`} wanting={desk.welcomes(`worn:${it}`)} about={both.id} deed={wordsFor(both)} shade onPress={press(both)} onLook={point(both.id)} />
    return <ItemSlot key={it} name="empty" label={SLOT_NAMES[it]} hint={PLACE_GLYPHS[it]} place={`worn:${it}`} about={`slot:${it}`} deed="" chosen={emptySlot === it} wanting={desk.welcomes(`worn:${it}`)} onPress={() => desk.mark(`slot:${it}`)} onLook={point(`slot:${it}`)} />
  }

  const whereOf = ({ where }: ItemState) => (where.at === 'worn' ? `${state.creatures[id]!.name} ${where.slot.endsWith('hand') ? 'holds' : 'wears'} it: ${SLOT_NAMES[where.slot].toLowerCase()}.` : where.at === 'ground' ? 'On the ground, close by.' : ours ? 'In the bag of the party.' : 'In the backpack.')
  const problem = item ? problemOf(commandFor(item)) : null
  const second = item && inBag(item) && slotsOf(item).length > 1 ? slotsOf(item).find((s) => s !== best(item))! : null
  return (
    <div className="gear">
      <div className="doll">
        <div className="doll-side">{LEFT.map(slot)}</div>
        <Mirror studio={studio} id={id} state={trial ?? state} trying={trial && nameOfItem(likeOf(item!))} />
        <div className="doll-side">{RIGHT.map(slot)}</div>
        <div className="doll-below">{BELOW.map(slot)}</div>
      </div>
      <div className="grid content-start gap-3">
        <Strip now={now} then={trial ? measures(trial, content, id) : now} />
        <section data-item-place="bag" className="pack" data-wanting={desk.welcomes('bag') || undefined}>
          <h3 className="mb-1.5 text-lg font-bold">{ours ? 'The bag of the party' : 'Backpack'}</h3>
          <div className="pack-grid">
            {carried.map((i) => tile(i, 'bag', { start: i.id === chosen, ...(countOf(i) > 1 ? { count: countOf(i) } : {}) }))}
            {Array.from({ length: Math.max(0, ROOM - carried.length) }, (_, i) => <ItemSlot key={i} name="empty" />)}
          </div>
        </section>
        {lying.length > 0 && <section><h3 className="mb-1.5 text-lg font-bold">On the ground, close by</h3><div className="pack-grid">{lying.map((i) => tile(i, 'ground'))}</div></section>}
      </div>
      {item ? (
        <ItemCard item={likeOf(item)} id={item.id} compare={{ state, who: id }}>
          <p className="text-dim">{whereOf(item)}</p>
          <div className="flex flex-wrap gap-2 pt-1" data-ui-skip={studio.pad.active || undefined}>
            {commandFor(item) && <button className="btn btn-main" disabled={problem !== null} onClick={() => run(commandFor(item))}>{wordsFor(item)}</button>}
            {second && <button className="btn" data-ui-second disabled={problemOf(commandFor(item, second)) !== null} onClick={() => run(commandFor(item, second))}>{second === 'off-hand' ? 'Into the off hand' : 'On the other hand'}</button>}
          </div>
          {commandFor(item) && (problem ? <p className="ui-problem">Not possible: {problem}.</p> : state.encounter && <p className="text-dim">Takes a move action.</p>)}
        </ItemCard>
      ) : (
        <div className="ui-facts"><h3>{emptySlot ? SLOT_NAMES[emptySlot] : 'Gear'}</h3><p>{emptySlot ? (() => {
          const fitting = carried.filter((i) => slotsOf(i).includes(emptySlot))
          return fitting.length > 0 ? `Nothing there. In the bag: ${fitting.map((i) => nameOfItem(likeOf(i))).join(', ')}.` : 'Nothing there, and nothing in the bag that fits.'
        })() : studio.pad.active ? 'Choose something from the bag to try it on.' : 'Point at something from the bag to try it on. A click keeps it in view. A double click puts it on, or drag it to its place.'}</p></div>
      )}
    </div>
  )
}

/** The most important numbers, and what they would become. */
function Strip({ now, then }: { now: Measure[]; then: Measure[] }) {
  return (
    <dl className="strip-numbers">{SHOWN.flatMap((key) => {
      const [a, b] = [now, then].map((list) => list.find((m) => m.key === key))
      if (!a || !b) return []
      return [<div key={key} data-change={a.text === b.text ? undefined : b.value > a.value ? 'up' : 'down'}><dt>{key === 'ac' ? 'Armor' : a.name}</dt><dd>{b.text}</dd></div>]
    })}</dl>
  )
}

/** One booth for all heroes: a second picture on the graphics chip is not for free. */
let booth: Promise<Booth> | null = null
/** Which picture the booth belongs to. After a loss there is a new one of both. */
let built = 0
function boothOf(studio: Studio): Promise<Booth> {
  if (built !== studio.picture) {
    void booth?.then((old) => old.dispose(), () => {})
    booth = null
    built = studio.picture
  }
  return (booth ??= Booth.create(catalog, { forceWebGL: drawing.webgl, onLost: (why) => studio.lost(why) }))
}
function Mirror({ studio, id, state, trying }: { studio: Studio; id: string; state: GameState; trying: string | null }) {
  const ref = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<Booth | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const element = ref.current!
    let here = true
    boothOf(studio).then((made) => { if (here) { made.enter(element); setStage(made) } }, () => { if (here) setFailed(true) })
    return () => { here = false; void booth?.then((made) => made.leave(element), () => {}) }
  }, [studio, studio.picture])
  const shown = useMemo(() => look(state, content, (w) => lookOf(w, id)), [state, id])
  useEffect(() => stage?.show(shown), [stage, shown])
  const person = personOf(state, id)
  return <div ref={ref} className="mirror" role="img" aria-label={`${person.name}, as they look now`}>{failed && <Portrait face={person.face} picture={pictureOf(studio, person)} name={person.name} back={person.back} />}{trying && <p className="mirror-trying">Trying on: {trying}</p>}</div>
}
