// What clothes make of people: the numbers that things change, and trying something on before putting it on.
// The rules do it on a copy, so nothing has to be listed here when a new ring or belt comes along.
import { change, equip, giveItem, look, mainWeapon, parseDice, profile, slotsFor, spellbooks, unequip, type Content, type GameState, type ItemSpec, type Slot, type World } from '@fukuro/rules'

export interface Measure {
  key: string
  name: string
  /** For comparing. */
  value: number
  text: string
  /** More is worse, such as the chance that a spell fails. */
  low?: boolean
}
export interface Difference extends Measure { was: Measure; better: boolean }

const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)
/** The numbers of a creature that depend on what it wears. */
export function measures(state: GameState, content: Content, id: string): Measure[] {
  return look(state, content, (w) => {
    const list: Measure[] = []
    const add = (key: string, name: string, value: number, text = String(value), low = false) => void list.push({ key, name, value, text, ...(low ? { low } : {}) })
    const bonus = (key: string, name: string, value: number) => add(key, name, value, signed(value))
    const weapon = profile(w, id, mainWeapon(w, id))
    const query = { tags: weapon.tags, weapon: weapon.ref, ability: weapon.ability, strength: weapon.strength }
    const damage = w.stat(id, 'damage.weapon', query).total
    const { count, sides, bonus: fixed } = parseDice(weapon.dice)
    add('ac', 'Armor class', w.stat(id, 'ac').total)
    bonus('attack', 'Attack', w.stat(id, 'attack', query).total)
    add('damage', 'Damage', (count * (sides + 1)) / 2 + fixed + damage, `${weapon.dice}${damage ? signed(damage) : ''}`)
    bonus('save.fort', 'Fortitude', w.stat(id, 'save.fort').total)
    bonus('save.ref', 'Reflex', w.stat(id, 'save.ref').total)
    bonus('save.will', 'Will', w.stat(id, 'save.will').total)
    add('touch', 'Touch', w.stat(id, 'ac', { tags: ['touch'] }).total)
    add('flat', 'Flat-footed', w.stat(id, 'ac', { tags: ['flat-footed'] }).total)
    add('hp', 'Hit points', w.stat(id, 'hp').total)
    add('speed', 'Speed', w.stat(id, 'speed').total, `${w.stat(id, 'speed').total} ft`)
    bonus('initiative', 'Initiative', w.stat(id, 'initiative').total)
    if (weapon.ranged) add('range', 'Range', weapon.range, `${weapon.range} ft`)
    for (const [ability, name] of [['str', 'Strength'], ['dex', 'Dexterity'], ['con', 'Constitution'], ['int', 'Intelligence'], ['wis', 'Wisdom'], ['cha', 'Charisma']] as const) if (w.creature(id).scores[ability] !== null) add(`score.${ability}`, name, w.stat(id, `score.${ability}`).total)
    const book = spellbooks(w, id).find((b) => b.casting.arcane && w.rule(id, 'spell-failure', { tags: [b.id, b.list] }))
    if (book) {
      const chance = w.worn(id).reduce((sum, item) => sum + (content.item(item.base).armor?.spellFailure ?? 0), 0)
      add('spell-failure', 'Spells fail', chance, `${chance}%`, true)
    }
    return list
  })
}
/** Only what has changed. */
export function differences(before: Measure[], after: Measure[]): Difference[] {
  return after.flatMap((now) => {
    const was = before.find((m) => m.key === now.key)
    return was && was.text !== now.text ? [{ ...now, was, better: now.low ? now.value < was.value : now.value > was.value }] : []
  })
}

/** Where a thing goes if nobody says it: an empty place first. */
export function placeFor(w: World, id: string, item: string): Slot | null {
  const slots = slotsFor(w, item)
  const taken = new Set(w.worn(id).filter((i) => i.id !== item).map((i) => (i.where.at === 'worn' ? i.where.slot : null)))
  // The second hand is not for a second weapon unless somebody says so.
  if (slots[0] === 'main-hand') return slots[0]
  return slots.find((slot) => !taken.has(slot)) ?? slots[0] ?? null
}
export type Garment = { item: string } | { spec: ItemSpec }
/** The world as it would be with this on. Works for things that nobody owns yet, such as the goods of a merchant. Null if it can't be worn. */
export function tryOn(state: GameState, content: Content, id: string, thing: Garment, slot?: Slot): { state: GameState; slot: Slot } | null {
  if ('item' in thing && !state.items[thing.item]) return null
  const { state: after, result } = change(state, content, (w) => {
    const item = 'item' in thing ? thing.item : giveItem(w, id, thing.spec)
    if (!('item' in thing)) unequip(w, item)
    const place = slot ?? placeFor(w, id, item)
    if (!place || !slotsFor(w, item).includes(place)) return null
    equip(w, id, item, place)
    return place
  })
  return result ? { state: after, slot: result } : null
}
/** The world as it would be without it. */
export const without = (state: GameState, content: Content, item: string): GameState => change(state, content, (w) => unequip(w, item)).state
/** What everybody of the party has on, weapons in their hands included. */
export const wornByParty = (state: GameState): Record<string, string[]> =>
  Object.fromEntries(state.party.map(({ creature }) => [creature, Object.values(state.items).filter((i) => i.where.at === 'worn' && i.where.creature === creature).map((i) => i.base)]))
/** Who has something on that they did not have on before, and who has it no longer. Off comes first. Whoever was not there before has changed nothing. */
export function changedClothes(before: Record<string, readonly string[]>, now: Record<string, readonly string[]>): { type: 'puts-on' | 'takes-off'; creature: string; item: string }[] {
  const only = (these: readonly string[], those: readonly string[]) => [...new Set(these)].filter((item) => !those.includes(item))
  return Object.entries(now).flatMap(([creature, on]) => {
    const was = before[creature]
    return was ? [...only(was, on).map((item) => ({ type: 'takes-off' as const, creature, item })), ...only(on, was).map((item) => ({ type: 'puts-on' as const, creature, item }))] : []
  })
}
