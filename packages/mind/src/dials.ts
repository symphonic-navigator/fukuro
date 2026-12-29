// The settings of somebody who thinks, and where each of them comes from. This file depends on nothing.
// Layers come one after another, and what comes later wins: kinds from the top down with their traits, the group, the creature
// itself, the phase it is in. Then the difficulty works on how clever it is, and a script has the last word.

export type DialValue = number | boolean | string | readonly string[]
export interface Dial<T extends DialValue = DialValue> {
  default: T
  range?: readonly [number, number]
  /** Which way is clever. Only dials that say so change with the difficulty. */
  clever?: 'up' | 'down'
  doc: string
}
type Widen<T> = T extends number ? number : T extends boolean ? boolean : T extends string ? string : readonly string[]
const dial = (value: number, clever: 'up' | 'down', doc: string, range: readonly [number, number] = [0, 1]): Dial<number> => ({ default: value, range, clever, doc })
const taste = <const T extends DialValue>(value: T, doc: string, range?: readonly [number, number]): Dial<Widen<T>> => ({ default: value as unknown as Widen<T>, doc, ...(range ? { range } : {}) })

export const DIALS = {
  // How well it thinks.
  breadth: dial(24, 'up', 'How many possibilities it looks at closely.', [1, 60]),
  focus: dial(0.6, 'up', 'How well it picks whom to attack: much damage dealt, few hit points left. At 0 whoever comes along.'),
  tactics: dial(0.6, 'up', 'How much it minds cover, flanks, and blows it would invite by moving.'),
  foresight: dial(0.5, 'up', 'How much it does now for what comes next.'),
  learning: dial(0.5, 'up', 'How soon it learns that something does not work. At 0 never, at 0.8 after the first time.'),
  teamwork: dial(0.5, 'up', 'How much it sticks to what the group has agreed on.'),
  stubbornness: dial(0.3, 'down', 'How much better something else has to be before it changes its mind.'),
  temperature: dial(0.15, 'down', 'How erratic it is. At 0 it always does what seems best to it.'),
  // What it wants. No difficulty changes these.
  courage: taste(0.5, 'How bad things have to get before it runs, if it runs at all.', [0, 1]),
  flees: taste(false, 'Runs away when its courage fails.'),
  begs: taste(false, 'Asks for mercy when its courage fails and it cannot get away.'),
  cruelty: taste(0, 'How much it likes to strike those who are down, and the hungry like it a lot.', [0, 1]),
  caution: taste(0.5, 'How much it minds getting hurt.', [0, 2]),
  comradeship: taste(1, 'How much it minds hurting its own side.', [0, 3]),
  distance: taste(0, 'How far from its enemies it likes to be, in feet.', [0, 200]),
  hunts: taste('best', 'Whom it likes to go for: best, nearest, weakest, strongest, healer or caster.'),
  talks: taste(true, 'Tells its friends what it has learned, aloud, and listens to them.'),
  pack: taste(false, 'Works together without a leader.'),
  'takes-over': taste(true, 'Leads the group on if the leader falls.'),
  strike: taste(1, 'How much it likes to hit with a weapon in hand.', [0, 3]),
  shoot: taste(1, 'How much it likes to shoot.', [0, 3]),
  cast: taste(1, 'How much it likes to hurt with spells and special abilities.', [0, 3]),
  heal: taste(1, 'How much it likes to heal others.', [0, 3]),
  boost: taste(1, 'How much it likes to make others stronger.', [0, 3]),
  hinder: taste(1, 'How much it likes to take away the turns of its enemies.', [0, 3]),
  readable: taste(true, 'Has thoughts that others could read. Without any it still acts, but whoever listens hears silence.'),
  tricks: taste(true, 'Uses spells and abilities with the tag "nasty". The difficulty can forbid it.'),
  favourites: taste([], 'Ids of spells and actions it likes best.'),
} as const satisfies Record<string, Dial>
export type DialId = keyof typeof DIALS
export type Dials = { [K in DialId]: (typeof DIALS)[K]['default'] }

