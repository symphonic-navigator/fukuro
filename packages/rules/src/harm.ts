// What a piece of ground is likely to do to somebody who walks in: found out by letting the rules run on a copy, with dice that are fixed.
// Nothing here is kept twice. A ground says what it does, and this only looks. docs/cookbook/keep-heroes-out-of-harm.md
import type { Content } from './content.ts'
import { hopedDice } from './dice.ts'
import { beginOnGround, movedOnGround } from './ground.ts'
import { QuestionSignal, World } from './world.ts'
import { copyState, type BattleMap, type Encounter, type GameState, type Zone } from './state.ts'
import type { GameEvent } from './events.ts'
import type { Feature } from './schema.ts'
import { keyOf, sideOf } from './space.ts'

/** What it does to one creature. `damage`: hit points on average. `chance`: how likely anything bad happens at all, 0 to 1. */
export interface Harm { damage: number; types: string[]; chance: number; /** Names of what they get, such as "Prone". */ also: string[] }
/** Ground with whoever it is bad for. */
export interface Peril { zone: string; name: string; squares: readonly string[]; harms: Record<string, Harm> }

/** Runs something that may ask, outside of a fight where nobody is there to answer: whatever has a no is left alone, and otherwise the first will do. */
export function unasked<T>(state: GameState, content: Content, edit: (w: World) => T): { state: GameState; events: GameEvent[]; result: T } {
  const answers: { question: string; choice: string }[] = []
  for (;;) {
    const w = new World(copyState(state), content, { answers })
    try {
      const result = edit(w)
      return { state: w.state, events: w.run.events, result }
    } catch (error) {
      if (!(error instanceof QuestionSignal)) throw error
      answers.push({ question: error.question.id, choice: quietly(error.question.options) })
    }
  }
}
export const quietly = (options: readonly { id: string }[]): string => (options.find((o) => o.id === 'no') ?? options[0]!).id
/** Squares without a fight on them: enough for everything that needs to know who is where. */
export const bareEncounter = (map: BattleMap, positions: Encounter['positions'] = {}): Encounter => ({
  map, positions, order: [], current: 0, round: 1, surprise: false, unaware: [], acted: [], turns: {}, opportunities: {}, ready: {}, delaying: [], waiting: [], casting: {}, finished: [],
  fixtures: {}, coming: [], winner: null, outcome: null, enmity: [], truces: [], gone: [], recognised: [], place: null, first: null, partyCanDie: false,
})

const TAKES: Readonly<Record<string, boolean>> = { 'can-act': false, 'can-attack': false, 'can-move': false, 'can-cast': false, 'move-only': true, 'single-action': true, prone: true, helpless: true, blind: true }
/** Does this only make things worse for whoever has it? */
export function isBurden({ kind, rules, modifiers, on }: Feature): boolean {
  if (kind !== 'condition') return false
  if (rules.some((r) => (r.when === undefined && r.set !== undefined && TAKES[r.rule] === r.set) || (r.rule === 'control' && r.set !== 'own'))) return true
  const signs = modifiers.map((m) => (typeof m.value === 'number' ? Math.sign(m.value) : m.value.trim().startsWith('-') ? -1 : 1))
  if (signs.includes(1)) return false
  return signs.includes(-1) || on['turn.started'] !== undefined
}

/** One creature alone on this ground: they walk in, and if nothing happens they stay for a round. */
function tried(state: GameState, content: Content, zone: Zone, who: string, die: number): { damage: number; types: string[]; also: string[] } {
  const side = state.creatures[who]!.side
  const { result } = unasked({ ...state, dice: hopedDice(side, die, die) }, content, (w) => {
    const before = new Set(Object.values(w.state.instances).filter((i) => i.bearer.kind === 'creature' && i.bearer.id === who).map((i) => `${i.feature} ${i.source}`))
    const { damage } = w.creature(who)
    const outcome = () => {
      const c = w.state.creatures[who]
      const types = w.run.events.flatMap((e) => (e.type === 'damage' && e.target === who ? e.parts.map((p) => p.type) : []))
      const fresh = Object.values(w.state.instances).filter((i) => i.bearer.kind === 'creature' && i.bearer.id === who && !before.has(`${i.feature} ${i.source}`)).map((i) => i.feature)
      const burdens = [...new Set(fresh)].filter((f) => content.has(f) && isBurden(content.feature(f)))
      return { damage: Math.max(0, (c?.damage ?? damage) - damage), types: [...new Set(types)], also: [...(c === undefined || c.dead ? ['death'] : []), ...burdens.map((f) => content.feature(f).name)] }
    }
    const at = w.state.encounter!.positions[who]!
    w.emit('movement.entered-square', { mover: who, from: keyOf({ ...at, x: at.x - 1 }), to: keyOf(at), stops: false })
    movedOnGround(w, who, [])
    const walked = outcome()
    if (walked.damage > 0 || walked.also.length > 0 || w.state.creatures[who]?.dead !== false) return walked
    w.state.clock++
    beginOnGround(w, who)
    return outcome()
  })
  return result
}
/** A small piece of the game with one creature on this ground, so that a copy of it costs nothing. */
function stage(state: GameState, content: Content, zone: Zone, who: string): { state: GameState; zone: Zone } {
  const side = sideOf(new World(state, content, { readOnly: true }), who)
  const size = side + 4
  const squares = Array.from({ length: size * size }, (_, i) => `${i % size},${Math.floor(i / size)}`)
  const effect = state.instances[`${zone.id}/effect`]!
  const { $felt: _, $each, ...memory } = effect.state
  const mine = ($each as Record<string, unknown> | undefined)?.[who]
  const items = Object.fromEntries(Object.entries(state.items).filter(([, { where }]) => (where.at === 'worn' || where.at === 'carried') && where.creature === who))
  const instances = Object.fromEntries(Object.entries(state.instances).filter(([, { bearer }]) => (bearer.kind === 'creature' && bearer.id === who) || (bearer.kind === 'item' && items[bearer.id] !== undefined)))
  const lies = { ...zone, squares }
  return { zone: lies, state: {
    ...state, items, zones: { [zone.id]: lies }, encounter: bareEncounter({ width: size, height: size, walls: [], obstacles: [], difficult: [] }, { [who]: { x: 2, y: 2, layer: 0 } }), pending: null,
    instances: { ...instances, [effect.id]: { ...effect, state: { ...memory, ...(mine === undefined ? {} : { $each: { [who]: mine } }) } as typeof effect.state } },
  } }
}

