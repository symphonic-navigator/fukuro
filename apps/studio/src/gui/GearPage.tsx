// What a hero wears, and what the bag of the party holds. Pointing at a thing in the bag tries it on: the figure wears it and the numbers move, before anything is done.
// What is worn already stays on the figure. A click keeps a thing in view, a double click or the button on the card does something with it.
// Several things of the bag can go together, as in a chest: X or the right mouse button marks them, Y says what else can be done.
import { LineList } from '@fukuro/game/ui'
import { filled, measures, placeFor, sortStacks, stacksOf, type Measure, type Stack } from '@fukuro/crpg'
import { BAG, bareId, look, slotsFor, whyNot, type AnyCommand, type GameState, type ItemState, type Slot, type SlotDef } from '@fukuro/rules'
import { Booth } from '@fukuro/render'
import { ItemSigns, ItemSlot, Plank, Portrait, type ItemSlotProps, type Press } from '@fukuro/ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Held } from '../game/desk.ts'
import { glyphOfSlot } from '../game/item-looks.ts'
import { lookOf } from '../game/looks.ts'
import { catalog, content, drawing, type Studio } from '../studio.ts'
import { changesFor, ItemCard, ItemTile, likeOf, nameOfItem, takeItem } from '../ui/item.tsx'
import { nameOfSlot } from '../ui/items.ts'
import { personOf, pictureOf } from '../ui/people.tsx'
import { Choose, Dial } from './Asking.tsx'
import type { PageProps } from './Book.tsx'
import { Foot } from './parts.tsx'
import { Sieve } from './Sieve.tsx'
import { Who } from './Who.tsx'

