// What a hero wears, and what the bag of the party holds. Pointing at a thing in the bag tries it on: the figure wears it and the numbers move, before anything is done.
// What is worn already stays on the figure. A click keeps a thing in view, a double click or the button on the card does something with it.
import { CATEGORIES, filled, measures, placeFor, sortStacks, stacksOf, type Category, type Measure } from '@fukuro/crpg'
import { BAG, look, slotsFor, whyNot, type AnyCommand, type GameState, type ItemState, type Slot } from '@fukuro/rules'
import { Booth } from '@fukuro/render'
import { Glyph, ItemSlot, Plank, Portrait, type GlyphName, type Press } from '@fukuro/ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Held } from '../game/desk.ts'
import { PLACE_GLYPHS } from '../game/item-looks.ts'
import { lookOf } from '../game/looks.ts'
import { catalog, content, drawing, type Studio } from '../studio.ts'
import { changesFor, ItemCard, ItemTile, likeOf, nameOfItem, takeItem } from '../ui/item.tsx'
import { SLOT_NAMES } from '../ui/items.ts'
import { personOf, pictureOf } from '../ui/people.tsx'
import type { PageProps } from './Book.tsx'
import { Foot } from './parts.tsx'
import { Who } from './Who.tsx'

const LEFT: Slot[] = ['head', 'neck', 'cloak', 'armor', 'main-hand']
const RIGHT: Slot[] = ['hands', 'belt', 'ring-1', 'ring-2', 'off-hand']
const BELOW: Slot[] = ['feet']
export const KIND_GLYPHS: Record<Category, GlyphName> = { weapons: 'sword', armor: 'shield', worn: 'star', usable: 'potion', quest: 'scroll', other: 'bag' }
const SHOWN = ['ac', 'attack', 'damage', 'speed', 'hp', 'save.fort', 'save.ref', 'save.will']
/** The backpack always shows some room. */
const ROOM = 20

export function GearPage({ studio, id }: PageProps) {
  const desk = studio.desk!
  const { state } = studio.commander!.session.snapshot
  const items = Object.values(state.items)
  const worn = new Map(items.flatMap((i) => (i.where.at === 'worn' && i.where.creature === id ? [[i.where.slot, i] as const] : [])))
  const ours = state.party.some((m) => m.creature === id)
  // What the party carries lies in one bag. The same things lie on top of each other.
  const inBag = (i: ItemState) => (i.where.at === 'in' ? i.where.container === BAG && ours : i.where.at === 'carried' && i.where.creature === id)
  const all = stacksOf({ content }, items.filter(inBag))
  const kinds = filled(all)
  const kind = desk.kind !== null && kinds.has(desk.kind) ? desk.kind : null
  const stacks = sortStacks(all, 'category').filter((s) => kind === null || s.category === kind)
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
  // In the story things can be left behind. In a fight nobody has time for that.
  const { tale } = studio
  const purse = tale?.purse
  const leave = item && ours && inBag(item) && tale && !tale.fighting ? () => { const no = tale.putDown(stacks.find((s) => s.items.includes(item.id))?.items ?? [item.id]); if (no) desk.complain(`Not possible: ${no}.`) } : null
  const pounds = (n: number) => `${Math.round(n * 10) / 10}`
  return (
    <div className="g-page" data-page="gear">
      <section className="g-doll">
        <Who studio={studio} />
        <div className="g-body">
          <Mirror studio={studio} id={id} state={trial ?? state} trying={trial && nameOfItem(likeOf(item!))} />
          {LEFT.map((it, i) => <div key={it} data-col="1" style={{ gridRow: i + 1 }}>{slot(it)}</div>)}
          {RIGHT.map((it, i) => <div key={it} data-col="3" style={{ gridRow: i + 1 }}>{slot(it)}</div>)}
          {BELOW.map((it) => <div key={it} className="below">{slot(it)}</div>)}
        </div>
        <Strip now={now} then={trial ? measures(trial, content, id) : now} />
      </section>
      <section className="g-bag" data-item-place="bag" data-wanting={desk.welcomes('bag') || undefined}>
        <div className="g-kinds" role="group" aria-label="Show" data-ui-skip>
          <button type="button" tabIndex={-1} data-on={kind === null || undefined} onClick={() => desk.sift(null)}>All</button>
          {CATEGORIES.map((c) => <button key={c.id} type="button" tabIndex={-1} data-on={kind === c.id || undefined} disabled={!kinds.has(c.id)} title={c.name} aria-label={c.name} onClick={() => desk.sift(kind === c.id ? null : c.id)}><Glyph name={KIND_GLYPHS[c.id]} size={22} />{kind === c.id && c.name}</button>)}
          <button type="button" hidden data-ui-key="x" data-ui-words="Kind" onClick={() => { const list = [null, ...CATEGORIES.map((c) => c.id).filter((c) => kinds.has(c))]; desk.sift(list[(list.indexOf(kind) + 1) % list.length]!) }} />
        </div>
        <div className="g-tiles">
          {carried.map((i, n) => tile(i, 'bag', { start: item ? i.id === chosen : n === 0, ...(countOf(i) > 1 ? { count: countOf(i) } : {}) }))}
          {Array.from({ length: Math.max(0, ROOM - carried.length) }, (_, i) => <ItemSlot key={i} name="empty" />)}
        </div>
        {lying.length > 0 && <><h3>On the ground, close by</h3><div className="g-tiles">{lying.map((i) => tile(i, 'ground'))}</div></>}
        {purse && ours && <p className="g-sums"><span>In the purse <b>{purse.money}</b></span><span>The bag <b>{pounds(purse.now)}</b>{purse.most !== null && ` of ${pounds(purse.most)}`} lb</span></p>}
      </section>
      <aside className="g-about">
        {item ? (
          <ItemCard item={likeOf(item)} id={item.id} compare={{ state, who: id }}>
            <p className="g-soft">{whereOf(item)}</p>
            <div className="g-acts" data-ui-skip={studio.pad.active || undefined}>
              {commandFor(item) && <Plank disabled={problem !== null} onClick={() => run(commandFor(item))}>{wordsFor(item)}</Plank>}
              {second && <button type="button" className="btn" data-ui-key="y" disabled={problemOf(commandFor(item, second)) !== null} onClick={() => run(commandFor(item, second))}>{second === 'off-hand' ? 'Into the off hand' : 'On the other hand'}</button>}
              {leave && <button type="button" className="btn" data-ui-key="rs" disabled={tale!.keeps(item.base) !== null} title={tale!.keeps(item.base) ?? 'It stays here on the ground'} onClick={leave}>Put down</button>}
            </div>
            {commandFor(item) && (problem ? <p className="g-bad">Not possible: {problem}.</p> : state.encounter && <p className="g-soft">Takes a move action.</p>)}
          </ItemCard>
        ) : <><h3>{emptySlot ? SLOT_NAMES[emptySlot] : 'Gear'}</h3><p>{emptySlot ? (() => {
          const fitting = all.map((s) => state.items[s.items[0]!]!).filter((i) => slotsOf(i).includes(emptySlot))
          return fitting.length > 0 ? `Nothing there. In the bag: ${fitting.map((i) => nameOfItem(likeOf(i))).join(', ')}.` : 'Nothing there, and nothing in the bag that fits.'
        })() : studio.pad.active ? 'Choose something from the bag to try it on.' : 'Point at something from the bag to try it on. A click keeps it in view. A double click puts it on, or drag it to its place.'}</p></>}
      </aside>
      <Foot studio={studio} plain />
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
