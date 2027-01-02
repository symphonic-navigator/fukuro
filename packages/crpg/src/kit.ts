// Everything a creature can do, as one list with one form, for skill bars, books and whoever else wants to offer it.
import { actionBy, attacksFully, currentActor, energyOf, isHarmful, look, mainWeapon, needsSquares, newTurn, onlyInFight, optionsFor, READIED_ATTACK, reactionsOf, type Action, type AimedOption, type Content, type Cost, type Encounter, type GameState } from '@fukuro/rules'
import { z } from 'zod'

// `step` is only in old saves. One square and nothing else is that step by itself.
const MANEUVERS = ['charge', 'step', 'withdraw', 'trip', 'disarm', 'bull-rush', 'delay', 'crawl'] as const
const ORDERS = ['total-defense', 'enemy-approaches', 'enemy-casts', 'enemy-attacks', 'search', 'escape', 'escape-all', 'cast-defensively', 'little-blessings', 'stand-up'] as const
/** Something that can lie in a slot. It names no single thing of the game, so it stays good when a weapon changes hands or a potion is gone. */
export const ShortcutSchema = z.discriminatedUnion('kind', [
  /** `hand` is the slot of the weapon, or a natural or unarmed attack. */
  z.strictObject({ kind: z.literal('attack'), hand: z.string(), thrown: z.boolean() }),
  z.strictObject({ kind: z.literal('full-attack'), style: z.array(z.string()) }),
  z.strictObject({ kind: z.enum(MANEUVERS) }),
  z.strictObject({ kind: z.literal('order'), order: z.enum(ORDERS) }),
  z.strictObject({ kind: z.literal('ready'), reaction: z.string() }),
  z.strictObject({ kind: z.literal('spell'), book: z.string(), spell: z.string(), level: z.number().int() }),
  z.strictObject({ kind: z.literal('action'), action: z.string() }),
  z.strictObject({ kind: z.literal('potion'), base: z.string() }),
  /** Something that is aimed, such as a scroll or a wand. */
  z.strictObject({ kind: z.literal('device'), base: z.string() }),
])
export type Shortcut = z.infer<typeof ShortcutSchema>
export const keyOf = (s: Shortcut): string => JSON.stringify(Object.entries(s).sort(([a], [b]) => (a < b ? -1 : 1)))

export const STAND_UP: Shortcut = { kind: 'order', order: 'stand-up' }
/** They lie on the ground in a fight and could get up, now or later. Then the bar of the ground takes the place of both rows. */
export const liesDown = (kit: readonly Ability[]): boolean => kit.some((a) => a.shortcut.kind === 'order' && a.shortcut.order === 'stand-up')

export type Group = 'attack' | 'maneuver' | 'tactic' | 'ability' | 'stance' | 'spell' | 'potion' | 'device'
export interface Ability {
  key: string
  shortcut: Shortcut
  group: Group
  name: string
  text: string
  cost: Cost
  /** Uses left; null where nobody counts. */
  left: number | null
  /** Why not now. Without a turn: why not at the beginning of the next one. Without a fight: why not on the road. */
  problem: string | null
  /** It could be used, but there is nobody for it right now, and why. */
  nobody: string | null
  /** For stances: on or off. */
  on: boolean | null
  /** It stays on until it is switched off, and not only for this round. */
  locked?: boolean
  /** In feet, 0 where it doesn't matter. */
  range: number
  /** The definition of the spell or action behind it. */
  action: string | null
  /** The weapon in question, as the rules name it. */
  weapon: string | null
  /** In percent, if a check has to make it work first, as with a scroll that is too difficult. */
  chance?: number | null
  /** The item in question: for a potion the next one to drink, for scrolls and wands the one closest to its end. */
  item: string | null
  spell: { book: string; level: number; dc: number; failure: number } | null
  /** For actions: the kind of the feature they come from, such as "class-feature" or "condition". Null: everybody can do it, or somebody else is the reason. */
  origin?: string | null
  /** What whoever casts it makes of its energy, such as fire out of frost. */
  energy?: string
}
/** It is a light. That one moves from one to the next, and gives away whoever carries it. */
export const shines = (action: Action, content: Content): boolean => action.apply.some(({ feature }) => content.feature(feature).rules.some((r) => r.rule === 'sheds-light'))
/** A small spell that helps, without an end: what "All little blessings" casts one after the other. A light is none. */
export const isBlessing = (ability: Ability, content: Content): boolean => {
  if (ability.shortcut.kind !== 'spell' || ability.shortcut.level !== 0) return false
  const action = content.action(ability.shortcut.spell)
  return !isHarmful(action) && !needsSquares(action) && action.apply.length > 0 && !shines(action, content)
}

