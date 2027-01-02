import { expect } from 'vitest'
import { Draft, readContent, type AnyHook, type Asker, type Condition, type Effect, type Game, type StoryContent, type Vocabulary } from '../src/index.ts'
import { applyEffect } from '../src/effects.ts'
import { evaluate, holds } from '../src/conditions.ts'
import { newStory } from '../src/state.ts'
import { parseDefinitions } from '../src/node.ts'
import { newWorld, referenceHost, type RefWorld, type WorldInput } from '../src/testing.ts'

export const WORDS: Partial<Vocabulary> = {
  skills: ['charm', 'spot'],
  kinds: { talking: ['charm'] },
  facts: { level: { kind: 'number' }, body: { kind: 'text', values: ['human', 'swarm'] }, traits: { kind: 'set', values: ['kind', 'cruel'] } },
  events: { found: { params: { what: 'text' } } },
}
/** Content from a text, which has to be flawless in its shape. */
export function contentOf(yaml: string, hooks: AnyHook[] = []): StoryContent {
  const { content, problems } = readContent({ definitions: parseDefinitions(yaml, 'test.yaml'), vocabulary: referenceHost(WORDS).vocabulary, hooks })
  expect(problems).toEqual([])
  return content
}
export const host = referenceHost(WORDS)
export const world = (input: WorldInput = {}): RefWorld => newWorld({ main: 'hero', party: ['hero', 'friend'], ...input })

/** A game that is not run by the engine: for conditions and effects on their own. */
export class Bench {
  readonly content: StoryContent
  draft: Draft<RefWorld>
  asker: Asker = { speaker: 'hero' }
  constructor(yaml: string, input: WorldInput = {}) {
    this.content = contentOf(yaml)
    const game: Game<RefWorld> = { story: newStory(this.content.fingerprint, 1), world: world(input) }
    this.draft = new Draft({ content: this.content, host }, game)
  }
  does(...effects: Effect[]): this {
    for (const effect of effects) applyEffect(this.draft, effect, { source: 'test', asker: this.asker })
    return this
  }
  asks(condition: Condition) {
    return evaluate(condition, this.draft.reader(this.asker))
  }
  test(condition: Condition): boolean {
    const { met } = this.asks(condition)
    // The short answer and the one with reasons never differ.
    expect(holds(condition, this.draft.reader(this.asker))).toBe(met)
    return met
  }
}
