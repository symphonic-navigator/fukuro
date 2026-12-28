// Items for every window that shows some: the tile, the card with a comparison, and dragging.
// An item is described by what it is, so goods on a shelf that nobody owns yet work as well as the sword in a hand.
import { differences, measures, tryOn, without, type Difference } from '@fukuro/crpg'
import type { GameState, Item, ItemState } from '@fukuro/rules'
import { Carrier, Changes, ItemFacts, ItemIcon, ItemSlot, type ItemSlotProps, toUi } from '@fukuro/ui'
import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import type { Desk, Held, ItemLike } from '../game/desk.ts'
import { artOf, auraOf, qualityOf, signOf } from '../game/item-looks.ts'
import { content } from '../studio.ts'
import { describeItem, nameOfSlot, slotDef } from './items.ts'

export const likeOf = ({ base, name, enhancement, masterwork, properties, charges }: ItemState): ItemLike => ({ base, name, enhancement, masterwork, properties, charges })
const specOf = ({ base, name, enhancement, masterwork, properties, charges }: ItemLike) => ({ item: base, ...(name ? { name } : {}), ...(enhancement ? { enhancement } : {}), ...(masterwork ? { masterwork } : {}), ...(properties?.length ? { properties } : {}), ...(charges === undefined ? {} : { charges }) })
export const nameOfItem = (item: ItemLike): string => describeItem(specOf(item))

/** One item as a tile. `place` is where it lies, `about` is what a controller chooses by pointing here. */
export function ItemTile({ item, ...rest }: { item: ItemLike } & Omit<ItemSlotProps, 'art' | 'aura' | 'quality' | 'name' | 'mark' | 'hint'>) {
  return <ItemSlot {...rest} art={artOf(item.base, content)} aura={auraOf(item)} sign={signOf(item.base, content)} quality={qualityOf(item, content)} name={nameOfItem(item)} mark={item.enhancement ? `+${item.enhancement}` : (item.charges ?? content.item(item.base).charges)?.toString()} />
}

// ---- in words ----

