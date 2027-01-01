// The page of gear, ready to be shown: what a hero wears, what lies in the bag, and what can be done with it.
// Pointing at a thing in the bag tries it on: the figure wears it and the numbers move, before anything is done.
// Several things of the bag can go together, as in a chest: X or the right mouse button marks them, Y says what else can be done.
import { categoryOf, isFilter, isQuest, keptBy, kindsOf, measures, passes, placeFor, rankOf, roman, showsAs, sortStacks, stacksOf, whyKept, type Ability, type Measure, type Stack } from '@fukuro/crpg'
import type { Pages, Thing, ThingAct } from '@fukuro/game'
import { BAG, bareId, handSlots, look, setCount, slotsFor, whyNot, withoutPiece, type HandSets, type AnyCommand, type GameState, type ItemState, type Slot } from '@fukuro/rules'
import type { Desk, Held } from '../game/desk.ts'
import { takeItem } from '../game/hold.ts'
import { glyphOfSlot } from '../game/item-looks.ts'
import { arrangeSets, arranging, fitsHands, hasSets, holds, nextSet, replaceable, resetSets, setsNow, swapped, takeSet, toggled, turnOfSets, wayBack } from '../game/sets.ts'
import type { Studio } from '../studio.ts'
import { changesFor, featsOfParty, fitFor, likeOf, nameOfSlot, nameOfThing, once, pounds, sheetOfThing, showsFit, sifted, siftingOf, siftingOrders, signOfFit, thingOf, verdictOf, type Changed } from './things.ts'
import { bothHands, keeperIn, readyOf, setsShown } from './weapon-sets.ts'

const SHOWN = ['ac', 'attack', 'damage', 'speed', 'hp', 'save.fort', 'save.ref', 'save.will']
const SLOT = 'slot:'
/** A place in a set: "set:1:off-hand". */
const SET = /^set:(\d+):(.+)$/
const second = (slot: Slot) => (slot === 'off-hand' ? 'Into the off hand' : slot === 'main-hand' ? 'Into the main hand' : 'On the other hand')

