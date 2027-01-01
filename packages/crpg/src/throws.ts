// Rolls of the d20 as something to look at: what was thrown, what it had to beat, and what every face was worth.
import { ABILITY_NAMES, checkKind, facesOf, type Content, type CountedPart, type Faces, type GameEvent, type GameState, type KeptRoll, type Roll, type RollUse } from '@fukuro/rules'
import { CHECKS, damageRows, rollRows, SAVE_NAMES, ROLL_USES, veilWords, wholeParts, workRows } from './log.ts'

export interface Throw {
  who: string
  /** What throws, if it is nobody: a trap. `who` is then whoever it hits. */
  by?: string
  /** At whom it is aimed, if at anybody. */
  target: string | null
  /** "veil": whether a target that is hard to see is found. "damage" and "roll" decide nothing, they say how much. */
  kind: 'attack' | 'confirm' | 'veil' | 'save' | 'check' | 'damage' | 'roll'
  /** What kind of roll it is: "Attack roll", "Fortitude save", "Damage roll". */
  what: string
  /** With what, against what or what for: "Longsword", "against Adder Poison". */
  title: string
  /** What else one has to know: "It is still at work. A success ends it." */
  note?: string
  /** What the die shows. Several dice: their sum. */
  natural: number
  bonus: number
  /** What was added to the die, piece by piece. Together it is the bonus. For damage the dice are among the parts, and everything together is the total. */
  parts: CountedPart[]
  total: number
  /** Null: there was nothing to reach. */
  goal: number | null
  /** What kind of number the goal is. */
  against: string
  /** One letter for each side of a d20. Empty: it was another die. */
  faces: Faces
  /** It only says what somebody else has to beat, so no face is better than another. */
  plain?: true
  /** The dice that say how much, each with what it shows. They fall beside the slip. */
  dice?: { sides: number; value: number }[]
  /** What the weapon does if it hits, such as "2d6". */
  weapon?: string
  /** The dice for the damage, when they fall together with this one. `wasted`: it did not hit, so nobody needs them. */
  harm?: { dice: NonNullable<Throw['dice']>; wasted: boolean }
  /** Two ten-sided dice that show 1 to 100, and fall like a d20. */
  percent?: true
  /** It falls together with the one before it. */
  together?: true
  good: boolean
  /** The outcome in a word or two. */
  word: string
}
const OUTCOMES = { hit: 'Hit', critical: 'Hit', miss: 'Miss', concealed: 'Would hit', negated: 'Turned aside' }
/** Throws that decide whether something works. The others say how much it does, or belong to one that decides. */
export const decides = (one: Throw): boolean => one.by === undefined && (one.kind === 'attack' || one.kind === 'save' || one.kind === 'check')
/** Says how much something does, and decides nothing. */
export const tells = (one: Throw): boolean => one.kind === 'damage' || one.kind === 'roll'
const sum = (parts: readonly CountedPart[]): number => parts.reduce((all, p) => all + p.value, 0)
/** Dice that say how much: no goal, no sides to paint. */
const amount = (it: Pick<Throw, 'who' | 'target' | 'kind' | 'what' | 'title' | 'word'>, parts: CountedPart[], total = sum(parts), note?: string, dice: NonNullable<Throw['dice']> = []): Throw => ({ ...it, natural: total, bonus: 0, parts, total, goal: null, against: '', faces: '', good: true, ...(note ? { note } : {}), ...(dice.length > 0 ? { dice } : {}) })
/** "2d6+1" or "d6", and what fell. */
const diceOf = (dice: string, results: readonly number[]): NonNullable<Throw['dice']> => { const sides = Number(/d(\d+)/.exec(dice)?.[1] ?? 0); return sides > 0 ? results.map((value) => ({ sides, value })) : [] }
/** What a sum of dice counts. */
const WORDS: Partial<Record<RollUse, string>> = { damage: ' damage', healing: ' healed', 'ability-damage': ' lost', duration: ' rounds' }
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

/**
 * Lets the dice for the damage fall together with the d20, as one does at a table: what is not needed is ignored.
 * After a miss the rules have rolled no damage. Dice fall all the same, or they would give the hit away before the d20 lies. What they show then
 * counts for nothing, comes from the d20 itself, and is in no log. A critical hit throws the rest of its dice afterwards.
 */