const known = new WeakMap<GameState, Map<string, Harm | null>>()
/** The same creature on the same ground is asked about again and again, by states that differ only in the time. */
const told = new WeakMap<Content, Map<string, Harm | null>>()
/** What a ground does to somebody, or null if nothing bad. What is only slow is no harm. */
export function harmOf(state: GameState, content: Content, zone: string, who: string): Harm | null {
  let here = known.get(state)
  if (!here) known.set(state, (here = new Map()))
  const key = `${zone} ${who}`
  if (!here.has(key)) here.set(key, worked(state, content, zone, who))
  return here.get(key)!
}
function worked(state: GameState, content: Content, id: string, who: string): Harm | null {
  const [zone, effect, creature] = [state.zones[id], state.instances[`${id}/effect`], state.creatures[who]]
  if (!zone || !effect?.feature.startsWith('ground.') || !creature || creature.dead) return null
  const ground = content.ground(effect.feature)
  if (ground.avoid === false) return null
  const set = stage(state, content, zone, who)
  let all = told.get(content)
  if (!all) told.set(content, (all = new Map()))
  const { [effect.id]: lies, ...own } = set.state.instances
  const key = JSON.stringify([ground.id, state.creatures[effect.source] ? effect.source : null, lies!.state, creature, Object.values(own).map(({ feature, state }) => [feature, state]), Object.values(set.state.items)])
  if (!all.has(key)) {
    if (all.size > 400) all.clear()
    all.set(key, tests(set, content, who, ground.avoid === true, ground.gives === undefined ? null : content.feature(ground.gives)))
  }
  return all.get(key)!
}
function tests({ state, zone }: { state: GameState; zone: Zone }, content: Content, who: string, avoid: boolean, gives: Feature | null): Harm | null {
  const world = new World(state, content, { readOnly: true })
  const lent = gives !== null && isBurden(gives) && world.has(who, gives.id) ? [gives.name] : []
  const seen = new Map<number, ReturnType<typeof tried>>()
  const at = (die: number) => { if (!seen.has(die)) seen.set(die, tried(state, content, zone, who, die)); return seen.get(die)! }
  const bad = (it: ReturnType<typeof tried>) => it.damage > 0 || it.also.length > 0
  const same = (a: number, b: number) => JSON.stringify(at(a)) === JSON.stringify(at(b))
  const worst = at(1)
  if (!bad(worst) && lent.length === 0) return avoid ? { damage: 0, types: [], chance: 1, also: [] } : null
  // The higher the roll the better: between two rolls with the same end lies nothing else.
  const between = (low: number, high: number): number[] => (high - low <= 1 || same(low, high) ? [] : [Math.floor((low + high) / 2)].flatMap((m) => [...between(low, m), m, ...between(m, high)]))
  between(1, 20)
  const rolls = [...seen.keys()].sort((a, b) => a - b)
  const all = Array.from({ length: 20 }, (_, i) => at(rolls.findLast((r) => r <= i + 1)!))
  return { damage: all.reduce((sum, it) => sum + it.damage, 0) / 20, types: worst.types, chance: lent.length > 0 && !bad(worst) ? 1 : all.filter(bad).length / 20, also: [...new Set([...all.flatMap((it) => it.also), ...lent])] }
}
/** Everything that lies here and is bad for one of these. */
export function perilsFor(state: GameState, content: Content, who: readonly string[]): Peril[] {
  return Object.values(state.zones).flatMap((zone) => {
    const harms = Object.fromEntries(who.flatMap((id) => { const harm = harmOf(state, content, zone.id, id); return harm ? [[id, harm] as const] : [] }))
    return Object.keys(harms).length > 0 ? [{ zone: zone.id, name: zone.name, squares: zone.squares, harms }] : []
  })
}
