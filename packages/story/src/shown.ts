// What players get to see of the numbers of a story. Only what `show` allows leaves here, and `pretends` is worked in already.
import { ownersOf, stepsOf, subjects, valueOf, type Reader } from './conditions.ts'
import { kindOf } from './names.ts'
import { questName } from './quests.ts'
import type { ShowPlace, ShowWay, StateDef } from './schema.ts'
import type { StoryEvent } from './state.ts'
import { partsOf, stepName, stepsAt } from './steps.ts'

/** Good or bad, seen by the player. Null: neither. */
export type Good = boolean | null
/** A number, as the player may read it. */
export interface Regard {
  state: string
  name: string
  /** Whose it is: a character, or null if it belongs to the whole party or the world. */
  of: string | null
  toward: string | null
  /** How the game wants to have it shown here. */
  as: ShowWay
  value: number
  range: [number, number] | null
  /** The name of the step it stands on, or of what lies between them. */
  step: string | null
  good: Good
  steps: { name: string; at: number; good: Good; on: boolean }[]
}
/** Something that has moved a number, as the player may know it. */
export interface Move {
  /** The place in the log. Later ones are higher. */
  n: number
  state: string
  of: string | null
  toward: string | null
  by: number
  /** What it was, and what it came to. */
  was: number
  value: number
  /** The name of the step it stands on by now. */
  step: string | null
  good: Good
  /** It has reached a step, or left one. */
  crossed: boolean
  /** Which deeds it was for. Empty: the story has moved it by itself. */
  deeds: string[]
  /** What the player did, in the words of the story. */
  because: string | null
}
export interface Learned { state: string; deed: string; name: string; by: number; good: Good }
export interface Foreseen { state: string; who: string; good: Good }

export const wayAt = (def: StateDef, at: ShowPlace): ShowWay | null => { const it = def.show.find((s) => s.at === at); return it ? it.as ?? (at === 'beside-answers' ? 'face' : 'number') : null }
const goodness = (def: StateDef, sign: number): Good => (sign === 0 || def.better === 'neither' ? null : def.better === 'higher' ? sign > 0 : sign < 0)
/** What the player is made to believe. */
export function seenAs<W>(r: Reader<W>, def: StateDef, owner: string): (value: number) => number {
  const { of, toward } = partsOf(owner)
  const it = def.pretends.find((p) => (p.of === undefined || subjects(r, p.of).includes(of)) && (p.toward === undefined || (toward !== null && subjects(r, p.toward).includes(toward))))
  return (value) => Math.min(it?.['at-most'] ?? Infinity, Math.max(it?.['at-least'] ?? -Infinity, value))
}
const whose = (def: StateDef, owner: string) => (def.owner === 'pair' || def.owner === 'character' || def.owner === 'faction' ? partsOf(owner) : { of: null, toward: null })

function regardOf<W>(r: Reader<W>, def: StateDef, owner: string, as: ShowWay): Regard {
  const value = seenAs(r, def, owner)(valueOf(r, def, owner) as number)
  const on = stepsAt(def, value, stepsOf(r, def, owner))
  const up = def.steps.some((s) => on.includes(s.id) && s.from > s.until)
  return {
    state: def.id, name: def.name ?? def.summary, ...whose(def, owner), as, value, range: def.range ?? null, step: stepName(def, on) ?? null, good: goodness(def, on.length === 0 ? 0 : up ? 1 : -1),
    steps: def.steps.map((s) => ({ name: s.name, at: s.from, good: goodness(def, s.from - s.until), on: on.includes(s.id) })),
  }
}
/** What can be read about somebody at a place: their own numbers, and those towards somebody else. What belongs to everybody stands with the main character. */
export function regardsOf<W>(r: Reader<W>, at: ShowPlace, of: string, toward: string): Regard[] {
  const { main } = r.host.party(r.world)
  return r.content.all('state').flatMap((def) => {
    const as = def.kind === 'number' ? wayAt(def, at) : null
    if (as === null || def.owner === 'faction' || (def.owner !== 'pair' && def.owner !== 'character' && of !== main)) return []
    return ownersOf(r, def, of, toward).map((owner) => regardOf(r, def, owner, as))
  })
}

// ---- what has moved ----