export function fallTogether(throws: readonly Throw[], told: readonly Throw[]): { throws: Throw[]; told: Throw[] } {
  const rest = [...told]
  return {
    throws: throws.map((one) => {
      const [, count, sides] = /^(\d+)d(\d+)/.exec(one.weapon ?? '')?.map(Number) ?? []
      if (one.kind !== 'attack' || !count || !sides) return one
      if (!one.good) return { ...one, harm: { wasted: true, dice: Array.from({ length: count }, (_, i) => ({ sides, value: ((one.natural * 7 + i * 5) % sides) + 1 })) } }
      const at = rest.findIndex((t) => t.kind === 'damage' && t.who === one.who && t.target === one.target && (t.dice?.length ?? 0) >= count)
      const { dice, ...blow } = rest[at] ?? {} as Throw
      const own = dice?.slice(0, count)
      // Without their numbers they would lie. They fall once the blow has landed.
      if (!dice || !own!.every((d) => d.sides === sides)) return one
      rest[at] = { ...blow, ...(dice.length > count ? { dice: dice.slice(count) } : {}) }
      return { ...one, harm: { dice: own!, wasted: false } }
    }),
    told: rest,
  }
}

/** The throws behind an event, in the order they fell. None if nothing was rolled. */
export function throwsOf(event: GameEvent, state: GameState, content: Content): Throw[] {
  const there = (id: string | undefined): string | null => (id !== undefined && state.creatures[id] ? id : null)
  if (event.type === 'attack') {
    const { attacker: who, target, confirm, veil, ac: goal, natural, bonus, total, label: title } = event
    const against = event.touch ? 'touch AC' : 'AC'
    const good = event.outcome === 'hit' || event.outcome === 'critical'
    const first: Throw = { who, target, kind: 'attack', what: event.opportunity ? 'Attack of opportunity' : 'Attack roll', title, natural, bonus, parts: wholeParts(event.parts, bonus), total, goal, against, faces: event.faces, good, word: confirm ? 'Critical?' : event.outcome === 'critical' ? 'Critical hit' : OUTCOMES[event.outcome], ...(event.dice ? { weapon: event.dice } : {}) }
    const throws = [first]
    if (veil) {
      const found = veil.rolled > veil.chance
      const { because } = veilWords(veil.why, content)
      throws.push({ who, target, kind: 'veil', what: 'Miss chance', title: `${veil.chance}%: ${because}`, natural: veil.rolled, bonus: 0, parts: [], total: veil.rolled, goal: veil.chance + 1, against: 'at least', faces: '', percent: true, together: true, good: found, word: found ? 'Found' : 'Lost' })
    }
    if (confirm) {
      // A face that works here makes the hit a critical one.
      const faces = facesOf({ goal, bonus: confirm.bonus, threat: 1 })
      const critical = faces[confirm.natural - 1] === 'c'
      throws.push({ who, target, kind: 'confirm', what: 'Critical hit?', title: `${title}, second roll`, natural: confirm.natural, bonus: confirm.bonus, parts: wholeParts(confirm.parts, confirm.bonus), total: confirm.total, goal, against, faces, good: critical, word: critical ? 'Critical hit' : 'Only a hit' })
    }
    return throws
  }
  if (event.type === 'trap-attack') {
    const { target, name: by, natural, bonus, total, ac: goal, confirm, outcome } = event
    const own = [{ value: bonus, type: 'untyped' as const, label: 'the trap', source: 'trap', counts: true }].filter((p) => p.value !== 0)
    const all = { who: target, by, target, goal, against: 'AC' }
    const first: Throw = { ...all, kind: 'attack', what: 'Attack roll', title: 'A trap', natural, bonus, parts: own, total, faces: facesOf({ goal, bonus }), good: outcome !== 'miss', word: confirm ? 'Critical?' : outcome === 'miss' ? 'Miss' : 'Hit' }
    if (!confirm) return [first]
    const critical = outcome === 'critical'
    return [first, { ...all, kind: 'confirm', what: 'Critical hit?', title: 'A trap, second roll', natural: confirm.natural, bonus: confirm.bonus, parts: wholeParts(confirm.parts, confirm.bonus), total: confirm.total, faces: facesOf({ goal, bonus: confirm.bonus, threat: 1 }), good: critical, word: critical ? 'Critical hit' : 'Only a hit' }]
  }
  if (event.type === 'smashed') {
    const { who, natural, bonus, total, ac: goal, faces, hit: good, label, name, work } = event
    const title = `${label}: ${name}`
    return [
      { who, target: null, kind: 'attack', what: 'Attack roll', title, natural, bonus, parts: wholeParts(event.parts, bonus), total, goal, against: 'AC', faces, good, word: good ? 'Hit' : 'Miss', ...(event.dice ? { weapon: event.dice } : {}) },
      ...(work ? [amount({ who, target: null, kind: 'damage', what: 'Damage roll', title, word: `${event.amount} damage` }, wholeParts(workRows(label, work, 0), sum(workRows(label, work, 0).filter((p) => p.counts))), undefined, 'What the thing is made of holds some of it off.', diceOf(work.dice, work.results))] : []),
    ]
  }
  if (event.type === 'save' && event.natural > 0) {
    const { saver: who, natural, bonus, total, dc: goal, faces, success: good } = event
    return [{ who, target: null, kind: 'save', what: `${SAVE_NAMES[event.save] ?? event.save} save`, title: `against ${event.against}`, ...(event.ends ? { note: 'It is still at work. A success ends it.' } : {}), natural, bonus, parts: wholeParts(event.parts, bonus), total, goal, against: 'DC', faces, good, word: good ? 'Resisted' : 'Failed' }]
  }
  if (event.type === 'check' && event.natural > 0) {
    const { actor: who, natural, bonus, total, dc: goal, faces, success: good } = event
    const kind = checkKind(content, event.check)
    const plain = CHECKS[event.check]
    return [{ who, target: there(event.target), kind: 'check', what: kind ? kind.skill ? 'Skill check' : 'Ability check' : plain?.what ?? 'Check', title: capital(kind?.name ?? plain?.why ?? event.check), natural, bonus: total - natural, parts: wholeParts(event.parts, total - natural), total, goal, against: 'DC', faces, good, word: good ? 'Success' : 'Failure' }]
  }
  if (event.type === 'roll') {
    const parts = rollRows(event)
    const chance = event.use === 'chance'
    return [amount({ who: event.roller, target: null, kind: 'roll', what: ROLL_USES[event.use], title: capital(event.purpose), word: chance ? String(event.total) : event.ability ? `${event.total} ${capital(ABILITY_NAMES[event.ability])} lost` : `${event.total}${WORDS[event.use] ?? ''}` }, parts, event.total, event.note && `${event.note} chance that it goes wrong`, diceOf(event.die, event.results))]
  }
  if (event.type === 'damage') {
    // Plain damage that has just been rolled needs no second telling.
    const rows = event.parts.flatMap(damageRows).filter((p) => p.counts && p.value !== 0)
    if (rows.length < 2 && !event.parts.some((p) => p.work)) return []
    const parts = wholeParts(rows, event.amount)
    const label = [...new Set(event.parts.map((p) => p.label))].join(', ')
    return [amount({ who: event.source, target: there(event.target), kind: 'damage', what: event.parts.some((p) => p.work) ? event.critical ? 'Damage roll, critical' : 'Damage roll' : 'Damage', title: label, word: `${event.amount} damage` }, parts, event.amount, event.eased ? 'Changed by the difficulty.' : undefined, event.parts.flatMap((p) => (p.work ? diceOf(p.work.dice, p.work.results) : [])))]
  }
  return []
}

