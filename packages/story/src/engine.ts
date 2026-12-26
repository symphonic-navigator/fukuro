// The front door. Everything is a pure function of a game.
import { commit, type Commit } from './commit.ts'
import { isHere } from './conditions.ts'
import type { StoryContent } from './content.ts'
import { Draft, type Engine } from './draft.ts'
import { applyEffect, setFate, takeOffence } from './effects.ts'
import type { Host } from './host.ts'
import { journal, type JournalEntry } from './journal.ts'
import { closest, kindOf, type Json } from './names.ts'
import type { Problem } from './problems.ts'
import { loadGame, saveGame } from './save.ts'
import { FATES, type Effect, type FateName } from './schema.ts'
import { newStory, type Game, type Staged } from './state.ts'

/** Something that happened outside of a dialogue. The type is one of entered, attacked, fate, hostile, action, or an event of the game. */
export interface OutsideEvent { type: string; [field: string]: Json }
export interface Report<W> { /** The world after it happened. */ world: W; events: OutsideEvent[]; effects?: Effect[] }
export interface Next<W> { /** Null: nothing to do right now. */ action: Staged | null; game: Game<W> }

export interface Story<W> {
  readonly content: StoryContent
  readonly host: Host<W>
  start(world: W, options: { seed: number }): Commit<W>
  report(game: Game<W>, report: Report<W>): Commit<W>
  /** Takes the next staged action from the queue. What no longer makes sense is dropped on the way. */
  next(game: Game<W>): Next<W>
  /** False: they fall unconscious instead. */
  mayDie(game: Game<W>, character: string): boolean
  /** False: it cannot be sold, dropped or destroyed. */
  mayLose(game: Game<W>, item: string): boolean
  journal(game: Game<W>): JournalEntry[]
  save(game: Game<W>): string
  load(text: string): { game: Game<W>; notes: Problem[] }
}
const REPORTED = ['entered', 'attacked', 'fate', 'hostile', 'action']

export function createStory<W>({ content, host }: Engine<W>): Story<W> {
  const engine: Engine<W> = { content, host }

  function hear(draft: Draft<W>, event: OutsideEvent): void {
    const { type, ...fields } = event
    const main = host.party(draft.world).main
    if (type === 'attacked') {
      const [character, by] = [String(fields['character']), typeof fields['by'] === 'string' ? fields['by'] : main]
      const witnesses = Array.isArray(fields['witnesses']) ? (fields['witnesses'] as string[]) : host.witnesses(draft.world, character)
      draft.log('attacked', { ...fields, character, by, witnesses })
      return takeOffence(draft, character, by, witnesses)
    }
    if (type === 'fate') {
      const [character, is] = [String(fields['character']), fields['is'] as FateName]
      if (!FATES.includes(is)) return draft.problem('unknown-fate', `"${String(is)}" is no fate. Possible: ${FATES.join(', ')}.`)
      return setFate(draft, character, is, typeof fields['by'] === 'string' ? fields['by'] : null, typeof fields['cause'] === 'string' ? fields['cause'] : null, Array.isArray(fields['witnesses']) ? (fields['witnesses'] as string[]) : undefined)
    }
    if (type === 'hostile') return applyEffect(draft, fields['now'] === false ? { calm: String(fields['character']) } : { hostile: String(fields['character']) }, { source: 'report', asker: {} })
    if (type === 'action') {
      const [name, outcome] = [String(fields['action']), String(fields['outcome'])]
      const known = host.vocabulary.actions[name]
      if (!known?.outcomes.includes(outcome)) return draft.problem('unknown-outcome', known ? `${name} cannot end with "${outcome}". Possible: ${known.outcomes.join(', ')}.` : `There is no action "${name}".`)
      draft.log('action', { ...fields, action: name, outcome })
      if (draft.story.running?.start === name) draft.story.running = null
      return
    }
    if (type !== 'entered' && !(type in host.vocabulary.events)) {
      const names = [...REPORTED, ...Object.keys(host.vocabulary.events)]
      const guess = closest(type, names)
      return draft.problem('unknown-event', `Nobody declared the event "${type}".${guess ? ` Did you mean "${guess}"?` : ''}`)
    }
    draft.log(type, fields)
  }

  function applies(game: Game<W>, staged: Staged): boolean {
    const reader = new Draft(engine, game).reader()
    if (kindOf(staged.start) === 'dialogue') {
      const voice = content.find('dialogue', staged.start)?.voice
      return voice === undefined || isHere(reader, voice)
    }
    if (staged.start !== 'fight') return true
    const against = [staged.with['against'] ?? []].flat().flatMap((id) => content.members(String(id)))
    return against.length === 0 || against.some((c) => kindOf(c) !== 'character' || isHere(reader, c))
  }

  return {
    content, host,
    start(world, { seed }) {
      return commit(new Draft(engine, { story: newStory(content.fingerprint, seed), world }))
    },
    report(game, { world, events, effects = [] }) {
      const draft = new Draft(engine, game)
      draft.world = world
      const count = (w: W, item: string) => host.holdings(w).reduce((sum, h) => sum + (h.item === item ? h.count : 0), 0)
      for (const { id, story } of content.all('item')) {
        if (story && count(world, id) < count(game.world, id)) draft.problem('story-item-lost', `${id} must not get lost, but the game took it away. Ask mayLose() before.`, id)
      }
      for (const event of events) hear(draft, event)
      for (const effect of effects) applyEffect(draft, effect, { source: 'report', asker: {} })
      return commit(draft)
    },
    next(game) {
      if (game.story.running || game.story.staged.length === 0) return { action: null, game }
      const queue = [...game.story.staged]
      let action: Staged | null = null
      while (!action && queue.length > 0) {
        const first = queue.shift()!
        if (applies(game, first)) action = first
      }
      return { action, game: { ...game, story: { ...game.story, staged: queue, running: action } } }
    },
    mayDie: (_, character) => content.killable(character),
    mayLose: (_, item) => !(content.find('item', item)?.story ?? false),
    journal: (game) => journal(new Draft(engine, game).reader()),
    save: (game) => saveGame(game, host),
    load(text) {
      const { game, notes, changed } = loadGame(text, content, host)
      return { game: changed ? commit(new Draft(engine, game), true).game : game, notes }
    },
  }
}
