// Over whose head a speech bubble is. Only read from how the story stands: nothing about it is written down.
import { holds, isHere, type Reader } from './conditions.ts'
import type { DialogueDef } from './schema.ts'

/** Somebody whom the player should talk to. */
export interface Bubble { /** The character. */ who: string; /** The dialogue that says so. */ dialogue: string }

export const overWhom = (d: DialogueDef): string[] => d['speech-bubble']?.over ?? (d.voice === undefined ? [] : [d.voice])

/** Everybody who is there and has one, once each. */
export function bubblesOf<W>(reader: Reader<W>): Bubble[] {
  const found = new Map<string, Bubble>()
  for (const d of reader.content.all('dialogue')) {
    const bubble = d['speech-bubble']
    if (!bubble || (bubble.when && !holds(bubble.when, reader)) || (bubble.until && holds(bubble.until, reader))) continue
    for (const who of overWhom(d)) if (!found.has(who) && isHere(reader, who) && !reader.story.hostile.includes(who)) found.set(who, { who, dialogue: d.id })
  }
  return [...found.values()]
}