const HANDS = { light: 'light', one: 'one-handed', two: 'two-handed' }
const ARMORS = { light: 'Light armor', medium: 'Medium armor', heavy: 'Heavy armor', shield: 'Shield' }
function lineOf(item: Item): string {
  if (item.weapon) return `${item.weapon.training === 'exotic' ? 'Exotic' : item.weapon.training === 'martial' ? 'Martial' : 'Simple'} ${HANDS[item.weapon.hands]} weapon`
  if (item.armor) return ARMORS[item.armor.kind]
  if (item.slot !== 'none') return slotDef(item.slot) ? `Worn: ${nameOfSlot(item.slot).toLowerCase()}` : item.slot.replace(/^./, (c) => c.toUpperCase()).replaceAll('-', ' ')
  return item.charges ? 'Loses a charge when used' : item.use ? 'Used up when used' : 'Item'
}
function factsOf({ weapon, armor, charges, aims, useLevel }: Item, left = charges): [string, ReactNode][] {
  const list: [string, ReactNode][] = []
  if (charges) list.push(['Charges', `${left} of ${charges}`])
  if (aims) list.push(['Caster level', String(useLevel ?? 1)])
  if (weapon) {
    const [from, times] = weapon.crit
    list.push(['Damage', `${weapon.damage} ${weapon.types.join(', ')}`], ['Critical', `${from < 20 ? `${from}–20, ` : ''}×${times}`])
    if (weapon.range) list.push(['Range', `${weapon.range} ft`])
    if (weapon.reach) list.push(['Reach', 'Long'])
    if (weapon.load !== 'none') list.push(['Loading', weapon.load === 'move' ? 'Move action' : 'Full round'])
  }
  if (armor) {
    list.push(['Armor bonus', `+${armor.bonus}`])
    if (armor.maxDex !== undefined) list.push(['Highest Dexterity bonus', `+${armor.maxDex}`])
    if (armor.checkPenalty) list.push(['Skills', `−${-armor.checkPenalty}`])
    if (armor.spellFailure) list.push(['Arcane spells fail', `${armor.spellFailure}%`])
    if (armor.slows) list.push(['Speed', 'Slower'])
  }
  return list
}
/** What would change for somebody, or null if it is nothing to wear. For what they wear already: what they would lose. */
export function changesFor(state: GameState, who: string, item: ItemLike, id: string | null = null): { state: GameState; worn: boolean; changes: Difference[] } | null {
  const where = id ? state.items[id]?.where : null
  const worn = where?.at === 'worn' && where.creature === who
  const after = worn ? without(state, content, id!) : tryOn(state, content, who, id ? { item: id } : { spec: specOf(item) })?.state
  return after ? { state: after, worn, changes: differences(measures(state, content, who), measures(after, content, who)) } : null
}
const better = new WeakMap<GameState, Map<string, boolean>>()
/** Whether somebody would only gain by wearing it. `key` names things that are the same. */
export function isBetter(state: GameState, who: string | null, key: string, item: ItemLike): boolean {
  if (!who || !state.creatures[who]) return false
  let known = better.get(state)
  if (!known) better.set(state, (known = new Map()))
  const name = `${who} ${key}`
  if (!known.has(name)) {
    const changes = changesFor(state, who, item)?.changes ?? []
    known.set(name, changes.length > 0 && changes.every((d) => d.better))
  }
  return known.get(name)!
}
/** Everything about an item. With `compare` it says what it would do for that hero. Children are for prices and buttons. */
export function ItemCard({ item, id = null, compare, facts = [], children }: { item: ItemLike; id?: string | null; compare?: { state: GameState; who: string } | undefined; facts?: [string, ReactNode][]; children?: ReactNode }) {
  const base = content.item(item.base)
  const magic = [...new Set([...base.features, ...(item.properties ?? [])])].flatMap((p) => { const [feature, choice] = p.split(':'); const it = content.feature(feature!); return it.text && it.text !== base.text ? [{ name: `${it.name}${choice ? ` (${choice})` : ''}`, text: it.text }] : [] })
  const result = compare && changesFor(compare.state, compare.who, item, id)
  const name = compare && compare.state.creatures[compare.who]!.name
  return (
    <ItemFacts art={artOf(item.base, content)} aura={auraOf(item)} sign={signOf(item.base, content)} quality={qualityOf(item, content)} name={nameOfItem(item)} line={[lineOf(base), item.masterwork && !item.enhancement ? 'masterwork' : ''].filter(Boolean).join(', ')} text={base.text} facts={[...factsOf(base, item.charges), ...facts]} magic={magic}>
      {result && <Changes title={result.worn ? `${name} without it` : `If ${name} wears it`} changes={result.changes.map((d) => ({ name: d.name, was: d.was.text, now: d.text, better: d.better }))} none="No number changes." />}
      {children}
    </ItemFacts>
  )
}

// ---- dragging ----

/** Every window that takes items puts a name on its places with `data-item-place` and says in `desk.itemPlaces` what may land there. */
const carriers = new WeakMap<Desk, Carrier<Held, string>>()
export function takeItem(desk: Desk, event: PointerEvent, held: Held): void {
  let carrier = carriers.get(desk)
  if (!carrier) {
    const made: Carrier<Held, string> = new Carrier(() => desk.hold(made.load?.thing ?? null), (element) => element?.closest<HTMLElement>('[data-item-place]')?.dataset['itemPlace'] ?? null)
    carriers.set(desk, (carrier = made))
  }
  carrier.press(event, held, held.from, (to, load) => desk.putDown(load.thing, to))
}
/** The item that follows the mouse. */
export function HeldItem({ desk }: { desk: Desk }) {
  const ref = useRef<HTMLDivElement>(null)
  const { held } = desk
  useEffect(() => {
    const move = (e: globalThis.PointerEvent) => { if (ref.current) { ref.current.style.transform = `translate(${toUi(e.clientX) - 31}px, ${toUi(e.clientY) - 31}px)`; ref.current.style.opacity = '1' } }
    addEventListener('pointermove', move)
    return () => removeEventListener('pointermove', move)
  }, [])
  return held && <div ref={ref} className="ui-item-ghost"><ItemIcon art={artOf(held.item.base, content)} aura={auraOf(held.item)} sign={signOf(held.item.base, content)} /></div>
}
