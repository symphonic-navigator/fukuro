// The page of gear, ready to be shown: what a hero wears, what lies in the bag, and what can be done with it.
// Pointing at a thing in the bag tries it on: the figure wears it and the numbers move, before anything is done.
// Several things of the bag can go together, as in a chest: X or the right mouse button marks them, Y says what else can be done.
import { categoryOf, filled, measures, placeFor, sortStacks, stacksOf, type Measure, type Stack } from '@fukuro/crpg'
import type { Pages, Thing, ThingAct } from '@fukuro/game'
import { BAG, bareId, look, slotsFor, whyNot, type AnyCommand, type GameState, type ItemState, type Slot } from '@fukuro/rules'
import type { Desk, Held } from '../game/desk.ts'
import { takeItem } from '../game/hold.ts'
import { glyphOfSlot } from '../game/item-looks.ts'
import type { Studio } from '../studio.ts'
import { changesFor, likeOf, nameOfSlot, nameOfThing, pounds, sheetOfThing, siftingOf, siftingOrders, thingOf, type Changed } from './things.ts'

const SHOWN = ['ac', 'attack', 'damage', 'speed', 'hp', 'save.fort', 'save.ref', 'save.will']
const SLOT = 'slot:'
const second = (slot: Slot) => (slot === 'off-hand' ? 'Into the off hand' : 'On the other hand')

/** What does not change until something is done is worked out once. */
const known = new WeakMap<GameState, Map<string, unknown>>()
function once<T>(state: GameState, key: string, make: () => T): T {
  let all = known.get(state)
  if (!all) known.set(state, (all = new Map()))
  if (!all.has(key)) all.set(key, make())
  return all.get(key) as T
}
/** On the way from one tile to the next the figure does not change its clothes twice. */
const leaving = new WeakMap<Desk, ReturnType<typeof setTimeout>>()

