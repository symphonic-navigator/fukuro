// Numbers of the story, ready to be shown: beside a portrait, on the page of a hero, and what an answer has done to people.
import type { Reaction, Regard } from '@fukuro/game'
import type { Regard as Known } from '@fukuro/story'
import { signed } from '@fukuro/ui'
import { characterOf } from '@fukuro/crpg'
import { namedBy, phraseOf, topicOf, towardOf, wayShown } from '../story/shown.ts'
import type { Tale } from '../story/tale.ts'

/** Whoever only reads the step gets no numbers at all, so that no page can give them away. */
export const regardFor = ({ state, name, as, value, range, step, good, steps }: Known): Regard => {
  const open = as === 'number'
  return { id: state, name, value: open ? value : null, min: open ? range?.[0] ?? 0 : 0, max: open ? range?.[1] ?? 100 : 0, step, good, steps: open ? [...steps].sort((a, b) => a.at - b.at) : [] }
}
/** What can be read about somebody of the scene at a place. */
export const regardsAt = (tale: Tale, at: 'talk' | 'sheet', id: string): Regard[] =>
  tale.story.regards(tale.now, at, characterOf(tale.now.world, id)).filter((it) => it.as === 'number' || it.step !== null).map(regardFor)

type Line = Reaction['lines'][number]
export function reactionsOf(tale: Tale): Reaction[] {
  const { content } = tale.story
  interface Person { id: string | null; name: string; lines: Line[]; deeds: Map<string, Reaction['deeds'][number]> }
  const people = new Map<string | null, Person>()
  for (const move of tale.moved) {
    const def = content.find('state', move.state)!
    const way = wayShown(tale.story, move.state, 'after-answer')
    if (way === 'step' && !(move.crossed && move.step)) continue
    const one: Person = people.get(move.of) ?? { id: move.of === null ? null : tale.creatureOf(move.of), name: move.of === null ? '' : namedBy(tale, move.of), lines: [], deeds: new Map() }
    people.set(move.of, one)
    const toward = towardOf(tale, move.toward)
    const known = way === 'number' ? tale.story.regards(tale.now, 'after-answer', move.of ?? tale.story.host.party(tale.now.world).main, move.toward ?? undefined).find((it) => it.state === move.state) : undefined
    one.lines.push({
      text: way === 'reaction' ? phraseOf(def, move.by, toward).text : way === 'step' ? `${topicOf(def, toward)}: ${move.step}` : topicOf(def, toward),
      by: way === 'number' ? signed(move.by) : null, good: move.good, now: known ? regardFor(known) : null, was: known ? move.was : null,
    })
    const minds = move.of === null ? undefined : content.find('character', move.of)?.minds[move.state]
    if (way !== 'step') for (const deed of move.deeds) { const by = minds?.[deed] ?? 0; one.deeds.set(deed, { name: content.settings.deeds[deed] ?? deed, good: def.better === 'neither' ? null : (by > 0) === (def.better === 'higher') }) }
  }
  return [...people.values()].filter((it) => it.lines.length > 0).map(({ deeds, ...it }) => ({ ...it, deeds: [...deeds.values()] }))
}
