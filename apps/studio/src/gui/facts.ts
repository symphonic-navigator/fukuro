// An ability in words, for the card beside a slot and for the pages of the book.
import { featsFor, kindOfWeapon, type Ability } from '@fukuro/crpg'
import type { FactSheet } from '@fukuro/game'
import { actionDc, chargesOf, deviceOf, look, paidByRound, profile, spellbooks, type Content, type Cost, type GameState } from '@fukuro/rules'
import { signed } from '@fukuro/ui'
import { actionFacts } from './action-facts.ts'
import { markOf, symbolOf } from '../game/symbols.ts'

export const COST: Record<Cost, string> = { free: 'Free', swift: 'Swift action', immediate: 'Immediate action', move: 'Move action', standard: 'Standard action', 'full-round': 'Whole turn', '1-round': 'A full round' }
const SAVES = { fort: 'Fortitude', ref: 'Reflex', will: 'Will' }
const NOT_FOR_DRINKS = new Set(['Kind', 'To hit', 'Rolled'])
const SAVED = /^(Fortitude|Reflex|Will) (negates|for half|for less|partly)$/
const EFFECTS = { negates: 'negates', half: 'for half', partial: 'partly' }

function facts(ability: Ability, state: GameState, content: Content, id: string): [string, string][] {
  const list: [string, string][] = []
  if (ability.weapon) {
    const weapon = ability.weapon
    const item = state.items[weapon]
    const kind = item && kindOfWeapon(content, { item: item.base, ...(item.name ? { name: item.name } : {}) })
    if (kind) list.push(['Kind of weapon', kind])
    look(state, content, (w) => {
      const p = profile(w, id, weapon, { thrown: ability.shortcut.kind === 'attack' && ability.shortcut.thrown })
      const query = { tags: p.tags, weapon: p.ref, ability: p.ability, strength: p.strength }
      const damage = w.stat(id, 'damage.weapon', query).total
      list.push(['Attack', signed(w.stat(id, 'attack', query).total)], ['Damage', `${p.dice}${damage ? ` ${signed(damage)}` : ''}, ×${p.crit[1]}`])
    })
    const feats = item ? featsFor(state, content, id, item.base) : []
    if (feats.length > 0) list.push(['Feats for it', feats.map((it) => it.name).join(', ')])
  }
  const action = ability.action && content.has(ability.action) ? content.action(ability.action) : null
  const device = ability.shortcut.kind === 'device' && ability.item ? look(state, content, (w) => ({ ...deviceOf(w, ability.item!)!, charges: content.item(state.items[ability.item!]!.base).charges === undefined ? null : chargesOf(w, ability.item!) })) : null
  // A potion is as strong as whoever made it. Whoever drinks it reaches nobody else and resists nothing.
  const drunk = ability.shortcut.kind === 'potion' ? content.item(ability.shortcut.base).useLevel ?? 1 : null
  // An ability that is no spell knows its own.
  const dc = ability.spell?.dc ?? device?.dc ?? (action?.save ? look(state, content, (w) => actionDc(w, id, action)) : undefined)
  if (action?.save && dc !== undefined && drunk === null) list.push([action.save.harmless ? 'Save (harmless)' : 'Save', `${SAVES[action.save.type]} ${dc} ${EFFECTS[action.save.effect]}`])
  if (action) {
    const casterLevel = drunk ?? device?.casterLevel ?? look(state, content, (w) => spellbooks(w, id).find((b) => b.id === ability.spell?.book)?.casterLevel ?? w.stat(id, 'level').total)
    // Where a script asks for the save, its difficulty is still that of the spell.
    list.push(...look(state, content, (w) => actionFacts(w, action, id, casterLevel)).map(([name, value]): [string, string] => [name, name === 'Rolled' && !action.save && dc !== undefined && SAVED.test(value) ? `${value}, DC ${dc}` : value]).filter(([name]) => drunk === null || !NOT_FOR_DRINKS.has(name)))
  }
  if (ability.range > 0) list.push(['Range', `${ability.range} feet`])
  if (device) list.push(['Caster level', String(device.casterLevel)])
  if (typeof ability.chance === 'number') list.push(['Makes it work', `${ability.chance}%`])
  if (ability.left !== null) list.push([typeof device?.charges === 'number' ? 'Charges' : action && paidByRound(action) ? 'Rounds left' : 'Left', String(ability.left)])
  if (ability.spell && ability.spell.failure > 0) list.push(['Fails in this armor', `${ability.spell.failure}%`])
  return list
}
/** What it costs, in words. Some take more than one round. */
function costOf({ cost, action }: Ability, content: Content): string {
  const rounds = action !== null && content.has(action) ? content.action(action).rounds : undefined
  return rounds !== undefined && rounds > 1 ? `${rounds} full rounds` : COST[cost]
}
/** What a stance says about its end, for whoever wonders how long it goes on. */
export function untilWhen({ on, locked, action, cost }: Ability, content: Content, { road, pad, finger = false }: { road: boolean; pad: boolean; /** Holding only reads the card. */ finger?: boolean }): string {
  const pays = action !== null && content.has(action) && paidByRound(content.action(action)) ? ' Each round costs one.' : ''
  // Only what costs no action is there for a single round. Everything else goes on by itself.
  if (cost !== 'free') return `Goes on until you stop it.${pays}`
  const until = locked ? 'Locked: on until you switch it off.' : on ? `On until your next turn.${pad || finger ? '' : ' Hold to lock it.'}` : road ? 'Stays on until you switch it off.' : finger ? 'A switch. Tap: on for this round.' : 'A switch. Press: on for this round. Hold: on until you switch it off.'
  return until + pays
}
/** What there is to say about an ability, for pages and cards. */
export function sheetOfAbility(ability: Ability, state: GameState, content: Content, id: string): FactSheet {
  const line = [ability.spell ? `${ability.spell.level === 0 ? 'Cantrip' : `Level ${ability.spell.level}`}` : '', costOf(ability, content)].filter(Boolean).join(', ')
  return { ...symbolOf(ability, state, content), name: ability.name, line, cost: markOf(ability.cost), text: ability.text, facts: facts(ability, state, content, id).map(([name, value]) => ({ name, value })), problem: ability.problem ?? ability.nobody }
}