function tableOf(studio: Studio) {
  const desk = studio.desk!
  const id = desk.selected!
  const { content, snapshot: { state } } = studio.commander!.session
  const { tale } = studio
  const items = Object.values(state.items)
  const worn = new Map(items.flatMap((i) => (i.where.at === 'worn' && i.where.creature === id ? [[i.where.slot, i] as const] : [])))
  const ours = state.party.some((m) => m.creature === id)
  // What the party carries lies in one bag. The same things lie on top of each other.
  const inBag = (i: ItemState) => (i.where.at === 'in' ? i.where.container === BAG && ours : i.where.at === 'carried' && i.where.creature === id)
  const all = stacksOf({ content, ...(tale ? { quest: (base: string) => tale.keeps(base) !== null && !tale.fighting } : {}) }, items.filter(inBag))
  const kinds = filled(all)
  const kind = desk.kind !== null && kinds.has(desk.kind) ? desk.kind : null
  const { sort, turned } = desk.pack
  const stacks = sortStacks(all, sort, turned)
  const bag = stacks.map((stack) => ({ stack, item: state.items[stack.items.find((it) => it === desk.chosen) ?? stack.items[0]!]! }))
  const here = state.encounter?.positions[id]
  const near = items.filter((i) => here && i.where.at === 'ground' && i.where.point && Math.max(Math.abs(i.where.point.x - here.x), Math.abs(i.where.point.y - here.y)) <= 2)
  // What is pointed at: an item by its id, or an empty place.
  const item = [...worn.values(), ...bag.map((it) => it.item), ...near].find((i) => i.id === desk.chosen) ?? null
  const changed: Changed | null = item && once(state, `changes ${id} ${item.id}`, () => changesFor(state, content, id, likeOf(item), item.id))
  return { desk, id, content, state, tale, worn, ours, inBag, all, stacks, bag, near, item, changed, view: { kind, sort, turned }, kinds }
}
/** The hero in what is tried on, and the name of it. */
export function triedOn(studio: Studio): { state: GameState; trying: string | null } {
  const { state, item, changed, content } = tableOf(studio)
  return changed && !changed.worn ? { state: changed.state, trying: nameOfThing(likeOf(item!), content) } : { state, trying: null }
}
export function gearOf(studio: Studio): Pages['gear'] {
  const { desk, id, content, state, tale, worn, ours, inBag, all, stacks, bag, near, item, changed, view, kinds } = tableOf(studio)
  const { asking, more } = desk.pack
  // Things may have gone since they were marked.
  const picked = stacks.filter((s) => desk.pack.picks.includes(s.key))
  const empty = !item && desk.chosen?.startsWith(SLOT) ? desk.chosen.slice(SLOT.length) : null
  const slotsOf = (i: ItemState): Slot[] => once(state, `slots ${i.id}`, () => look(state, content, (w) => slotsFor(w, i.id)))
  const best = (i: ItemState): Slot | null => look(state, content, (w) => placeFor(w, id, i.id))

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
  const other = item && inBag(item) && slotsOf(item).length > 1 ? slotsOf(item).find((s) => s !== best(item))! : null
  // In the story things can be left behind or put aside for a merchant. In a fight nobody has time for that.
  const purse = tale?.purse
  const calm = tale && !tale.fighting && ours ? tale : null
  const lies = item && inBag(item) ? stacks.find((s) => s.items.includes(item.id)) ?? null : null
  /** What is meant: the marked things, or else the one that is pointed at. */
  const meant: Stack[] = picked.length > 0 ? picked : lies ? [lies] : []
  const putDown = (things: string[]) => {
    const no = calm?.putDown(things)
    desk.setPack({ more: false, asking: null, picks: [] })
    if (no) desk.complain(`Not possible: ${no}.`)
  }
  const askDown = ({ key, count }: Stack) => ({ key, n: 1, most: count })
  const isForSale = meant.length > 0 && meant.every((s) => calm?.sale.includes(s.key))
  const asked = asking && stacks.find((s) => s.key === asking.key)
  const these = picked.length > 1 ? `With these ${picked.length}…` : 'More…'

  // ---- in the story, together with others, or this one alone ----

  const command = item && commandFor(item)
  const use: (ThingAct & { run(): void })[] = [
    ...(item && command ? [{ id: 'use', words: wordsFor(item), note: null, problem: problemOf(command), on: null, run: () => run(command) }] : []),
    ...(item && other ? [{ id: 'second', words: second(other), note: null, problem: problemOf(commandFor(item, other)), on: null, run: () => run(commandFor(item, other)) }] : []),
  ]
  const alone: typeof use = calm && item && lies ? [
    { id: 'sale', words: calm.sale.includes(lies.key) ? 'Not for sale' : 'For sale', note: 'The next merchant is shown it with one press', problem: null, on: calm.sale.includes(lies.key), run: () => { const no = calm.forSale([lies.key]); if (no) desk.complain(no) } },
    { id: 'down', words: `Put down${lies.count > 1 ? '…' : ''}`, note: 'It stays here on the ground', problem: calm.keeps(item.base), on: null, run: () => (lies.count > 1 ? desk.setPack({ asking: askDown(lies) }) : putDown(lies.items)) },
  ] : []
  const many = picked.length === 0 && meant.length === 1 && meant[0]!.count > 1
  const together: typeof use = [
    ...(picked.length === 0 ? use.map((act) => ({ ...act, run: () => { desk.setPack({ more: false }); act.run() } })) : []),
    ...(calm && meant.length > 0 ? [
      { id: 'sale', words: isForSale ? 'Not for sale any more' : 'For the next merchant', note: null, problem: null, on: isForSale, run: () => { const no = calm.forSale(meant.map((s) => s.key)); desk.setPack({ more: false, picks: [] }); if (no) desk.complain(no) } },
      { id: 'down', words: many ? 'Put down…' : 'Put down', note: null, problem: meant.map((s) => calm.keeps(s.spec.item)).find((it) => it !== null) ?? null, on: null, run: () => (many ? desk.setPack({ more: false, asking: askDown(meant[0]!) }) : putDown(meant.flatMap((s) => s.items))) },
    ] : []),
  ]
  const bare = (acts: typeof use): ThingAct[] => acts.map(({ run: _, ...act }) => act)
  const start = (acts: typeof use, act: string) => { const it = acts.find((a) => a.id === act); if (it && !it.problem) it.run() }

  // ---- dragging ----

  /** What lands where. */
  const places = () => {
    const commandTo = (held: Held, to: string) => {
      const i = held.id ? state.items[held.id] : undefined
      return !i || (to.startsWith('bag') && inBag(i)) ? null : commandFor(i, to.startsWith('worn:') ? to.slice('worn:'.length) : undefined)
    }
    const put = (held: Held, to: string) => { const it = commandTo(held, to); if (it || !to.startsWith('bag')) { desk.mark(held.id); run(it) } }
    desk.itemPlaces.set('worn', { problem: (held, to) => problemOf(commandTo(held, to)), put }).set('bag', { problem: (held, to) => { const it = commandTo(held, to); return it && problemOf(it) }, put })
  }

  const tile = (i: ItemState, more: Partial<Thing> = {}): Thing => thingOf(likeOf(i), content, { id: i.id, kind: categoryOf({ content }, i.base), deed: wordsFor(i), problem: problemOf(commandFor(i)), ...more })
  const main = worn.get('main-hand')
  const both = main && content.item(main.base).weapon?.hands === 'two' ? main : null
  const now = once(state, `measures ${id}`, () => measures(state, content, id))
  const then = changed && !changed.worn ? once(changed.state, `measures ${id}`, () => measures(changed.state, content, id)) : now
  const inWorn = item?.where.at === 'worn' ? item.where.slot : null
  return {
    data: {
      places: [...content.slots].sort((a, b) => a.order - b.order).map(({ id: slotId, side }) => {
        const slot = bareId(slotId)
        const there = worn.get(slot)
        const twice = !there && slot === 'off-hand' && both !== null
        return { id: slot, name: nameOfSlot(slot, content), glyph: glyphOfSlot(slot, content), side, thing: there ? tile(there) : twice ? { ...tile(both!), problem: null } : null, both: twice, wanted: desk.welcomes(`worn:${slot}`) }
      }),
      bag: bag.map(({ stack, item: i }) => tile(i, { kind: stack.category, count: stack.count, marked: picked.includes(stack), forSale: tale?.sale.includes(stack.key) ?? false, out: view.kind !== null && stack.category !== view.kind, ...(picked.length > 1 && picked.includes(stack) ? { deed: these } : {}) })),
      near: near.map((i) => tile(i)), bagWanted: desk.welcomes('bag'), dragged: desk.held?.id ?? null, sifting: siftingOf(kinds, view),
      numbers: SHOWN.flatMap((key) => {
        const [a, b] = [now, then].map((list) => list.find((m: Measure) => m.key === key))
        return a && b ? [{ id: key, name: key === 'ac' ? 'Armor' : a.name, now: a.text, then: b.text, change: a.text === b.text ? null : b.value > a.value ? 'up' as const : 'down' as const }] : []
      }),
      now: item?.id ?? (empty === null ? null : `${SLOT}${empty}`), about: item && sheetOfThing(likeOf(item), content, { state, who: id, result: changed }),
      lies: !item ? null : inWorn !== null ? `${state.creatures[id]!.name} ${inWorn.endsWith('hand') ? 'holds' : 'wears'} it: ${nameOfSlot(inWorn, content).toLowerCase()}.` : item.where.at === 'ground' ? 'On the ground, close by.' : ours ? 'In the bag of the party.' : 'In the backpack.',
      acts: bare([...use, ...alone]), costs: command && state.encounter ? 'Takes a move action.' : null,
      empty: empty === null ? null : { name: nameOfSlot(empty, content), fits: all.map((s) => state.items[s.items[0]!]!).filter((i) => slotsOf(i).includes(empty)).map((i) => nameOfThing(likeOf(i), content)), takes: bag.filter((it) => slotsOf(it.item).includes(empty)).map((it) => it.item.id) },
      marked: picked.length, together: together.length > 0 && meant.length > 0 && (calm || other) ? { title: picked.length > 1 ? `With these ${picked.length}` : meant[0]!.name, words: these, acts: bare(together) } : null, open: more && meant.length > 0,
      asking: asking && asked ? { name: asked.name, n: asking.n, most: asking.most } : null, purse: purse && ours ? { money: purse.money, weight: pounds(purse.now), most: purse.most === null ? null : pounds(purse.most) } : null,
    },
    orders: {
      ...siftingOrders(kinds, view, ({ kind: to, ...how }) => { if (to !== undefined) desk.sift(to); if (how.sort || how.turned !== undefined) desk.setPack(how) }),
      press(what, how) {
        const i = state.items[what]
        if (!i || !desk.does(how, what)) return desk.mark(what)
        if (picked.length > 1 && picked.some((s) => s.items.includes(what))) desk.setPack({ more: true })
        else run(commandFor(i))
      },
      /** Tiles may also move under a mouse that lies still while somebody plays with a controller. */
      point(what, on) {
        clearTimeout(leaving.get(desk))
        if (desk.held || studio.pad.active) return
        if (on) desk.glance(what)
        else leaving.set(desk, setTimeout(() => { if (desk.page === 'gear' && !desk.held && !studio.pad.active) desk.glance(null) }, 150))
      },
      drag(what, from, event) {
        const i = state.items[what]
        if (!i) return
        places()
        takeItem(desk, event, { item: likeOf(i), id: i.id, count: 1, from })
      },
      mark(what, on) { const it = stacks.find((s) => s.items.includes(what)); if (it) desk.pick(it.key, on) }, unmark: () => desk.setPack({ picks: [] }),
      act: (act) => start([...use, ...alone], act), actTogether: (act) => start(together, act), openTogether: (on) => desk.setPack({ more: on }),
      turn: (by) => { if (asking) desk.setPack({ asking: { ...asking, n: Math.max(1, Math.min(asking.most, asking.n + by)) } }) },
      settle: (yes) => (yes && asked ? putDown(asked.items.slice(0, asking!.n)) : desk.setPack({ asking: null })),
    },
  }
}