/** What somebody can remember of it. */
function reasonOf<W>(r: Reader<W>, event: StoryEvent, chosen: StoryEvent | undefined): string | null {
  const source = String(event['source'])
  if (kindOf(source) === 'quest') { const quest = r.content.find('quest', source); return quest ? questName(r.story, quest) : null }
  if (kindOf(source) === 'reaction' || source === 'report') return null
  const left = r.index.ofType('left').findLast((e) => e.n < event.n)
  const option = chosen && !(left && left.n > chosen.n) ? r.content.option(String(chosen['option']))?.option : undefined
  return option?.summary ?? null
}
/** Every move that the player may know of, oldest first. What one answer has done to somebody is one move. */
export function movesOf<W>(r: Reader<W>, since = 0): Move[] {
  const chosen = r.index.ofType('chosen')
  const found = new Map<string, Move>()
  for (const event of r.index.ofType('moved')) {
    if (event.n <= since) continue
    const def = r.content.find('state', String(event['state']))
    if (!def || def.show.length === 0) continue
    const owner = String(event['owner'])
    const seen = seenAs(r, def, owner)
    const [by, value] = [Number(event['by']), Number(event['value'])]
    const shown = seen(value) - seen(value - by)
    if (shown === 0) continue
    const last = chosen.findLast((e) => e.n < event.n)
    const because = reasonOf(r, event, last)
    const key = JSON.stringify([last?.n ?? 0, because, owner, def.id])
    const before = found.get(key)
    const deeds = typeof event['deed'] === 'string' ? [event['deed']] : []
    const total = (before?.by ?? 0) + shown
    found.set(key, {
      n: event.n, state: def.id, ...whose(def, owner), by: total, was: before?.was ?? seen(value - by), value: seen(value), step: stepName(def, stepsAt(def, seen(value), stepsOf(r, def, owner))) ?? null, good: goodness(def, total), because,
      crossed: (before?.crossed ?? false) || event['crossed'] === true, deeds: [...new Set([...(before?.deeds ?? []), ...deeds])],
    })
  }
  return [...found.values()].filter((m) => m.by !== 0)
}
/** Which deeds the player has seen somebody mind. */
export function learnedOf<W>(r: Reader<W>, character: string): Learned[] {
  const minds = r.content.find('character', character)?.minds ?? {}
  const known = new Set(movesOf(r).filter((m) => m.of === character).flatMap((m) => m.deeds.map((deed) => `${m.state} ${deed}`)))
  return Object.entries(minds).flatMap(([state, deeds]) => {
    const def = r.content.find('state', state)
    return def ? Object.entries(deeds).filter(([deed, by]) => by !== 0 && known.has(`${state} ${deed}`)).map(([deed, by]) => ({ state, deed, name: r.content.settings.deeds[deed] ?? deed, by, good: goodness(def, by) })) : []
  })
}
/** Who would be moved by what is about to be said, as far as the player can know. `whole`: everything it would do. */
export function foreseenOf<W>(r: Reader<W>, whole: readonly { state: string; owner: string; by: number; deed?: string }[]): Foreseen[] {
  const { main } = r.host.party(r.world)
  const sums = new Map<string, { def: StateDef; owner: string; by: number }>()
  for (const { state, owner, by, deed } of whole) {
    const def = r.content.find('state', state)
    const how = def?.show.find((s) => s.at === 'beside-answers')
    const { of, toward } = partsOf(owner)
    if (!def || !how || !['pair', 'character'].includes(def.owner) || (toward !== null && toward !== main && toward !== r.asker.speaker)) continue
    if (how.when === 'learned' && !(deed !== undefined && learnedOf(r, of).some((it) => it.state === state && it.deed === deed))) continue
    const key = `${state} ${owner}`
    sums.set(key, { def, owner, by: (sums.get(key)?.by ?? 0) + by })
  }
  return [...sums.values()].flatMap(({ def, owner, by }) => {
    const [now, seen] = [valueOf(r, def, owner) as number, seenAs(r, def, owner)]
    const [low, high] = def.range ?? [-Infinity, Infinity]
    const shown = seen(Math.min(high, Math.max(low, now + by))) - seen(now)
    return shown === 0 ? [] : [{ state: def.id, who: partsOf(owner).of, good: goodness(def, shown) }]
  })
}
