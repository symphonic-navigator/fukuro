// Everything a creature can do, as one list with one form, for skill bars, books and whoever else wants to offer it.
import { currentActor, look, newTurn, onlyInFight, optionsFor, type AimedOption, type Content, type Cost, type Encounter, type GameState } from '@fukuro/rules'
import { z } from 'zod'

const MANEUVERS = ['charge', 'step', 'withdraw', 'trip', 'disarm', 'bull-rush', 'delay'] as const
const ORDERS = ['total-defense', 'enemy-approaches', 'enemy-casts', 'enemy-attacks', 'search', 'escape', 'escape-all'] as const
/** Something that can lie in a slot. It names no single thing of the game, so it stays good when a weapon changes hands or a potion is gone. */
export const ShortcutSchema = z.discriminatedUnion('kind', [
  /** `hand` is the slot of the weapon, or a natural or unarmed attack. */
  z.strictObject({ kind: z.literal('attack'), hand: z.string(), thrown: z.boolean() }),
  z.strictObject({ kind: z.literal('full-attack'), style: z.array(z.string()) }),
  z.strictObject({ kind: z.enum(MANEUVERS) }),
  z.strictObject({ kind: z.literal('order'), order: z.enum(ORDERS) }),
  z.strictObject({ kind: z.literal('spell'), book: z.string(), spell: z.string(), level: z.number().int() }),
  z.strictObject({ kind: z.literal('action'), action: z.string() }),
  z.strictObject({ kind: z.literal('potion'), base: z.string() }),
  /** Something that is aimed, such as a scroll or a wand. */
  z.strictObject({ kind: z.literal('device'), base: z.string() }),
])
export type Shortcut = z.infer<typeof ShortcutSchema>
export const keyOf = (s: Shortcut): string => JSON.stringify(Object.entries(s).sort(([a], [b]) => (a < b ? -1 : 1)))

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
  /** For stances: on or off. */
  on: boolean | null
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
}

const first = (list: { problem: string | null }[], otherwise: string): string | null => (list.some((t) => t.problem === null) ? null : (list[0]?.problem ?? otherwise))

/** Somebody by themselves in an empty field, at the beginning of a turn. */
const alone = (id: string): Encounter => ({
  map: { width: 9, height: 9, walls: [], obstacles: [], difficult: [] }, positions: { [id]: { x: 4, y: 4, layer: 0 } }, order: [{ creature: id, initiative: 0 }], current: -1, round: 1, surprise: false, unaware: [], acted: [id], turns: {}, opportunities: {}, ready: {},
  delaying: [], waiting: [], casting: {}, finished: [], fixtures: {}, coming: [], winner: null, outcome: null, enmity: [], truces: [], gone: [], first: null, partyCanDie: true,
})
/** Between fights one can attack somebody, which begins one, and do what is meant for oneself or for friends. */
const onTheRoad = ({ group, action, problem }: Ability, content: Content): string | null =>
  group === 'attack' && action === null ? problem : action === null ? 'only in a fight' : (onlyInFight(content.action(action)) ?? problem)