/** The places beside the figure, as the game puts them. */
const places = (side: SlotDef['side']): Slot[] => content.slots.filter((it) => it.side === side).sort((a, b) => a.order - b.order).map((it) => bareId(it.id))
const [LEFT, RIGHT, BELOW] = [places('left'), places('right'), places('below')]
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
  const { tale } = studio
  const all = stacksOf({ content, ...(tale ? { quest: (base: string) => tale.keeps(base) !== null && !tale.fighting } : {}) }, items.filter(inBag))
  const kinds = filled(all)
  const kind = desk.kind !== null && kinds.has(desk.kind) ? desk.kind : null
  const { sort, turned, asking, more } = desk.pack
  const stacks = sortStacks(all, sort, turned)
  const carried = stacks.map((s) => state.items[s.items.find((it) => it === desk.chosen) ?? s.items[0]!]!)
  const stackOf = (i: ItemState) => stacks.find((s) => s.items.includes(i.id)) ?? null
  // Things may have gone since they were marked.
  const picked = stacks.filter((s) => desk.pack.picks.includes(s.key))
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
    return place === null ? null : { type: 'equip', actor: id, item: i.id, slot: place }
  }
  const wordsFor = (i: ItemState) => (i.where.at === 'ground' ? 'Pick up' : i.where.at === 'worn' ? (i.where.slot.endsWith('hand') ? 'Put away' : 'Take off') : content.item(i.base).weapon || content.item(i.base).armor?.kind === 'shield' ? 'Take in hand' : 'Put on')
  const problemOf = (command: AnyCommand | null) => (command ? whyNot(state, command, content) : 'nothing to wear')
  const run = (command: AnyCommand | null) => {
    const problem = problemOf(command) ?? studio.dress(command!)
    if (problem) desk.complain(`Not possible: ${problem}.`)
  }
  const press = (i: ItemState) => (how: Press) => {
    if (!desk.does(how, i.id)) return desk.mark(i.id)
    if (picked.length > 1 && picked.some((s) => s.items.includes(i.id))) desk.setPack({ more: true })
    else run(commandFor(i))
  }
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

  const tile = (i: ItemState, place: string, extra: Partial<Omit<ItemSlotProps, 'name'>> & { skip?: boolean } = {}) => (
    <ItemTile
      key={i.id} item={likeOf(i)} place={place} about={i.id} deed={wordsFor(i)} chosen={i.id === chosen} wanting={desk.welcomes(place)} problem={problemOf(commandFor(i))}
      shade={desk.held?.id === i.id || (emptySlot !== null && place === 'bag' && !slotsOf(i).includes(emptySlot))} onPress={press(i)} onLook={point(i.id)} onTake={(e) => takeItem(desk, e, heldOf(i, place))} {...extra}
    />
  )
  const slot = (it: Slot) => {
    const there = worn.get(it)
    if (there) return tile(there, `worn:${it}`, { label: nameOfSlot(it) })
    const main = worn.get('main-hand')
    const both = it === 'off-hand' && main && content.item(main.base).weapon?.hands === 'two' ? main : null
    if (both) return <ItemTile key={it} item={likeOf(both)} label="Both hands" place={`worn:${it}`} wanting={desk.welcomes(`worn:${it}`)} about={both.id} deed={wordsFor(both)} shade onPress={press(both)} onLook={point(both.id)} />
    return <ItemSlot key={it} name="empty" label={nameOfSlot(it)} hint={glyphOfSlot(it, content)} place={`worn:${it}`} about={`slot:${it}`} deed="" chosen={emptySlot === it} wanting={desk.welcomes(`worn:${it}`)} onPress={() => desk.mark(`slot:${it}`)} onLook={point(`slot:${it}`)} />
  }

  const whereOf = ({ where }: ItemState) => (where.at === 'worn' ? `${state.creatures[id]!.name} ${where.slot.endsWith('hand') ? 'holds' : 'wears'} it: ${nameOfSlot(where.slot).toLowerCase()}.` : where.at === 'ground' ? 'On the ground, close by.' : ours ? 'In the bag of the party.' : 'In the backpack.')
  const problem = item ? problemOf(commandFor(item)) : null
  const second = item && inBag(item) && slotsOf(item).length > 1 ? slotsOf(item).find((s) => s !== best(item))! : null
  // In the story things can be left behind or put aside for a merchant. In a fight nobody has time for that.
  const purse = tale?.purse
  const calm = tale && !tale.fighting && ours ? tale : null
  const lies = item && inBag(item) ? stackOf(item) : null
  /** What is meant: the marked things, or else the one that is pointed at. */
  const meant: Stack[] = picked.length > 0 ? picked : lies ? [lies] : []
  const keeps = calm ? meant.map((s) => calm.keeps(s.spec.item)).find((it) => it !== null) ?? null : null
  const putDown = (things: string[]) => {
    const no = calm?.putDown(things)
    desk.setPack({ more: false, asking: null, picks: [] })
    if (no) desk.complain(`Not possible: ${no}.`)
  }
  const isForSale = meant.length > 0 && meant.every((s) => calm?.sale.includes(s.key))
  const sell = () => {
    const no = calm?.forSale(meant.map((s) => s.key))
    desk.setPack({ more: false, picks: [] })
    if (no) desk.complain(no)
  }
  const down = () => {
    const [only] = meant
    if (meant.length === 1 && only!.count > 1 && picked.length === 0) desk.setPack({ more: false, asking: { key: only!.key, n: 1, most: only!.count } })
    else putDown(meant.flatMap((s) => s.items))
  }
  const asked = asking && stacks.find((s) => s.key === asking.key)
  const these = picked.length > 1 ? `With these ${picked.length}…` : 'More…'
  const pounds = (n: number) => `${Math.round(n * 10) / 10}`
  return (
    <div className="g-page" data-page="gear">
      <section className="g-doll">
        <Who studio={studio} />
        <div className="g-body">
          <Mirror studio={studio} id={id} state={trial ?? state} trying={trial && nameOfItem(likeOf(item!))} />
          {LEFT.map((it, i) => <div key={it} data-col="1" style={{ gridRow: i + 1 }}>{slot(it)}</div>)}
          {RIGHT.map((it, i) => <div key={it} data-col="3" style={{ gridRow: i + 1 }}>{slot(it)}</div>)}
          {BELOW.length > 0 && <div className="below">{BELOW.map(slot)}</div>}
        </div>
        <LineList at="gear.facts" lines={studio.backstage.lines('gear.facts', id)} />
        <Strip now={now} then={trial ? measures(trial, content, id) : now} />
      </section>
      <section className="g-bag" data-item-place="bag" data-wanting={desk.welcomes('bag') || undefined}>
        <Sieve kinds={kinds} view={{ kind, sort, turned }} onLook={({ kind: to, ...how }) => { if (to !== undefined) desk.sift(to); if (how.sort || how.turned !== undefined) desk.setPack(how) }} />
        <div className="g-tiles" data-ui-group="bag">
          {carried.map((i, n) => {
            const stack = stacks[n]!
            const marked = picked.includes(stack)
            return tile(i, 'bag', {
              start: item ? i.id === chosen : n === 0, skip: kind !== null && stack.category !== kind, ...(stack.count > 1 ? { count: stack.count } : {}), ...(marked && picked.length > 1 ? { deed: these } : {}),
              marked, onMark: (on) => desk.pick(stack.key, on), children: <ItemSigns marked={marked} sale={tale?.sale.includes(stack.key)} />,
            })
          })}
          {Array.from({ length: Math.max(0, ROOM - carried.length) }, (_, i) => <ItemSlot key={i} name="empty" />)}
        </div>
        {lying.length > 0 && <><h3>On the ground, close by</h3><div className="g-tiles">{lying.map((i) => tile(i, 'ground'))}</div></>}
        {picked.length > 0
          ? <p className="g-picked" data-ui-skip><b>{picked.length} marked</b><button type="button" className="btn" onClick={() => desk.setPack({ more: true })}>{these}</button><button type="button" className="btn" onClick={() => desk.setPack({ picks: [] })}>Drop the marks</button></p>
          : purse && ours && <p className="g-sums"><span>In the purse <b>{purse.money}</b></span><span>The bag <b>{pounds(purse.now)}</b>{purse.most !== null && ` of ${pounds(purse.most)}`} lb</span></p>}
      </section>
      <aside className="g-about">
        {item ? (
          <ItemCard item={likeOf(item)} id={item.id} compare={{ state, who: id }}>
            <p className="g-soft">{whereOf(item)}</p>
            <div className="g-acts" data-ui-skip={studio.pad.active || undefined}>
              {commandFor(item) && <Plank disabled={problem !== null} onClick={() => run(commandFor(item))}>{wordsFor(item)}</Plank>}
              {second && <button type="button" className="btn" disabled={problemOf(commandFor(item, second)) !== null} onClick={() => run(commandFor(item, second))}>{SECOND(second)}</button>}
              {calm && lies && <button type="button" className="btn" aria-pressed={calm.sale.includes(lies.key)} title="The next merchant is shown it with one press" onClick={() => { const no = calm.forSale([lies.key]); if (no) desk.complain(no) }}>{calm.sale.includes(lies.key) ? 'Not for sale' : 'For sale'}</button>}
              {calm && lies && <button type="button" className="btn" disabled={calm.keeps(item.base) !== null} title={calm.keeps(item.base) ?? 'It stays here on the ground'} onClick={() => (lies.count > 1 ? desk.setPack({ asking: { key: lies.key, n: 1, most: lies.count } }) : putDown(lies.items))}>Put down{lies.count > 1 && '…'}</button>}
            </div>
            {commandFor(item) && (problem ? <p className="g-bad">Not possible: {problem}.</p> : state.encounter && <p className="g-soft">Takes a move action.</p>)}
          </ItemCard>
        ) : <><h3>{emptySlot ? nameOfSlot(emptySlot) : 'Gear'}</h3><p>{emptySlot ? (() => {
          const fitting = all.map((s) => state.items[s.items[0]!]!).filter((i) => slotsOf(i).includes(emptySlot))
          return fitting.length > 0 ? `Nothing there. In the bag: ${fitting.map((i) => nameOfItem(likeOf(i))).join(', ')}.` : 'Nothing there, and nothing in the bag that fits.'
        })() : studio.pad.active ? 'Choose something from the bag to try it on.' : 'Point at something from the bag to try it on. A click keeps it in view. A double click puts it on, or drag it to its place.'}</p></>}
      </aside>
      {meant.length > 0 && (calm || second) && <button type="button" hidden data-ui-key="y" data-ui-words={these} onClick={() => desk.setPack({ more: true })} />}
      {meant.length > 0 && calm && <button type="button" hidden data-ui-key="rs" data-ui-words={isForSale ? 'Not for sale' : 'For sale'} onClick={sell} />}
      <Foot studio={studio} plain />
      {more && meant.length > 0 && (
        <Choose studio={studio} title={picked.length > 1 ? `With these ${picked.length}` : meant[0]!.name} onClose={() => desk.setPack({ more: false })} rows={[
          ...(picked.length === 0 && item && commandFor(item) ? [{ words: wordsFor(item), problem, run: () => { desk.setPack({ more: false }); run(commandFor(item)) } }] : []),
          ...(picked.length === 0 && item && second ? [{ words: SECOND(second), problem: problemOf(commandFor(item, second)), run: () => { desk.setPack({ more: false }); run(commandFor(item, second)) } }] : []),
          ...(calm ? [{ words: isForSale ? 'Not for sale any more' : 'For the next merchant', run: sell }, { words: meant.length === 1 && picked.length === 0 && meant[0]!.count > 1 ? 'Put down…' : 'Put down', problem: keeps, run: down }] : []),
        ]} />
      )}
      {asked && <Dial studio={studio} name={asked.name} n={asking.n} least={1} most={asking.most} deed="Put down" onTurn={(by) => desk.setPack({ asking: { ...asking, n: Math.max(1, Math.min(asking.most, asking.n + by)) } })} onDone={(yes) => (yes ? putDown(asked.items.slice(0, asking.n)) : desk.setPack({ asking: null }))} />}
    </div>
  )
}
const SECOND = (slot: Slot) => (slot === 'off-hand' ? 'Into the off hand' : 'On the other hand')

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
