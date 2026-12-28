// Rolls of the d20 as something to look at: what was thrown, what it had to beat, and what every face was worth.
import { checkKind, facesOf, type Content, type CountedPart, type Faces, type GameEvent, type GameState, type Roll } from '@fukuro/rules'
import { SAVE_NAMES } from './log.ts'

export interface Throw {
  who: string
  /** At whom it is aimed, if at anybody. */
  target: string | null
  kind: 'attack' | 'confirm' | 'save' | 'check'
  title: string
  natural: number
  bonus: number
  goal: number
  /** What kind of number the goal is. */
  against: string
  faces: Faces
  good: boolean
  /** The outcome in a word or two. */
  word: string
}
const OUTCOMES = { hit: 'Hit', critical: 'Hit', miss: 'Miss', concealed: 'Hits only shadow', negated: 'Turned aside' }

/** The throws behind an event, in the order they fell. None if nothing was rolled. */
export function throwsOf(event: GameEvent, state: GameState, content: Content): Throw[] {
  if (event.type === 'attack') {
    const { attacker: who, target, confirm, ac: goal } = event
    const against = event.touch ? 'touch AC' : 'AC'
    const first: Throw = { who, target, kind: 'attack', title: event.label, natural: event.natural, bonus: event.bonus, goal, against, faces: event.faces, good: event.outcome !== 'miss' && event.outcome !== 'concealed' && event.outcome !== 'negated', word: OUTCOMES[event.outcome] }
    if (!confirm) return [event.outcome === 'critical' ? { ...first, word: 'Critical hit' } : first]
    const bonus = confirm.total - confirm.natural
    // A face that works here makes the hit a critical one.
    const faces = facesOf({ goal, bonus, threat: 1 })
    const good = faces[confirm.natural - 1] === 'c'
    return [{ ...first, word: 'Critical?' }, { who, target, kind: 'confirm', title: 'To confirm', natural: confirm.natural, bonus, goal, against, faces, good, word: good ? 'Critical hit' : 'Only a hit' }]
  }
  if (event.type === 'smashed') {
    const { who, natural, bonus, ac: goal, faces, hit: good, label, name } = event
    return [{ who, target: null, kind: 'attack', title: `${label}: ${name}`, natural, bonus, goal, against: 'AC', faces, good, word: good ? 'Hit' : 'Miss' }]
  }
  if (event.type === 'save' && event.natural > 0) {
    return [{ who: event.saver, target: null, kind: 'save', title: `${SAVE_NAMES[event.save] ?? event.save} save`, natural: event.natural, bonus: event.bonus, goal: event.dc, against: 'DC', faces: event.faces, good: event.success, word: event.success ? 'Resisted' : 'Failed' }]
  }
  if (event.type === 'check' && event.natural > 0) {
    const named = checkKind(content, event.check)?.name ?? event.check
    return [{ who: event.actor, target: event.target && state.creatures[event.target] ? event.target : null, kind: 'check', title: named.charAt(0).toUpperCase() + named.slice(1), natural: event.natural, bonus: event.total - event.natural, goal: event.dc, against: 'DC', faces: event.faces, good: event.success, word: event.success ? 'Success' : 'Failure' }]
  }
  return []
}

export interface Coat { label: string; value: number; faces: Faces }
/** The same for a die the other one throws, such as a save: the good faces are those on which they fail. */
export const coatsAgainst = (parts: CountedPart[], roll: Roll): Coat[] => coats(parts, roll).map((coat) => ({ ...coat, faces: coat.faces.replaceAll(/./g, (face) => (face === 'm' ? 'h' : 'm')) }))
/** How the die gets its colors: first the bare one, then one bonus after the other. The last coat is the die that is thrown. */
export function coats(parts: CountedPart[], roll: Roll): Coat[] {
  const counted = parts.filter((p) => p.counts && p.value !== 0)
  let bonus = roll.bonus - counted.reduce((sum, p) => sum + p.value, 0)
  const bare: Coat = { label: 'the bare die', value: bonus, faces: facesOf({ ...roll, bonus }) }
  return [bare, ...counted.map((p): Coat => ({ label: p.label, value: p.value, faces: facesOf({ ...roll, bonus: bonus += p.value }) }))]
}