/** The rolls behind a hidden thing that was noticed, whoever has found it last. Nobody has to wait for them: whoever walks walks on. */
export function findsOf(event: GameEvent, content: Content): Throw[] {
  if (event.type !== 'found' || !event.check) return []
  const { who, check: { skill, dc: goal, ...own }, others = [], name } = event
  const title = capital(checkKind(content, skill)?.name ?? skill)
  return [...others, { ...own, who, success: true }].map(({ who, natural, bonus, total, parts, success: good }) => ({
    who, target: null, kind: 'check', what: 'Skill check', title, ...(who === event.who ? { note: name } : {}), natural, bonus, parts: wholeParts(parts, bonus), total, goal, against: 'DC',
    faces: facesOf({ goal, bonus, one: false, twenty: false }), good, word: who === event.who ? 'Found' : good ? 'Success' : 'Failure',
  }))
}

/**
 * The dice of everybody who sneaks, all that fell in the same moment: whoever could notice, and after them the hero who came closest to being noticed.
 * Only dice that are new. What the others have thrown stands in a note, and everything is in the log.
 */
export function creptThrows(events: readonly GameEvent[], state: GameState): Throw[] {
  const all = events.flatMap((e) => (e.type === 'crept' && e.thrown.length > 0 ? [e] : []))
  const spare = (e: (typeof all)[number]) => e.stealth.total - (e.perception.total - e.far)
  const worst = all.reduce<(typeof all)[number] | null>((a, b) => (a && spare(a) <= spare(b) ? a : b), null)
  if (!worst) return []
  const name = (id: string) => state.creatures[id]?.name ?? id
  // Several heroes against one guard: its die is new only for the first of them.
  const fresh = { stealth: all.some((e) => e.who === worst.who && e.thrown.includes('stealth')), perception: all.some((e) => e.by === worst.by && e.thrown.includes('perception')) }
  const { who, by, feet, far, stealth, perception, outcome, seen } = worst
  const others = (what: 'stealth' | 'perception', but: string) => {
    const rolls = new Map(all.filter((e) => e.thrown.includes(what) && (what === 'stealth' || e.seen)).map((e) => (what === 'stealth' ? [e.who, e.stealth.total] : [e.by, e.perception.total]) as [string, number]))
    return [...rolls].filter(([id]) => id !== but).map(([id, total]) => `${name(id)} ${total}`).join(', ')
  }
  const one = (roller: string, target: string | null, title: string, { natural, bonus, total, parts }: KeptRoll, goal: number, notes: string[], words: [string, string]): Throw[] => natural === 0 ? [] : [{
    who: roller, target, kind: 'check', what: 'Skill check', title, ...(notes.some(Boolean) ? { note: notes.filter(Boolean).join(' ') } : {}), natural, bonus, parts: wholeParts(parts, bonus), total, goal, against: 'DC',
    faces: facesOf({ goal, bonus, one: false, twenty: false }), good: total >= goal, word: total >= goal ? words[0] : words[1],
  }]
  const also = { stealth: others('stealth', who), perception: others('perception', by) }
  const distance = far > 0 ? `, ${far} less for ${feet} feet` : ''
  const heard = perception.total - far
  // A tie goes to whoever listens, so sneaking has to come out higher.
  const ours = fresh.stealth ? one(who, seen ? by : null, 'Stealth', stealth, heard + 1, [`To beat: Perception ${perception.total}${distance}.`, also.stealth && `Also: ${also.stealth}.`], ['Unnoticed', outcome === 'aware' ? 'Noticed' : 'Heard']) : []
  const theirs = fresh.perception && seen ? one(by, who, 'Perception', perception, stealth.total + far, [`Stealth ${stealth.total}${far > 0 ? `, ${far} more for ${feet} feet` : ''}.`, also.perception && `Also: ${also.perception}.`], [outcome === 'aware' ? 'Notices' : 'Suspicious', 'Nothing']) : []
  // Both are new: the first die says what to beat and gives nothing away, and the second one decides.
  if (ours.length > 0 && theirs.length > 0) {
    const { note: _, ...it } = theirs[0]!
    const notes = [far > 0 && `${far} less for ${feet} feet.`, also.perception && `Also: ${also.perception}.`].filter(Boolean).join(' ')
    return [{ ...it, goal: null, against: '', faces: 'h'.repeat(20), plain: true, good: true, word: `${heard} to beat`, ...(notes ? { note: notes } : {}) }, ...ours]
  }
  return [...theirs, ...ours]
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