/** One step of the chain: a kind, a trait, a group, the creature itself, or a phase of the fight. */
export interface Layer { from: string; values: Readonly<Record<string, unknown>>; pinned?: readonly string[] }
export interface Step { from: string; value: DialValue }
export interface Resolved { value: DialValue; from: Step[]; pinned: string | null }
/** Works on how clever something is, from 0 to 1. */
export type Combine = (cleverness: number, multiplier: number) => number
/** Below 1 the plain product. Above it comes closer and closer to 1 and never gets there; 0 stays 0. */
export const combine: Combine = (cleverness, multiplier) => (multiplier <= 1 ? cleverness * Math.max(0, multiplier) : 1 - (1 - cleverness) ** multiplier)
export interface Difficulty { name: string; cleverness: number; /** False: nobody uses what is tagged "nasty". */ tricks?: boolean; combine?: Combine }
export const DIFFICULTIES = { easy: { name: 'easy', cleverness: 0.35 }, normal: { name: 'normal', cleverness: 1 }, hard: { name: 'hard', cleverness: 1.8 } } as const satisfies Record<string, Difficulty>

/** Why a value does not fit its dial, or null. */
export function dialProblem(id: string, value: unknown): string | null {
  const known = (DIALS as Record<string, Dial>)[id]
  if (!known) return `there is no dial "${id}"; there are ${Object.keys(DIALS).join(', ')}`
  const wanted = Array.isArray(known.default) ? 'list' : typeof known.default
  if (wanted === 'list' ? !Array.isArray(value) || value.some((v) => typeof v !== 'string') : typeof value !== wanted) return `"${id}" needs a ${wanted === 'boolean' ? 'yes or no (true or false)' : wanted}`
  if (known.range && ((value as number) < known.range[0] || (value as number) > known.range[1])) return `"${id}" goes from ${known.range[0]} to ${known.range[1]}`
  if (id === 'hunts' && !HUNTS.includes(value as string)) return `"hunts" is one of ${HUNTS.join(', ')}`
  return null
}
export const HUNTS = ['best', 'nearest', 'weakest', 'strongest', 'healer', 'caster']

/** Every dial with its value and with each step that has touched it. */
export function resolve(layers: readonly Layer[], more: { difficulty?: Difficulty; script?: Readonly<Record<string, DialValue>> } = {}): Record<DialId, Resolved> {
  const { difficulty = DIFFICULTIES.normal as Difficulty, script = {} } = more
  return Object.fromEntries(Object.entries(DIALS as Record<string, Dial>).map(([id, { default: usual, range, clever }]): [string, Resolved] => {
    const from: Step[] = [{ from: 'engine', value: usual }]
    let pinned: string | null = null
    for (const layer of layers) {
      if (layer.values[id] !== undefined) from.push({ from: layer.from, value: layer.values[id] as DialValue })
      if (layer.pinned?.includes(id)) pinned = layer.from
    }
    const before = from.at(-1)!.value
    if (clever && range && pinned === null && difficulty.cleverness !== 1) {
      const [low, high] = range
      const share = ((before as number) - low) / (high - low)
      const smart = Math.min(1, Math.max(0, (difficulty.combine ?? combine)(clever === 'up' ? share : 1 - share, difficulty.cleverness)))
      from.push({ from: `difficulty ${difficulty.name}`, value: low + (clever === 'up' ? smart : 1 - smart) * (high - low) })
    }
    if (id === 'tricks' && difficulty.tricks === false && pinned === null) from.push({ from: `difficulty ${difficulty.name}`, value: false })
    if (script[id] !== undefined) from.push({ from: 'script', value: script[id] })
    return [id, { value: from.at(-1)!.value, from, pinned }]
  })) as Record<DialId, Resolved>
}
export const valuesOf = (resolved: Record<DialId, Resolved>): Dials => Object.fromEntries(Object.entries(resolved).map(([id, { value }]) => [id, value])) as unknown as Dials