/** Things that are the same get the same verdict. */
const stackKey = (stacks: readonly Stack[], item: string) => stacks.find((s) => s.items.includes(item))?.key ?? item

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
  // With weapon sets, what is in the hands shows in the bag as well: a press puts it into the set or takes it out, wherever it is.
  const sets = hasSets(studio, id)
  const hands = handSlots(content)
  const goods = tale?.goodsDeps ?? { content }
  const held = (i: ItemState) => sets && i.where.at === 'worn' && i.where.creature === id && hands.includes(i.where.slot)
  const all = stacksOf(goods, items.filter((i) => inBag(i) || held(i)), (i) => keeperIn(studio, id, i) ?? null)
  const sale = tale?.sale ?? []
  const kinds = kindsOf(all, (s) => sale.includes(s.key))
  const kind = desk.kind !== null && (isFilter(desk.kind) || kinds.has(desk.kind)) ? desk.kind : null
  const { sort, turned } = desk.pack
  const stacks = sortStacks(all, sort, turned)
  const fits = (i: ItemState) => fitFor(state, content, id, likeOf(i), i.id, held(i) || keeperIn(studio, id, i) ? i.id : stackKey(stacks, i.id))
  // What is ready for somebody else is neither for this hero nor against them.
  const isOthers = (i: ItemState) => { const keeper = keeperIn(studio, id, i); return keeper !== null && keeper !== undefined && keeper.creature !== id }
  const lying = stacks.map((stack) => ({ stack, item: state.items[stack.items.find((it) => it === desk.chosen) ?? stack.items[0]!]! }))
  const { shown: bag, ...passing } = sifted(lying, kind, ({ item }, filter) => !isOthers(item) && passes(content, item.base, fits(item), filter), ({ item }) => rankOf(fits(item)))
  const here = state.encounter?.positions[id]
  const near = items.filter((i) => here && i.where.at === 'ground' && i.where.point && Math.max(Math.abs(i.where.point.x - here.x), Math.abs(i.where.point.y - here.y)) <= 2)
  // What is pointed at: an item by its id, or an empty place.
  const item = [...worn.values(), ...bag.map((it) => it.item), ...near].find((i) => i.id === desk.chosen) ?? null
  const changed: Changed | null = item && once(state, `changes ${id} ${item.id}`, () => changesFor(state, content, id, likeOf(item), item.id))
  return { desk, id, content, state, tale, worn, ours, inBag, sets, hands, held, all, stacks, bag, near, item, changed, view: { kind, sort, turned }, kinds, sale, goods, fresh: tale?.game.world.fresh ?? [], fits, isOthers, passing: { ...passing, name: state.creatures[id]!.name } }
}
/** The hero in what is tried on, and the name of it. */
export function triedOn(studio: Studio): { state: GameState; trying: string | null } {
  const { state, item, changed, content } = tableOf(studio)
  return changed && !changed.worn ? { state: changed.state, trying: nameOfThing(likeOf(item!), content) } : { state, trying: null }
}
export function gearOf(studio: Studio): Pages['gear'] {
  const { desk, id, content, state, tale, worn, ours, inBag, sets, hands, held, all, stacks, bag, near, item, changed, view, kinds, sale, goods, fresh, fits, isOthers, passing } = tableOf(studio)
  const { asking, more, ask } = desk.pack
  const tells = showsFit(studio)
  if (sets && !desk.outset.has(id)) desk.outset.set(id, setsNow(studio, id))
  // Things may have gone since they were marked.
  const picked = stacks.filter((s) => desk.pack.picks.includes(s.key))
  const empty = item || !desk.chosen ? null : desk.chosen.startsWith(SLOT) ? desk.chosen.slice(SLOT.length) : SET.exec(desk.chosen)?.[2] ?? null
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

  // ---- weapon sets ----

  const mine = sets ? setsNow(studio, id) : null
  const inUse = mine ? roman(mine.active) : ''
  /** A press on one of these is about the set in use. What lies on the ground has to be picked up first. */
  const isHand = (i: ItemState): boolean => sets && i.where.at !== 'ground' && slotsOf(i).some((slot) => hands.includes(slot))
  const keeperName = (creature: string) => state.creatures[creature]!.name
  /** Another hero has it in their sets. */
  const others = (i: ItemState) => { const keeper = keeperIn(studio, id, i); return keeper && keeper.creature !== id ? keeper : null }
  const nameOf = (item: string) => nameOfThing(likeOf(state.items[item]!), content)
  const numbers = (where: readonly number[]) => where.map(roman).join(', ').replace(/, (?=[^,]*$)/, ' and ')
  const arrange = (to: HandSets): boolean => {
    const no = arrangeSets(studio, id, to)
    if (no) desk.complain(`Not possible: ${no}.`)
    return no === null
  }
  /** Into the set, in use if none is said, or out of it if it is there already. */
  const afterPress = (i: ItemState, slot: Slot | null, index: number | null): HandSets => {
    const at = index ?? mine!.active
    if (slot === null && holds(mine!.list[at]!, i.id)) return { ...mine!, list: mine!.list.map((set, n) => (n === at ? withoutPiece(set, i.id) : set)) }
    return toggled(studio, id, i.id, slot ?? bestHand(i), at)
  }
  /** The hand it is in, in the set in use, or the one it would go into. */
  const handNow = (i: ItemState): Slot => Object.entries(mine!.list[mine!.active]!).find(([, it]) => it === i.id)?.[0] ?? bestHand(i)
  const bestHand = (i: ItemState): Slot => fitsHands(studio, i.id)[0]!
  const intoSet = (i: ItemState, slot: Slot | null = null, index: number | null = null, asked = false): void => {
    if (!asked && others(i)) return desk.setPack({ more: false, ask: { is: 'from', item: i.id, slot, set: index } })
    const at = index ?? mine!.active
    const before = mine!.list[at]!
    const to = afterPress(i, slot, index)
    const old = before[Object.keys(to.list[at]!).find((s) => to.list[at]![s] === i.id) ?? '']
    // Whoever puts a better sword into one set may want it in the others as well.
    const where = old === undefined || old === i.id ? [] : swapped(studio, id, old, i.id).where.filter((n) => n !== at && !holds(mine!.list[n]!, i.id))
    desk.setPack({ more: false, ask: null })
    if (arrange(to) && where.length > 0) desk.setPack({ ask: { is: 'also', old: old!, item: i.id, where } })
  }
  const handProblem = (i: ItemState, slot: Slot | null = null) => (others(i) ? null : whyNot(state, arranging(id, afterPress(i, slot, null)), content))
  const handWords = (i: ItemState) => { const keeper = others(i); return keeper ? `Take it from ${keeperName(keeper.creature)}…` : holds(mine!.list[mine!.active]!, i.id) ? `Out of set ${inUse}` : `Into set ${inUse}` }
  /** A potion, a scroll or a wand in the hands of this hero, or null. */
  const usesOf = (i: ItemState, who = id) => (inBag(i) ? studio.commander!.kitOf(who).find((a) => (a.shortcut.kind === 'potion' || a.shortcut.kind === 'device') && a.shortcut.base === i.base) ?? null : null)
  /** What cannot be worn is there to be used, and the same press does that. */
  const usedAt = (i: ItemState) => (isHand(i) || commandFor(i) ? null : usesOf(i))
  const useWords = ({ shortcut }: Ability) => (shortcut.kind === 'potion' ? 'Drink it' : 'Use it')
  const useProblem = (a: Ability) => a.problem ?? a.nobody
  const using = (who: string, ability: Ability) => () => {
    desk.setPack({ more: false })
    desk.useThing(who, ability)
  }
  const problemHere = (i: ItemState) => { const used = usedAt(i); return isHand(i) ? handProblem(i) : used ? useProblem(used) : problemOf(commandFor(i)) }
  const wordsHere = (i: ItemState) => { const used = usedAt(i); return isHand(i) ? handWords(i) : used ? useWords(used) : wordsFor(i) }
  const pressThing = (i: ItemState) => {
    const used = usedAt(i)
    if (isHand(i)) intoSet(i)
    else if (!used) run(commandFor(i))
    else if (useProblem(used)) desk.complain(`Not possible: ${useProblem(used)}.`)
    else using(id, used)()
  }
  const inPlaceOf = item && isHand(item) && !others(item) ? replaceable(studio, id, item.id) : []
  const askEverywhere = (it: string) => { if (state.items[it] && replaceable(studio, id, it).length > 0) desk.setPack({ more: false, ask: { is: 'replace', item: it } }) }
  const setsAsk = ((): { title: string; note: string; rows: { id: string; words: string; run(): void }[] } | null => {
    if (!ask || !sets || !state.items[ask.item]) return null
    const name = nameOf(ask.item)
    const shut = () => desk.setPack({ ask: null })
    if (ask.is === 'from') {
      const keeper = others(state.items[ask.item]!)
      return keeper && { title: name, note: `${whyKept(state, keeper).replace(/^i/, 'I')}. It cannot be in the sets of two people.`, rows: [
        { id: 'take', words: `Take it for ${keeperName(id)}`, run: () => intoSet(state.items[ask.item]!, ask.slot, ask.set, true) }, { id: 'leave', words: `Leave it to ${keeperName(keeper.creature)}`, run: shut },
      ] }
    }
    const everywhere = (old: string, only?: readonly number[]) => () => { desk.setPack({ ask: null }); arrange(swapped(studio, id, old, ask.item, only).sets) }
    if (ask.is === 'also') return !state.items[ask.old] ? null : { title: 'In the other sets too?', note: `The ${nameOf(ask.old)} is still in set ${numbers(ask.where)}.`, rows: [
      { id: 'here', words: `Only in set ${inUse}`, run: shut }, { id: 'also', words: `Also in ${numbers(ask.where)}, instead of the ${nameOf(ask.old)}`, run: everywhere(ask.old, ask.where) },
    ] }
    const rows = replaceable(studio, id, ask.item).map(({ old, where }) => ({ id: old, words: `Instead of the ${nameOf(old)}: ${where.length > 1 ? 'sets' : 'set'} ${numbers(where)}`, run: everywhere(old) }))
    return rows.length === 0 ? null : { title: `The ${name} in all sets`, note: 'Whose place shall it take?', rows }
  })()
  const setPlace = (i: number, slot: string) => `set:${i}:${slot}`

  const other = item && !others(item) && (inBag(item) || isHand(item)) && slotsOf(item).length > 1 ? slotsOf(item).find((s) => s !== (isHand(item) ? handNow(item) : best(item)))! : null
  // In the story things can be left behind or put aside for a merchant. In a fight nobody has time for that.
  const purse = tale?.purse
  const calm = tale && !tale.fighting && ours ? tale : null
  const lies = item && (inBag(item) || held(item)) ? stacks.find((s) => s.items.includes(item.id)) ?? null : null
  /** What is meant: the marked things, or else the one that is pointed at. */
  const meant: Stack[] = picked.length > 0 ? picked : lies ? [lies] : []
  const putDown = (things: string[]) => {
    const no = calm?.putDown(things)
    desk.setPack({ more: false, asking: null, picks: [] })
    if (no) desk.complain(`Not possible: ${no}.`)
  }
  const askDown = ({ key, count }: Stack) => ({ key, n: 1, most: count })
  const isForSale = meant.length > 0 && calm !== null && meant.every((s) => sale.includes(s.key))
  const asked = asking && stacks.find((s) => s.key === asking.key)
  const these = picked.length > 1 ? `With these ${picked.length}…` : 'More…'

  // ---- in the story, together with others, or this one alone ----

  const command = item && commandFor(item)
  const drink = item && usesOf(item)
  const use: (ThingAct & { run(): void })[] = [
    // The deed of the press is always "use". Something that can be worn as well keeps this beside it.
    ...(drink ? [{ id: command ? 'drink' : 'use', words: useWords(drink), note: null, problem: useProblem(drink), on: null, run: using(id, drink) }] : []),
    ...(item && command ? [{ id: 'use', words: wordsHere(item), note: null, problem: problemHere(item), on: null, run: () => pressThing(item) }] : []),
    ...(item && other ? [{ id: 'second', words: second(other), note: null, problem: isHand(item) ? handProblem(item, other) : problemOf(commandFor(item, other)), on: null, run: () => { if (isHand(item)) intoSet(item, other); else run(commandFor(item, other)) } }] : []),
    ...(item && inPlaceOf.length > 0 ? [{ id: 'everywhere', words: 'In all sets…', note: 'It takes the place of another piece wherever that one is', problem: null, on: null, run: () => askEverywhere(item.id) }] : []),
  ]
  const kept = lies?.keeper && inBag(state.items[lies.items[0]!]!) ? whyKept(state, lies.keeper) : null
  const alone: typeof use = calm && item && lies && inBag(item) ? [
    { id: 'sale', words: sale.includes(lies.key) ? 'Not for sale' : 'For sale', note: 'The next merchant is shown it with one press', problem: kept ?? calm.keeps(item.base), on: sale.includes(lies.key), run: () => { const no = calm.forSale([lies.key]); if (no) desk.complain(no) } },
    { id: 'down', words: `Put down${lies.count > 1 ? '…' : ''}`, note: 'It stays here on the ground', problem: kept ?? calm.keeps(item.base), on: null, run: () => (lies.count > 1 ? desk.setPack({ asking: askDown(lies) }) : putDown(lies.items)) },
  ] : []
  const many = picked.length === 0 && meant.length === 1 && meant[0]!.count > 1
  const together: typeof use = [
    ...(picked.length === 0 ? use.map((act) => ({ ...act, run: () => { desk.setPack({ more: false }); act.run() } })) : []),
    // The bag belongs to all of them.
    ...(picked.length === 0 && calm && drink?.shortcut.kind === 'potion' ? state.party.map((m) => m.creature).filter((who) => who !== id && state.creatures[who]).flatMap((who) => { const theirs = usesOf(item!, who); return theirs ? [{ id: `drink-${who}`, words: `${keeperName(who)} drinks it`, note: null, problem: useProblem(theirs), on: null, run: using(who, theirs) }] : [] }) : []),
    // The other sets, without taking them in hand first.
    ...(picked.length === 0 && item && isHand(item) && !others(item) ? mine!.list.flatMap((set, i) => (i === mine!.active ? [] : [{ id: `set-${i}`, words: `${holds(set, item.id) ? 'Out of' : 'Into'} set ${roman(i)}`, note: null, problem: null, on: holds(set, item.id), run: () => intoSet(item, null, i) }])) : []),
    ...(calm && meant.length > 0 && meant.every((s) => !s.keeper) ? [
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
    /** Out of the set it was taken from, or out of the one in use. */
    const outOf = (held: Held): HandSets | null => {
      const from = SET.exec(held.from)
      const at = from ? Number(from[1]) : mine?.active ?? 0
      return mine && held.id && holds(mine.list[at]!, held.id) ? { ...mine, list: mine.list.map((set, n) => (n === at ? withoutPiece(set, held.id!) : set)) } : null
    }
    const inHand = (held: Held) => { const i = held.id ? state.items[held.id] : undefined; return i && isHand(i) ? i : null }
    const slotOf = (to: string): Slot => (SET.exec(to)?.[2] ?? to.slice('worn:'.length))
    /** What a drop would do to the sets, or null if it is about something else. */
    const dropped = (held: Held, to: string): { problem: string | null; run(): void } | null => {
      const i = inHand(held)
      if (!i || (to.startsWith('worn:') && !hands.includes(slotOf(to)))) return to.startsWith('set:') ? { problem: 'does not go there', run() {} } : null
      if (to.startsWith('bag') && held.from.startsWith('bag')) return { problem: null, run() {} }
      if (to.startsWith('bag')) { const sets_ = outOf(held); return { problem: sets_ && whyNot(state, arranging(id, sets_), content), run: () => { if (sets_) arrange(sets_) } } }
      const slot = slotOf(to)
      if (!slotsOf(i).includes(slot)) return { problem: 'does not go there', run() {} }
      const at = Number(SET.exec(to)?.[1] ?? mine!.active)
      const there = mine!.list[at]![slot] === i.id
      return { problem: there || others(i) ? null : whyNot(state, arranging(id, afterPress(i, slot, at)), content), run: () => { if (!there) intoSet(i, slot, at) } }
    }
    const place = { problem: (held: Held, to: string) => { const it = dropped(held, to); return it ? it.problem : problemOf(commandTo(held, to)) }, put: (held: Held, to: string) => { const it = dropped(held, to); if (it) { desk.mark(held.id); it.run() } else put(held, to) } }
    desk.itemPlaces.set('worn', place).set('set', place).set('bag', { problem: (held, to) => { if (dropped(held, to)) return place.problem(held, to); const it = commandTo(held, to); return it && problemOf(it) }, put: place.put })
  }

  const tile = (i: ItemState, more: Partial<Thing> = {}): Thing => thingOf(likeOf(i), content, { id: i.id, kind: categoryOf(goods, i.base), deed: wordsHere(i), problem: problemHere(i), ready: sets ? readyOf(studio, id, i) : null, ...more })
  const main = worn.get('main-hand')
  const both = main && content.item(main.base).weapon?.hands === 'two' ? main : null
  const now = once(state, `measures ${id}`, () => measures(state, content, id))
  const then = changed && !changed.worn ? once(changed.state, `measures ${id}`, () => measures(changed.state, content, id)) : now
  const back = sets ? wayBack(studio, id) : null
  const setsOfPage = (): Pages['gear']['data']['sets'] => ({
    turn: turnOfSets(studio, id), reset: back && (back.refunds ? 'Reset, action back' : 'Reset'), everywhere: inPlaceOf.length > 0 ? 'In all sets' : null,
    all: setsShown(studio, id).map(({ name, held: inUseNow, words, numbers: strikes, note, problem, set }, i) => ({
      name, held: inUseNow, words, numbers: strikes, note, problem,
      places: [...content.slots].filter((it) => it.quick).sort((a, b) => a.order - b.order).map(({ id: slotId }) => {
        const slot = bareId(slotId)
        const there = set[slot] === undefined ? null : state.items[set[slot]!]!
        const twice = !there && slot === 'off-hand' && bothHands(studio, set)
        const shown = there ?? (twice ? state.items[set['main-hand']!]! : null)
        return {
          id: setPlace(i, slot), name: nameOfSlot(slot, content), glyph: glyphOfSlot(slot, content), both: twice, wanted: desk.welcomes(setPlace(i, slot)), lost: there !== null && there.where.at !== 'worn' && !inBag(there),
          thing: shown && tile(shown, { ready: null, deed: twice ? '' : inUseNow ? `Out of set ${name}` : `Take set ${name}`, problem: twice || inUseNow ? null : problem }),
        }
      }),
    })),
  })
  const inWorn = item?.where.at === 'worn' ? item.where.slot : null
  return {
    data: {
      places: [...content.slots].sort((a, b) => a.order - b.order).map(({ id: slotId, side }) => {
        const slot = bareId(slotId)
        const there = worn.get(slot)
        const twice = !there && slot === 'off-hand' && both !== null
        return { id: slot, name: nameOfSlot(slot, content), glyph: glyphOfSlot(slot, content), side, thing: there ? tile(there) : twice ? { ...tile(both!), problem: null } : null, both: twice, wanted: desk.welcomes(`worn:${slot}`), hand: hands.includes(slot) }
      }),
      sets: sets ? setsOfPage() : null, setsAsk: setsAsk && { ...setsAsk, rows: setsAsk.rows.map(({ id: row, words }) => ({ id: row, words })) },
      bag: bag.map(({ stack, item: i }) => tile(i, { kind: stack.category, count: stack.count, marked: picked.includes(stack), forSale: sale.includes(stack.key), isNew: stack.items.some((it) => fresh.includes(it)), out: !isFilter(view.kind) && !showsAs(stack, view.kind, sale.includes(stack.key)), fit: tells && !isOthers(i) ? signOfFit(fits(i)) : null, ...(picked.length > 1 && picked.includes(stack) ? { deed: these } : {}) })),
      near: near.map((i) => tile(i)), bagWanted: desk.welcomes('bag'), dragged: desk.held?.id ?? null, sifting: siftingOf(kinds, view, passing),
      numbers: SHOWN.flatMap((key) => {
        const [a, b] = [now, then].map((list) => list.find((m: Measure) => m.key === key))
        return a && b ? [{ id: key, name: key === 'ac' ? 'Armor' : a.name, now: a.text, then: b.text, change: a.text === b.text ? null : b.value > a.value ? 'up' as const : 'down' as const }] : []
      }),
      now: item?.id ?? (empty === null ? null : `${SLOT}${empty}`), about: item && sheetOfThing(likeOf(item), content, { state, who: id, result: changed }, [], isQuest(goods, item.base), tells ? verdictOf(state, content, id, desk.party, likeOf(item), item.id) : null, tells ? featsOfParty(state, content, id, desk.party, item.base) : []),
      lies: !item ? null : inWorn !== null ? `${state.creatures[id]!.name} ${inWorn.endsWith('hand') ? 'holds' : 'wears'} it: ${nameOfSlot(inWorn, content).toLowerCase()}.` : item.where.at === 'ground' ? 'On the ground, close by.' : lies?.keeper ? keptBy(state, lies.keeper) : ours ? 'In the bag of the party.' : 'In the backpack.',
      acts: bare([...use, ...alone]), costs: !state.encounter ? null : command ? (sets && item && isHand(item) ? null : 'Takes a move action.') : drink?.cost === 'standard' ? 'Takes a standard action.' : null,
      empty: empty === null ? null : { name: nameOfSlot(empty, content), fits: all.map((s) => state.items[s.items[0]!]!).filter((i) => slotsOf(i).includes(empty)).map((i) => nameOfThing(likeOf(i), content)), takes: bag.filter((it) => slotsOf(it.item).includes(empty)).map((it) => it.item.id) },
      marked: picked.length, together: together.length > 0 && meant.length > 0 && (calm || other || sets) ? { title: picked.length > 1 ? `With these ${picked.length}` : meant[0]!.name, words: these, acts: bare(together) } : null, open: more && meant.length > 0,
      asking: asking && asked ? { name: asked.name, n: asking.n, most: asking.most } : null, purse: purse && ours ? { money: purse.money, weight: pounds(purse.now), most: purse.most === null ? null : pounds(purse.most) } : null,
    },
    orders: {
      ...siftingOrders(kinds, view, ({ kind: to, ...how }) => { if (to !== undefined) desk.sift(to); if (how.sort || how.turned !== undefined) desk.setPack(how) }),
      press(what, how) {
        const i = state.items[what]
        if (!i || !desk.does(how, what)) return desk.mark(what)
        if (picked.length > 1 && picked.some((s) => s.items.includes(what))) desk.setPack({ more: true })
        else pressThing(i)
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
      mark(what, on) { const it = stacks.find((s) => s.items.includes(what)); if (it?.keeper) desk.complain(keptBy(state, it.keeper)); else if (it) desk.pick(it.key, on) }, unmark: () => desk.setPack({ picks: [] }),
      takeSet: (index) => { if (sets) takeSet(studio, index) }, nextSet: () => { if (sets) nextSet(studio) }, resetSets: () => { if (sets) resetSets(studio) }, everywhere: askEverywhere,
      pressSet(index, place, how) {
        const set = mine?.list[index]
        if (!set) return
        const slot = SET.exec(place)?.[2] ?? place
        const there = set[slot]
        const what = there ?? setPlace(index, slot)
        if (!desk.does(how, what)) return desk.mark(what)
        if (index !== mine!.active) takeSet(studio, index)
        else if (there) arrange({ ...mine!, list: mine!.list.map((it, n) => (n === index ? withoutPiece(it, there) : it)) })
      },
      answerSets: (row) => { if (row === null) desk.setPack({ ask: null }); else setsAsk?.rows.find((it) => it.id === row)?.run() },
      act: (act) => start([...use, ...alone], act), actTogether: (act) => start(together, act), openTogether: (on) => desk.setPack({ more: on }),
      turn: (by) => { if (asking) desk.setPack({ asking: { ...asking, n: Math.max(1, Math.min(asking.most, asking.n + by)) } }) },
      settle: (yes) => (yes && asked ? putDown(asked.items.slice(0, asking!.n)) : desk.setPack({ asking: null })),
    },
  }
}
