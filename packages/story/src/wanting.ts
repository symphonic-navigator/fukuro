// Who has something to say and waits for a quiet moment. The log remembers it: from "wants-to-talk" until "talk" or "too-late".
import { evaluate, isHere, type Reader } from './conditions.ts'
import type { DialogueDef } from './schema.ts'

type Caller = DialogueDef & { voice: string; 'wants-to-talk': NonNullable<DialogueDef['wants-to-talk']> }
export const isCaller = (d: DialogueDef): d is Caller => d['wants-to-talk'] !== undefined && d.voice !== undefined

/** Somebody who wants to talk, and is there. */
export interface Wanting {
  dialogue: string
  /** The character who wants to. */
  who: string
  /** Everybody it cannot do without, "who" first. */
  people: string[]
  at: 'evening' | 'morning'
  onlyAtRest: boolean
  /** Where in the log it began. */
  since: number
}

export type Calling = 'not-yet' | 'waits' | 'over'
/** How far a dialogue is that somebody comes up with by themselves. */
export function callingOf<W>({ index }: Reader<W>, { id }: DialogueDef): Calling {
  if (index.with('talk', 'dialogue', id).length > 0 || index.with('too-late', 'dialogue', id).length > 0) return 'over'
  return index.with('wants-to-talk', 'dialogue', id).length > 0 ? 'waits' : 'not-yet'
}
interface Call { type: 'wants-to-talk' | 'too-late'; dialogue: string; who: string }
/** What has just changed about it: somebody has thought of something, or it is too late for it. */
export function callsOf<W>(reader: Reader<W>): Call[] {
  return reader.content.all('dialogue').filter(isCaller).flatMap((d): Call[] => {
    const now = callingOf(reader, d)
    if (now === 'over') return []
    const { when, until } = d['wants-to-talk']
    const late = until !== undefined && evaluate(until, reader).met
    const about = { dialogue: d.id, who: d.voice }
    if (now === 'waits') return late ? [{ type: 'too-late', ...about }] : []
    return !late && evaluate(when, reader).met ? [{ type: 'wants-to-talk', ...about }] : []
  })
}
/** Everybody who waits and is there, the most urgent first, then whoever has waited longest. */
export function wantingOf<W>(reader: Reader<W>): Wanting[] {
  const { content, index, story } = reader
  // Asked again and again by the interface, and mostly nobody wants anything.
  if (index.ofType('wants-to-talk').length === 0) return []
  return content.all('dialogue').filter(isCaller).filter((d) => callingOf(reader, d) === 'waits').flatMap((d) => {
    const wish = d['wants-to-talk']
    const people = [...new Set([d.voice, ...wish.with])]
    if (!people.every((c) => isHere(reader, c) && !story.hostile.includes(c))) return []
    return [{ urgent: wish.urgent, it: { dialogue: d.id, who: d.voice, people, at: wish.at, onlyAtRest: wish['only-at-rest'], since: index.with('wants-to-talk', 'dialogue', d.id)[0]!.n } }]
  }).sort((a, b) => b.urgent - a.urgent || a.it.since - b.it.since).map(({ it }) => it)
}
