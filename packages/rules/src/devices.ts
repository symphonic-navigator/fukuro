// Using items: potions, scrolls, wands and whatever else has something in it that can be let out.
import { aimProblem, begin, concentrate, costOf, perform, type Aim } from './actions.ts'
import { removeItem, spellbooks, spellLevelIn } from './build.ts'
import * as combat from './combat.ts'
import { madeAt } from './content.ts'
import { facesOf, goodFaces } from './faces.ts'
import type { Book } from './moments.ts'
import type { Action, Cost, Item } from './schema.ts'
import type { World } from './world.ts'

/** What an item does, and how strongly. */
export interface Device { definition: Item; action: Action; casterLevel: number; level: number; dc: number }
export function deviceOf(w: World, id: string): Device | null {
  const item = w.state.items[id]
  const definition = item && w.content.item(item.base)
  if (!definition?.use) return null
  const action = w.content.action(definition.use)
  const level = action.spell ? madeAt(action.spell, w.content.ofKind('class')) : 1
  // Made by somebody who was just good enough for it.
  return { definition, action, casterLevel: definition.useLevel ?? 1, level, dc: 10 + level + Math.floor(level / 2) }
}
/** How often it can still be used. */
export const chargesOf = (w: World, id: string): number => {
  const item = w.itemState(id)
  return item.charges ?? w.content.item(item.base).charges ?? 1
}
/** At least a standard action, and longer if the spell takes longer. A potion is always drunk in one. */
export function deviceCost(w: World, actor: string, { definition, action }: Device): Cost {
  const cost = definition.aims ? costOf(w, actor, action) : 'standard'
  return cost === 'full-round' || cost === '1-round' ? cost : 'standard'
}

/** What somebody has to roll before a thing obeys them. */
export interface Hurdle { kind: 'skill' | 'level'; skill: string | null; dc: number; /** In percent. */ chance: number }
const reading = (w: World, actor: string, { action }: Device): Book | null =>
  spellbooks(w, actor).filter((book) => action.spell !== undefined && spellLevelIn(w, book, action.id) !== null).sort((a, b) => b.casterLevel - a.casterLevel)[0] ?? null
const percent = (dc: number, bonus: number): number => goodFaces(facesOf({ goal: dc, bonus, one: false, twenty: false })) * 5
export function hurdleOf(w: World, actor: string, device: Device): Hurdle | null {
  const { reader } = device.definition
  if (!reader) return null
  const book = reading(w, actor, device)
  if (!book) {
    const skill = w.content.skill(reader.skill ?? '')?.id ?? null
    return { kind: 'skill', skill, dc: reader.dc, chance: skill === null || w.skillProblem(actor, skill, reader.dc) ? 0 : percent(reader.dc, w.stat(actor, skill).total) }
  }
  const dc = device.casterLevel + 1
  return reader.level && book.casterLevel < device.casterLevel ? { kind: 'level', skill: null, dc, chance: percent(dc, book.casterLevel) } : null
}
/** Why somebody can do nothing with it at all, or null. */
export function deviceProblem(w: World, actor: string, device: Device): string | null {
  const { reader } = device.definition
  if (!reader) return null
  if (!w.rule(actor, 'can-cast')) return 'cannot cast now'
  if (reading(w, actor, device)) return null
  if (reader.skill === undefined || !w.content.skill(reader.skill)) return 'does not have this spell on a list'
  const problem = w.skillProblem(actor, reader.skill, reader.dc)
  return problem === null ? null : `does not have this spell on a list, and ${problem}`
}
export const deviceAimProblem = (w: World, actor: string, { action, casterLevel }: Device, aim: Aim): string | null => aimProblem(w, { actor, action, casterLevel }, aim)

function overcomes(w: World, actor: string, device: Device): boolean {
  const hurdle = hurdleOf(w, actor, device)
  if (!hurdle) return true
  if (hurdle.kind === 'skill') return w.skillCheck(actor, hurdle.skill!, hurdle.dc, { tags: ['item'] }).success
  const bonus = reading(w, actor, device)!.casterLevel
  const roll = w.d20(actor, 'caster level', ['item'])
  const total = roll.natural + roll.bonus + bonus
  const success = total >= hurdle.dc
  w.log({ type: 'check', actor, check: 'caster-level', natural: roll.natural, bonus: bonus + roll.bonus, total, dc: hurdle.dc, success, parts: [{ value: bonus, type: 'untyped', label: 'caster level', source: 'level', counts: true }], faces: facesOf({ goal: hurdle.dc, bonus: bonus + roll.bonus, one: false, twenty: false }) })
  return success
}
/** Once less. With the last time the thing is gone. */
export function spendCharge(w: World, actor: string, id: string): void {
  const item = w.itemState(id)
  const definition = w.content.item(item.base)
  const left = chargesOf(w, id) - 1
  w.log({ type: 'item', item: id, creature: actor, change: left > 0 ? 'used' : 'used-up', name: item.name ?? definition.name, ...(definition.charges === undefined ? {} : { left }) })
  if (left > 0) item.charges = left
  else removeItem(w, id)
  w.touch()
}
/** Uses it, with the action paid. What does not obey is not used up. */
export function useDevice(w: World, actor: string, id: string, device: Device, aim: Aim): void {
  const { definition, action, casterLevel, level, dc } = device
  let lost = false
  if (definition.provokes) {
    const before = w.run.damageTaken[actor] ?? 0
    combat.provoke(w, actor, 'item')
    if (!w.isUp(actor)) return
    const hurt = (w.run.damageTaken[actor] ?? 0) - before
    // Reading a spell aloud is casting it: a blow can break it.
    if (definition.reader && hurt > 0) lost = !concentrate(w, actor, reading(w, actor, device), 10 + hurt + level, 'injured')
  }
  if (!w.rule(actor, 'can-act')) return
  const name = w.itemState(id).name ?? definition.name
  if (!lost && !overcomes(w, actor, device)) return w.log({ type: 'item', item: id, creature: actor, change: 'silent', name })
  spendCharge(w, actor, id)
  if (lost) return w.log({ type: 'note', who: actor, feature: action.id, text: 'is lost', data: {} })
  const meant = definition.aims ? aim : { targets: aim.targets ?? [actor], at: aim.at }
  if (w.state.encounter && deviceCost(w, actor, device) === '1-round') return begin(w, { type: 'use', actor, action: action.id, ...(meant.targets ? { targets: meant.targets } : {}), ...(meant.at ? { at: meant.at } : {}), power: { casterLevel, dc, level } }, action.rounds)
  perform(w, { actor, action, aim: meant, casterLevel, dc, tags: ['item'], level })
}
