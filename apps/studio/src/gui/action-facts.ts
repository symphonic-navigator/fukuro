// What the entry of a spell or an ability says in numbers, for whoever uses it: area, range, how long it lasts, damage. A player should not need the rulebook for it.
import { asDoneBy, energyOf, damageSpan, isHarmful, paidByRound, parseDice, type Action, type Duration, type World } from '@fukuro/rules'

/** The kinds of creatures that have a plural of their own. */
const PLURALS: Readonly<Record<string, string>> = { undead: 'undead' }
const allOf = (kind: string): string => PLURALS[kind] ?? `${kind}s`
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)
/** Whom an area reaches: "Friends", "Undead". */
const reached = ({ target: { who, only } }: Action): string => (only.length > 0 ? capital(only.map(allOf).join(' and ')) : who === 'allies' ? 'Friends' : who === 'enemies' ? 'Enemies' : 'Everybody')
const SHAPES: Partial<Record<Action['target']['kind'], (feet: number, action: Action) => string>> = { burst: (n, action) => `${reached(action)} within ${n} feet`, cone: (n) => `Cone of ${n} feet`, line: (n) => `Line of ${n} feet` }
const many = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`
/** "5 to 30, 17 on average". */
export function spanWords({ least, most, average }: { least: number; most: number; average: number }): string {
  return least === most ? String(most) : `${least} to ${most}, ${Math.floor(average)} on average`
}
function lasts(w: World, duration: Duration, id: string, casterLevel: number): { words: string; rounds: number } | null {
  if (duration === 'permanent') return null
  if (typeof duration === 'string') return { words: { combat: 'Until the end of the fight', rest: 'Until the next rest', concentration: 'As long as you concentrate' }[duration], rounds: 1e6 }
  const [expr, unit, factor] = 'rounds' in duration ? [duration.rounds, 'round', 1] as const : 'minutes' in duration ? [duration.minutes, 'minute', 10] as const : [duration.hours, 'hour', 600] as const
  const n = Math.max(1, w.value(expr, undefined, { casterLevel }, id))
  const rounds = n * factor
  const [size, larger] = rounds >= DAY && rounds % DAY === 0 ? [DAY, 'day'] : rounds >= HOUR && rounds % HOUR === 0 ? [HOUR, 'hour'] : [factor, unit]
  return { words: many(rounds / size, larger), rounds }
}
/** In rounds. */
const HOUR = 600
const DAY = 24 * HOUR
/** What the code behind it says about how long its work lasts. */
function lastsByHandler(w: World, action: Action, id: string, casterLevel: number): { words: string; rounds: number } | null {
  const handler = action.handler === undefined ? undefined : w.content.handlers.get(action.handler)
  const duration = handler?.type === 'action' ? handler.lasts?.({ w, self: id, action, params: handler.params.parse(action.params) }) ?? null : null
  if (duration === null) return null
  if (typeof duration !== 'object' || !('rolled' in duration)) return lasts(w, duration, id, casterLevel)
  const { rolled, of = 'rounds' } = duration
  const { count, sides, bonus } = parseDice(rolled)
  return { words: `${rolled} ${of}`, rounds: (count * sides + bonus) * (of === 'hours' ? HOUR : 1) }
}
/** Of the longest of all that it leaves behind on those it works on. What a save leaves instead is no part of it. */
export function lengthOfAction(w: World, action: Action, id: string, casterLevel: number): string | null {
  if (paidByRound(action)) return 'As long as you keep it up'
  const all = [...action.apply.filter((a) => a.save !== 'succeeded').map((a) => a.duration), ...(action.zone ? [action.zone.duration] : []), ...(typeof action.pours === 'object' ? [action.pours.duration] : [])]
  return [...all.map((d) => lasts(w, d, id, casterLevel)), lastsByHandler(w, action, id, casterLevel)].flatMap((it) => it ?? []).sort((a, b) => b.rounds - a.rounds)[0]?.words ?? null
}
const KINDS: Partial<Record<Action['target']['kind'], string>> = { self: 'Yourself', cone: 'Cone', line: 'Line', square: 'A free place' }
const SAVED = { negates: 'negates', half: 'for half', partial: 'for less' }
const SAVES = { fort: 'Fortitude', ref: 'Reflex', will: 'Will' }
/** "Reflex for half". */
export const saveWords = ({ type, effect }: NonNullable<Action['save']>): string => `${SAVES[type]} ${SAVED[effect]}`
/** How it gets to somebody, and what is rolled for it: "Ranged touch", "Roll to hit". `roll` is null where nobody can tell: content says it with `roll`. */
export function howOf(action: Action): { kind: string; roll: string | null } {
  const { target, attack, save, handler } = action
  const kind = attack ? (attack === 'melee-touch' ? 'Melee touch' : 'Ranged touch') : (target.kind === 'square' && action.damage.length > 0 ? 'A square' : KINDS[target.kind]) ?? (target.kind === 'burst' ? (target.range === 0 ? 'Around you' : 'Area') : target.range === 'touch' ? 'Touch' : target.range === 'weapon' ? 'With your weapon' : 'At range')
  const harms = action.damage.length > 0
  const roll = action.roll ?? (attack ? `Roll to hit${save && !save.harmless ? `, ${saveWords(save)}` : ''}` : save && !save.harmless ? saveWords(save)
    : target.range === 'weapon' ? 'Roll to hit' : (handler !== undefined || action.pours !== undefined) && !harms && target.kind !== 'self' && !save?.harmless ? null : harms ? 'Never misses' : 'No roll')
  return { kind, roll }
}
/** The damage of an action, apart for each kind of creature that some of it is only for. Null: for everybody else. */
function damageBy({ damage }: Action): [against: string | null, parts: Action['damage']][] {
  const kinds = [...new Set(damage.flatMap((d) => d.only))]
  const rest = damage.filter((d) => d.only.length === 0)
  // Without any other damage it can only be meant for them.
  if (rest.length === 0) return [[null, damage]]
  return [[null, rest], ...kinds.map((kind): [string, Action['damage']] => [kind, damage.filter((d) => (d.only.length === 0 || d.only.includes(kind)) && !d.except.includes(kind))])]
}
export function actionFacts(w: World, action: Action, id: string, casterLevel: number): [string, string][] {
  const number = (expr: number | string | undefined) => (expr === undefined ? 0 : w.value(expr, undefined, { casterLevel }, id))
  const { kind, roll } = howOf(action)
  const list: [string, string][] = action.toggle ? [] : [['Kind', kind]]
  const { target, heal } = action
  if (action.roll) list.push(['Rolled', action.roll])
  else if (roll !== null && target.kind !== 'self') list.push(['To hit', action.attack ? 'Roll against touch armor class' : target.range === 'weapon' ? 'Roll against armor class' : action.save && !action.save.harmless ? 'No roll, they save' : roll])
  const shots = number(action.shots)
  for (const [against, damage] of damageBy(action)) {
    const span = damageSpan(w, { ...action, damage }, id, casterLevel)
    if (span && span.most > 0) list.push([`${against === null ? 'Damage' : `Against ${allOf(against)}`}${shots > 1 ? `, ${shots} times` : ''}`, spanWords(span)])
  }
  const own = asDoneBy(w, id, action)
  if (own !== action) list.push(['Energy', `${w.content.damageType(energyOf(w, id))!.name}, like your blood`])
  if (heal) {
    const healed = damageSpan(w, { ...action, damage: [{ ...heal, type: 'positive', only: [], except: [] }] }, id, casterLevel)
    if (healed && healed.most > 0) list.push(['Heals', spanWords(healed)])
  }
  const shape = SHAPES[target.kind]
  if (shape && target.size !== undefined) list.push(['Area', shape(number(target.size), action)])
  const count = target.kind === 'creatures' && target.count !== undefined ? number(target.count) : 0
  if (count > 1) list.push(['Targets', `Up to ${count}`])
  const long = lengthOfAction(w, action, id, casterLevel)
  if (long) list.push(['Lasts', long])
  // Nobody resists a friend's blessing, and a creature that is called has nobody to resist it.
  if (action.spell && isHarmful(action)) list.push(['Spell resistance', action.spell.resistance ? 'Helps against it' : 'Does not help against it'])
  return list
}
