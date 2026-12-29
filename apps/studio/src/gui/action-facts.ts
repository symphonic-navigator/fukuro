// What the entry of a spell or an ability says in numbers, for whoever uses it: area, range, how long it lasts, damage. A player should not need the rulebook for it.
import { damageSpan, type Action, type Duration, type World } from '@fukuro/rules'

const SHAPES: Partial<Record<Action['target']['kind'], (feet: number) => string>> = { burst: (n) => `Everybody within ${n} feet`, cone: (n) => `Cone of ${n} feet`, line: (n) => `Line of ${n} feet` }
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
  return unit === 'minute' && n >= 60 && n % 60 === 0 ? { words: many(n / 60, 'hour'), rounds: n * factor } : { words: many(n, unit), rounds: n * factor }
}
/** Of the longest of all that it leaves behind. */
export function lengthOfAction(w: World, action: Action, id: string, casterLevel: number): string | null {
  const all = [...action.apply.map((a) => a.duration), ...(action.zone ? [action.zone.duration] : []), ...(typeof action.pours === 'object' ? [action.pours.duration] : [])]
  return all.flatMap((d) => lasts(w, d, id, casterLevel) ?? []).sort((a, b) => b.rounds - a.rounds)[0]?.words ?? null
}
export function actionFacts(w: World, action: Action, id: string, casterLevel: number): [string, string][] {
  const number = (expr: number | string | undefined) => (expr === undefined ? 0 : w.value(expr, undefined, { casterLevel }, id))
  const list: [string, string][] = []
  const { target, heal } = action
  const span = damageSpan(w, action, id, casterLevel)
  const shots = number(action.shots)
  if (span && span.most > 0) list.push([shots > 1 ? `Damage, ${shots} times` : 'Damage', spanWords(span)])
  if (heal) {
    const healed = damageSpan(w, { ...action, damage: [{ ...heal, type: 'positive', only: [], except: [] }] }, id, casterLevel)
    if (healed) list.push(['Heals', spanWords(healed)])
  }
  const shape = SHAPES[target.kind]
  if (shape && target.size !== undefined) list.push(['Area', shape(number(target.size))])
  const count = target.kind === 'creatures' && target.count !== undefined ? number(target.count) : 0
  if (count > 1) list.push(['Targets', `Up to ${count}`])
  const long = lengthOfAction(w, action, id, casterLevel)
  if (long) list.push(['Lasts', long])
  if (action.spell && !action.save?.harmless) list.push(['Spell resistance', action.spell.resistance ? 'Helps against it' : 'Does not help against it'])
  return list
}