export function kit(state: GameState, content: Content, id: string): Ability[] {
  // On the road: what a fight could begin with, and of each thing whether it is of use there too.
  if (!state.encounter) return state.creatures[id] ? kit({ ...state, encounter: alone(id) }, content, id).map((a) => ({ ...a, problem: onTheRoad(a, content) })) : []
  const { encounter } = state
  if ( !state.creatures[id] || state.creatures[id].dead || !encounter.positions[id]) return []
  // Turns that have ended leave nothing behind that says what the next one brings.
  const running = currentActor(encounter) === id || encounter.waiting.includes(id)
  const seen = running ? state : { ...state, encounter: { ...encounter, turns: { ...encounter.turns, [id]: look(state, content, (w) => newTurn(w, id, encounter.surprise)) } } }
  const o = look(seen, content, (w) => optionsFor(w, id))
  const abilities: Ability[] = []
  const add = (group: Group, shortcut: Shortcut, name: string, text: string, cost: Cost, problem: string | null, more: Partial<Ability> = {}) =>
    abilities.push({ key: keyOf(shortcut), shortcut, group, name, text, cost, problem, left: null, on: null, range: 0, action: null, weapon: null, item: null, spell: null, ...more })
  const aimed = (a: AimedOption): Partial<Ability> => ({ left: a.uses, on: a.toggled, range: a.range, action: a.id })

  for (const a of o.attacks) {
    const where = state.items[a.weapon]?.where
    const hand = where?.at === 'worn' ? where.slot : a.weapon
    add('attack', { kind: 'attack', hand, thrown: a.thrown }, a.thrown ? `Throw ${a.name}` : a.name, a.thrown ? 'One throw. The weapon lies where it lands.' : 'One attack.', 'standard', a.problem, { weapon: a.weapon })
  }
  const slots = o.fullAttack.slots.length
  if (o.fullAttack.running || slots > 1) add('attack', { kind: 'full-attack', style: [] }, o.fullAttack.running ? `Next attack (${slots} left)` : 'Full attack', o.fullAttack.running ? 'Goes on with the full attack.' : `All ${slots} attacks, for the whole turn.`, 'full-round', o.fullAttack.problem)
  for (const s of o.styles) add('attack', { kind: 'full-attack', style: [s.id] }, s.name, 'A full attack in this style, for the whole turn.', 'full-round', o.fullAttack.running ? 'a full attack is running' : o.fullAttack.problem)
  const { turn } = o
  const whole = turn.standard >= 1 && turn.move >= 1 && !turn.moved && !turn.stepped
  add('maneuver', { kind: 'charge' }, 'Charge', 'Run at least 10 feet in a straight line and strike: +2 to hit, −2 to AC.', 'full-round', first(o.charge, 'nobody there'))
  add('maneuver', { kind: 'step' }, '5-foot step', 'One square without an attack of opportunity, if you do not move otherwise.', 'free', o.steps.length > 0 ? null : 'not now')
  add('maneuver', { kind: 'withdraw' }, 'Withdraw', 'Leave a fight at twice your speed. The first square does not provoke.', 'full-round', whole && o.moves.length > 0 ? null : 'needs a whole turn')
  add('maneuver', { kind: 'trip' }, 'Trip', 'Bring an enemy to the ground, instead of an attack.', 'standard', first(o.trip, 'nobody there'))
  add('maneuver', { kind: 'disarm' }, 'Disarm', 'Strike the weapon from an enemy\'s hand, instead of an attack.', 'standard', first(o.disarm, 'nobody there'))
  add('maneuver', { kind: 'bull-rush' }, 'Bull rush', 'Push an enemy straight back: 5 feet, or more if it goes well. Over an edge they fall.', 'standard', first(o['bull-rush'], 'nobody there'))
  add('tactic', { kind: 'order', order: 'total-defense' }, 'Total defense', 'Only defend: +4 to AC until your next turn.', 'standard', o.totalDefense)
  add('tactic', { kind: 'order', order: 'enemy-approaches' }, 'Strike who comes close', 'Wait with an attack until an enemy comes into reach. Ends the turn.', 'standard', o.totalDefense)
  add('tactic', { kind: 'order', order: 'enemy-casts' }, 'Strike who casts', 'Wait with an attack until an enemy in reach casts a spell. Ends the turn.', 'standard', o.totalDefense)
  add('tactic', { kind: 'order', order: 'enemy-attacks' }, 'Strike who attacks', 'Wait with an attack until an enemy in reach attacks. Ends the turn.', 'standard', o.totalDefense)
  add('tactic', { kind: 'order', order: 'escape' }, 'Leave the fight', 'Get away, and stay out of it until it is over. No enemy may be near.', 'free', o.escape)
  add('tactic', { kind: 'order', order: 'escape-all' }, 'Flee together', 'Everybody who still stands gets away, and the fight is over. Those who lie on the ground are carried off with an injury.', 'free', o.escapeAll)
  add('tactic', { kind: 'order', order: 'search' }, 'Search', 'Look for hidden things within 10 feet.', 'move', o.search)
  const later = delayTargets(state)
  add('tactic', { kind: 'delay' }, 'Act later', 'Choose someone who acts later this round. From now on you act right after them.', 'free', turn.standard >= 1 && !turn.moved && !turn.stepped ? (later.length > 0 || !running ? null : 'nobody acts later this round') : 'has already acted')
  for (const a of o.actions) add(a.toggled === null ? 'ability' : 'stance', { kind: 'action', action: a.id }, a.name, a.text, a.cost, a.problem, aimed(a))
  for (const s of o.spells) {
    add('spell', { kind: 'spell', book: s.book, spell: s.spell, level: s.level }, s.name, s.text, s.cost, s.problem, {
      ...aimed(s), left: Number.isFinite(s.left) ? s.left : null, spell: { book: s.book, level: s.level, dc: s.dc, failure: s.failure },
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

// ---- the bar ----

export const BAR_SIZE = 20
export type Bar = (Shortcut | null)[]
export const BarSchema = z.array(ShortcutSchema.nullable()).length(BAR_SIZE)

/** The first slots are the ones a thumb reaches in one flick: the wheel of a controller, and the large row of the bar. */
export const WHEEL_SIZE = 8
/** What a hero needs often comes first: how they strike, then the strongest spells, then what else is their own. The rest lies behind it. */
export function defaultBar(abilities: Ability[], size = BAR_SIZE): Bar {
  const of = (...groups: Group[]) => abilities.filter((a) => groups.includes(a.group))
  const named = (...kinds: Shortcut['kind'][]) => abilities.filter((a) => a.group === 'maneuver' && kinds.includes(a.shortcut.kind))
  const spells = [...of('spell')].sort((a, b) => b.spell!.level - a.spell!.level).filter((a, i, all) => all.findIndex((b) => b.action === a.action) === i)
  const attacks = of('attack')
  const own = [...of('ability'), ...of('stance').filter((a) => a.action !== 'action.fight-defensively')]
  const potions = of('potion')
  const devices = of('device').filter((a) => !a.chance)
  const near = named('charge', 'step')
  const rest = [...near, ...named('trip', 'withdraw', 'disarm', 'bull-rush'), ...of('tactic').slice(0, 2)]
  // Whoever casts wants spells under the thumb; everybody else wants to get at the enemy.
  const front = spells.length > 0 ? [...attacks.slice(0, 1), ...spells.slice(0, 4), ...own.slice(0, 2), ...potions.slice(0, 1)] : [...attacks.slice(0, 3), ...near, ...own, ...potions]
  const wheel = [...new Set([...front, ...spells, ...own, ...attacks])].slice(0, WHEEL_SIZE)
  const behind = [...new Set([...spells, ...attacks, ...own, ...potions, ...devices, ...rest])].filter((a) => !wheel.includes(a))
  const all = [...wheel, ...Array.from({ length: WHEEL_SIZE - wheel.length }, () => null), ...behind]
  return Array.from({ length: size }, (_, i) => all[i]?.shortcut ?? null)
}
/** Puts something into a slot. If it comes from another slot, the two change places. */
export function putInBar(bar: Bar, slot: number, shortcut: Shortcut, from: number | null = null): Bar {
  if (slot < 0 || slot >= bar.length) return bar
  const next = [...bar]
  if (from !== null) next[from] = bar[slot] ?? null
  next[slot] = shortcut
  return next
}
export const clearSlot = (bar: Bar, slot: number): Bar => bar.map((s, i) => (i === slot ? null : s))
/** Where something goes without a place being named: the first empty slot. */
export const freeSlot = (bar: Bar): number | null => { const i = bar.indexOf(null); return i < 0 ? null : i }