/** It makes somebody better at skills, and at nothing else: of no use in a fight. */
export const helpsSkillsAlone = (action: Action, content: Content): boolean => {
  const all = action.apply.flatMap(({ feature }) => content.feature(feature).modifiers)
  return all.length > 0 && all.every(({ stat }) => stat.startsWith('skill.'))
}

const nobody = (list: { problem: string | null }[]): string | null => (list.some((t) => t.problem === null) ? null : list.length === 0 ? 'nobody there' : 'nobody in reach of it from here')

/** Somebody by themselves in an empty field, at the beginning of a turn. */
const alone = (id: string): Encounter => ({
  map: { width: 9, height: 9, walls: [], obstacles: [], difficult: [] }, positions: { [id]: { x: 4, y: 4, layer: 0 } }, order: [{ creature: id, initiative: 0 }], current: -1, round: 1, surprise: false, unaware: [], acted: [id], turns: {}, opportunities: {}, ready: {},
  delaying: [], waiting: [], casting: {}, finished: [], fixtures: {}, coming: [], goOn: false, ended: [], winner: null, outcome: null, enmity: [], truces: [], gone: [], recognised: [], place: null, first: null, partyCanDie: true,
})
/** It is done with the weapon in hand, or with bare hands, to one enemy: an attack, a charge, a trip, a blow that goes on to the next. On the road the first one begins a fight. */
export function isBlow({ shortcut, action }: Pick<Ability, 'shortcut' | 'action'>, content: Content): boolean {
  if (action === null) return ['attack', 'full-attack', 'charge', 'trip', 'disarm', 'bull-rush'].includes(shortcut.kind)
  const definition = content.action(action)
  return definition.target.range === 'weapon' && isHarmful(definition)
}
/** Between fights one can strike somebody or cast something that harms, which begins one, aim at the ground, and do what is meant for oneself or for friends. */
function onTheRoad(ability: Ability, content: Content): string | null {
  const { action, problem } = ability
  if (isBlow(ability, content)) return problem
  if (action === null) return 'only in a fight'
  const definition = content.action(action)
  return needsSquares(definition) ? problem : (onlyInFight(definition) ?? problem)
}
export function kit(state: GameState, content: Content, id: string): Ability[] {
  // On the road: what a fight could begin with, and of each thing whether it is of use there too.
  if (!state.encounter) {
    if (!state.creatures[id]) return []
    const all = kit({ ...state, encounter: alone(id) }, content, id).map((a) => ({ ...a, problem: onTheRoad(a, content), nobody: null }))
    const small = all.filter((a) => isBlessing(a, content))
    if (small.length < 2) return all
    // Nobody counts the seconds here. In a fight each of them takes a turn.
    const shortcut: Shortcut = { kind: 'order', order: 'little-blessings' }
    return [...all, { ...small[0]!, key: keyOf(shortcut), shortcut, group: 'ability', name: 'All little blessings', text: `${small.map((a) => a.name).join(', ')}: one after the other, all on the same one.`, spell: null }]
  }
  const { encounter } = state
  if ( !state.creatures[id] || state.creatures[id].dead || !encounter.positions[id]) return []
  // Turns that have ended leave nothing behind that says what the next one brings.
  const running = currentActor(encounter) === id || encounter.waiting.includes(id) || encounter.ended.includes(id)
  const seen = running ? state : { ...state, encounter: { ...encounter, turns: { ...encounter.turns, [id]: look(state, content, (w) => newTurn(w, id, encounter.surprise)) } } }
  const { o, waits, origins, main, fully } = look(seen, content, (w) => ({ o: optionsFor(w, id), main: mainWeapon(w, id), fully: attacksFully(w, id), origins: new Map(w.actives(id).flatMap(({ feature }) => feature.actions.map((action): [string, string] => [action, feature.kind]))), waits: reactionsOf(w, id).filter((r) => r.cost === 'readied' && r.id !== READIED_ATTACK) }))
  const abilities: Ability[] = []
  const add = (group: Group, shortcut: Shortcut, name: string, text: string, cost: Cost, problem: string | null, more: Partial<Ability> = {}) =>
    abilities.push({ key: keyOf(shortcut), shortcut, group, name, text, cost, problem, nobody: null, left: null, on: null, range: 0, action: null, weapon: null, item: null, spell: null, ...more })
  const aimed = (a: AimedOption): Partial<Ability> => ({ left: a.uses, on: a.toggled, ...(a.locked ? { locked: true } : {}), range: a.range, action: a.id })

  const slots = o.fullAttack.slots.length
  // Whoever takes the same weapon or style again in the middle of a full attack means the next attack of it, and with the weapon they began with also the one of the other hand.
  const goesOn = o.fullAttack.running && o.fullAttack.problem === null
  for (const a of o.attacks) {
    const next = goesOn && !a.thrown && (a.weapon === main || o.fullAttack.slots.some((s) => s.weapon === a.weapon))
    const where = state.items[a.weapon]?.where
    const hand = where?.at === 'worn' ? where.slot : a.weapon
    add('attack', { kind: 'attack', hand, thrown: a.thrown }, a.thrown ? `Throw ${a.name}` : a.name, a.thrown ? 'One throw. The weapon lies where it lands.' : [next ? `Goes on with the full attack (${slots} left).` : fully && main === a.weapon && !a.thrown && slots > 1 ? `All ${slots} attacks if the whole turn is still there, otherwise one.` : 'One attack.', ...a.instead.map((it) => `Against ${it.against.join(', ')}: ${it.name}.`)].join(' '), next ? 'full-round' : 'standard', next ? null : a.problem, { weapon: a.weapon })
  }
  if (o.fullAttack.running || slots > 1) add('attack', { kind: 'full-attack', style: [] }, o.fullAttack.running ? `Next attack (${slots} left)` : 'Full attack', o.fullAttack.running ? 'Goes on with the full attack.' : `All ${slots} attacks, for the whole turn.`, 'full-round', o.fullAttack.problem)
  // Both hands have a switch. The button is for a game that takes the switch away.
  const styles = o.styles.filter((s) => s.id !== 'two-weapon' || !o.actions.some((a) => a.id === 'action.two-weapons'))
  for (const s of styles) add('attack', { kind: 'full-attack', style: [s.id] }, s.name, goesOn ? `Goes on with the full attack (${slots} left).` : 'A full attack in this style, for the whole turn.', 'full-round', o.fullAttack.problem)
  const { turn } = o
  const whole = turn.standard >= 1 && turn.move >= 1 && !turn.moved && !turn.stepped
  // Only there while they lie on the ground: the bar of the ground begins with them.
  if (o.lies) {
    add('maneuver', STAND_UP, 'Stand up', o.standUpCost === 'free' ? 'Get up from the ground. It costs them nothing.' : 'Get up from the ground. Whoever stands next to you may strike first.', o.standUpCost, o.standUp)
    add('maneuver', { kind: 'crawl' }, 'Crawl', 'Five feet over the ground, without getting up. Whoever stands next to you may strike.', 'move', turn.move + turn.standard < 1 ? 'no move action left' : o.moves.length > 0 ? null : 'cannot move from here')
  }
  add('maneuver', { kind: 'charge' }, 'Charge', `Run 10 to ${o.chargeFeet} feet in a straight line and strike: +2 to hit, −2 to AC.${o.chargeCost === 'standard' ? ' With only one action no further than your speed.' : ''}`, o.chargeCost, o.hurdles.charge, { nobody: nobody(o.charge) })
  add('maneuver', { kind: 'withdraw' }, 'Withdraw', 'Leave a fight at twice your speed. The first square does not provoke.', 'full-round', whole && o.moves.length > 0 ? null : 'needs a whole turn')
  add('maneuver', { kind: 'trip' }, 'Trip', 'Bring an enemy to the ground, instead of an attack.', 'standard', o.hurdles.trip, { nobody: nobody(o.trip) })
  add('maneuver', { kind: 'disarm' }, 'Disarm', 'Strike the weapon from an enemy\'s hand, instead of an attack.', 'standard', o.hurdles.disarm, { nobody: nobody(o.disarm) })
  add('maneuver', { kind: 'bull-rush' }, 'Bull rush', 'Push an enemy straight back: 5 feet, or more if it goes well. Over an edge they fall. Too far to walk up to: as the end of a charge, with +2.', 'standard', o.hurdles['bull-rush'], { nobody: nobody(o['bull-rush']) })
  add('tactic', { kind: 'order', order: 'total-defense' }, 'Total defense', 'Only defend: +4 to AC until your next turn.', 'standard', o.totalDefense)
  add('tactic', { kind: 'order', order: 'enemy-approaches' }, 'Strike who comes close', 'Wait with an attack until an enemy comes into reach. Ends the turn.', 'standard', o.totalDefense)
  add('tactic', { kind: 'order', order: 'enemy-casts' }, 'Strike who casts', 'Wait with an attack until an enemy in reach casts a spell. Ends the turn.', 'standard', o.totalDefense)
  add('tactic', { kind: 'order', order: 'enemy-attacks' }, 'Strike who attacks', 'Wait with an attack until an enemy in reach attacks. Ends the turn.', 'standard', o.totalDefense)
  // What the rulebook wants readied, such as a counterspell.
  for (const r of waits) add('tactic', { kind: 'ready', reaction: r.id }, `Wait: ${r.name}`, `${r.text} Ends the turn.`, 'standard', o.totalDefense)
  add('tactic', { kind: 'order', order: 'escape' }, 'Leave the fight', 'Get away, and stay out of it until it is over. No enemy may be near.', 'free', o.escape)
  add('tactic', { kind: 'order', order: 'escape-all' }, 'Flee together', 'Everybody who still stands gets away, and the fight is over. Those who lie on the ground are carried off with an injury.', 'free', o.escapeAll)
  add('tactic', { kind: 'order', order: 'search' }, 'Search', 'Look for hidden things within 10 feet.', 'move', o.search)
  const later = delayTargets(state)
  add('tactic', { kind: 'delay' }, 'Act later', 'Choose someone who acts later this round. From now on you act right after them.', 'free', turn.standard >= 1 && !turn.moved && !turn.stepped ? (later.length > 0 || !running ? null : 'nobody acts later this round') : 'has already acted')
  for (const a of o.actions) add(a.toggled === null ? 'ability' : 'stance', { kind: 'action', action: a.id }, a.name, a.text, a.cost, a.problem, { ...aimed(a), origin: origins.get(a.id) ?? null })
  if (o.spells.length > 0) add('stance', { kind: 'order', order: 'cast-defensively' }, 'Cast Defensively', 'Spells allow no attacks of opportunity, but each needs a concentration check.', 'free', null, { on: false })
  const turned = (id: string) => look(state, content, (w) => (actionBy(w, o.actor, id) === content.action(id) ? {} : { energy: energyOf(w, o.actor) }))
  for (const s of o.spells) {
    add('spell', { kind: 'spell', book: s.book, spell: s.spell, level: s.level }, s.name, s.text, s.cost, s.problem, {
      ...aimed(s), ...turned(s.spell), left: Number.isFinite(s.left) ? s.left : null, spell: { book: s.book, level: s.level, dc: s.dc, failure: s.failure },
    })
  }
  for (const base of new Set(o.potions.map((p) => state.items[p.item]!.base))) {
    const same = o.potions.filter((p) => state.items[p.item]!.base === base)
    add('potion', { kind: 'potion', base }, content.item(base).name, content.item(base).text ?? 'Drink it.', 'standard', same[0]!.problem, { left: same.length, item: same[0]!.item, action: same[0]!.action })
  }
  for (const d of o.devices) {
    add('device', { kind: 'device', base: d.base }, d.name, content.item(d.base).text ?? d.text, d.cost, d.problem, { ...aimed(d), on: null, left: d.charges ?? d.held, item: d.item, chance: d.chance })
  }
  return abilities
}
/** Whom the acting creature can act after, this round. */
export function delayTargets({ encounter, creatures }: GameState): string[] {
  return encounter ? encounter.order.slice(encounter.current + 1).map((e) => e.creature).filter((id) => creatures[id] && !creatures[id].dead) : []
}
