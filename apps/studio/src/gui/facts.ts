// An ability in words, for the card beside a slot and for the pages of the book.
import type { Ability } from '@fukuro/crpg'
import type { FactSheet } from '@fukuro/game'
import { chargesOf, deviceOf, look, profile, spellbooks, type Content, type Cost, type GameState } from '@fukuro/rules'
import { signed } from '@fukuro/ui'
import { actionFacts } from './action-facts.ts'
import { markOf, symbolOf } from '../game/symbols.ts'

export const COST: Record<Cost, string> = { free: 'Free', swift: 'Swift action', immediate: 'Immediate action', move: 'Move action', standard: 'Standard action', 'full-round': 'Whole turn', '1-round': 'A full round' }
const SAVES = { fort: 'Fortitude', ref: 'Reflex', will: 'Will' }
const EFFECTS = { negates: 'negates', half: 'for half', partial: 'partly' }

function facts(ability: Ability, state: GameState, content: Content, id: string): [string, string][] {
  const list: [string, string][] = []
  if (ability.weapon) {
    const weapon = ability.weapon
    look(state, content, (w) => {
      const p = profile(w, id, weapon, { thrown: ability.shortcut.kind === 'attack' && ability.shortcut.thrown })
      const query = { tags: p.tags, weapon: p.ref, ability: p.ability, strength: p.strength }
      const damage = w.stat(id, 'damage.weapon', query).total
      list.push(['Attack', signed(w.stat(id, 'attack', query).total)], ['Damage', `${p.dice}${damage ? ` ${signed(damage)}` : ''}, ×${p.crit[1]}`])
    })
  }
  const action = ability.action && content.has(ability.action) ? content.action(ability.action) : null
  const device = ability.shortcut.kind === 'device' && ability.item ? look(state, content, (w) => ({ ...deviceOf(w, ability.item!)!, charges: content.item(state.items[ability.item!]!.base).charges === undefined ? null : chargesOf(w, ability.item!) })) : null
  const dc = ability.spell?.dc ?? device?.dc
  if (action?.save && dc !== undefined) list.push([action.save.harmless ? 'Save (harmless)' : 'Save', `${SAVES[action.save.type]} ${dc} ${EFFECTS[action.save.effect]}`])
  if (action?.attack) list.push(['Aim', 'Touch attack'])
  if (action) {
    const casterLevel = device?.casterLevel ?? look(state, content, (w) => spellbooks(w, id).find((b) => b.id === ability.spell?.book)?.casterLevel ?? w.stat(id, 'level').total)
    list.push(...look(state, content, (w) => actionFacts(w, action, id, casterLevel)))
  }
  if (ability.range > 0) list.push(['Range', `${ability.range} feet`])
  if (device) list.push(['Caster level', String(device.casterLevel)])
  if (typeof ability.chance === 'number') list.push(['Makes it work', `${ability.chance}%`])
  if (ability.left !== null) list.push([typeof device?.charges === 'number' ? 'Charges' : 'Left', String(ability.left)])
  if (ability.spell && ability.spell.failure > 0) list.push(['Fails in this armor', `${ability.spell.failure}%`])
  return list
}
/** What there is to say about an ability, for pages and cards. */
export function sheetOfAbility(ability: Ability, state: GameState, content: Content, id: string): FactSheet {
  const line = [ability.spell ? `${ability.spell.level === 0 ? 'Cantrip' : `Level ${ability.spell.level}`}` : '', COST[ability.cost]].filter(Boolean).join(', ')
  return { ...symbolOf(ability, state, content), name: ability.name, line, cost: markOf(ability.cost), text: ability.text, facts: facts(ability, state, content, id).map(([name, value]) => ({ name, value })), problem: ability.problem ?? ability.nobody }
}
