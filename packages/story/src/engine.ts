// The front door. Everything is a pure function of a game.
import { commit, type Commit } from './commit.ts'
import { isHere, ownersOf, valueOf } from './conditions.ts'
import type { StoryContent } from './content.ts'
import { Conversations, type HelpView, type OptionTrace, type Step, type Talk } from './dialogue.ts'
import { Draft, handed, readerOf, type Engine } from './draft.ts'
import { applyEffect, setFate, takeOffence } from './effects.ts'
import type { Host } from './host.ts'
import { journal, type JournalEntry } from './journal.ts'
import { closest, kindOf, type Json } from './names.ts'
import { decide, type Interaction, type Verdict } from './preflight.ts'
import type { Problem } from './problems.ts'
import { loadGame, saveGame } from './save.ts'
import { FATES, isQuestItem, mustStay, type Effect, type FateName, type ShowPlace } from './schema.ts'
import { textsOf } from './texts.ts'
import { openShop, type Shop } from './shop.ts'
import { learnedOf, movesOf, regardsOf, type Foreseen, type Learned, type Move, type Regard } from './shown.ts'
import { newStory, type Game, type Staged } from './state.ts'
import { bubblesOf, type Bubble } from './bubbles.ts'
import { filler } from './fill.ts'
import { brokenBy, type Broken } from './breaking.ts'
import { wantingOf, type Wanting } from './wanting.ts'

/** Something that happened outside of a dialogue. The type is one of entered, attacked, fate, hostile, action, or an event of the game. */
export interface OutsideEvent { type: string; [field: string]: Json }
export interface Report<W> { /** The world after it happened. */ world: W; events: OutsideEvent[]; effects?: Effect[]; /** Who of the party has brought it about: the "speaker" of barks. */ by?: string; /** Items that were used up by what they are there for, such as a key by its lock. Those may be gone although they matter for the story. */ spent?: readonly string[] }
export interface Next<W> { /** Null: nothing to do right now. */ action: Staged | null; game: Game<W> }

export interface Story<W> {
  readonly content: StoryContent
  readonly host: Host<W>
  start(world: W, options: { seed: number }): Commit<W>
  report(game: Game<W>, report: Report<W>): Commit<W>
  /** May they? Changes nothing, so an interface may ask at any time. */
  preflight(game: Game<W>, interaction: Interaction): Verdict
  /** Tries on a copy what the quests of the player would make of it: those that would fail, each with what the author wants to say beforehand. It sees what fails at once, not what can no longer be done later. Changes nothing. */
  foresee(game: Game<W>, report: Report<W>): Broken[]
  /** What a merchant has on the shelf right now, and by which numbers. Changes nothing. "by" is who trades. */
  shop(game: Game<W>, merchant: string, by?: string): { open: true; shop: Shop } | { open: false; because: string }
  /** The merchant a character is, if they are one. */
  merchantOf(character: string): string | null
  /** With a character, or a dialogue by its ID. */
  talk(game: Game<W>, it: { with: string; by?: string; player?: string }): Step<W>
  /** Who has something to say and is there, the most urgent first. talk() with the dialogue begins it. Those who may not talk now are left out. */
  wanting(game: Game<W>, by?: string): Wanting[]
  /** Who has a speech bubble over their head right now ("speech-bubble" of a dialogue), everybody once. talk() with the character begins it. Those who would not answer are left out. */
  bubbles(game: Game<W>, by?: string): Bubble[]
  /** An option by its ID, or by the name in front of the stamp. */
  choose(talk: Talk<W>, option: string, how?: { roller?: string; with?: readonly string[] }): Step<W>
  /** The roll of an option before it falls: how good it looks, and what could help. Changes nothing. Null: it asks for no roll. */
  help(talk: Talk<W>, option: string, how?: { roller?: string | undefined; with?: readonly string[] }): HelpView | null
  /** After "failed": pays for another roll, or lets the failure stand. */
  again(talk: Talk<W>, how?: { with?: readonly string[] }): Step<W>
  stand(talk: Talk<W>): Step<W>
  answer(talk: Talk<W>, answer: string): Step<W>
  /** Walks away in the middle. What happened so far stays. */
  leave(talk: Talk<W>): Step<W>
  resume(game: Game<W>): Step<W> | null
  /** What a state of the world, the party or the player says right now. Undefined for states of characters, and for unknown ones. */
  value(game: Game<W>, state: string): Json | undefined
  /** What the player may read about somebody at a place: their own numbers, and those towards somebody else, who is the main character unless named. */
  regards(game: Game<W>, at: ShowPlace, of: string, toward?: string): Regard[]
  /** What has moved such numbers, oldest first. `since`: only what is later in the log. */
  moves(game: Game<W>, since?: number): Move[]
  /** The deeds of which the player has seen that somebody minds them. */
  learned(game: Game<W>, character: string): Learned[]
  /** Option → who would mind it, as far as the player can know. Options nobody minds are left out. */
  foreseen(talk: Talk<W>): Record<string, Foreseen[]>
  /** For authors: what became of every option at this point, and why. */
  why(talk: Talk<W>): OptionTrace[]
  /** Takes the next staged action from the queue. What no longer makes sense is dropped on the way. */
  next(game: Game<W>): Next<W>
  /** The running action went wrong: as if nobody had asked for it. A conversation that waits for it is over. */
  giveUp(game: Game<W>): Game<W>
  /** False: they fall unconscious instead. */
  mayDie(game: Game<W>, character: string): boolean
  /** False: it cannot be sold, dropped or destroyed. */
  mayLose(game: Game<W>, item: string): boolean
  /** Whether players see it as a quest item, with a mark and among its kind. */
  isQuestItem(item: string): boolean
  journal(game: Game<W>): JournalEntry[]
  /** Every text a player can read, by its permanent ID. */
  texts(): { id: string; text: string; voice?: string }[]
  save(game: Game<W>): string
  load(text: string): { game: Game<W>; notes: Problem[] }
}
const REPORTED = ['entered', 'attacked', 'fate', 'hostile', 'action']

export function createStory<W>({ content, host, asked }: Engine<W>): Story<W> {
  const engine: Engine<W> = { content, host, asked }
  const talks = new Conversations(engine)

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
      const { running, open } = draft.story
      if (running?.start !== name) return
      draft.story.running = null
      if (open?.waiting?.staged !== running.id) return
      const to = open.waiting.then[outcome] ?? open.waiting.then[known.otherwise?.[outcome] ?? outcome]
      if (to === undefined) draft.problem('unknown-outcome', `The conversation at ${open.node} does not say what comes after "${outcome}".`, open.dialogue)
      if (to !== undefined && to !== 'end') draft.story.open = { ...open, node: to, waiting: null }
      else {
        draft.story.open = null
        draft.log('left', { dialogue: open.dialogue, early: false })
      }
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
    const reader = readerOf(engine, game)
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
    report(game, { world, events, effects = [], by, spent = [] }) {
      const draft = new Draft(engine, game)
      draft.world = world
      draft.by = by ?? null
      const count = (w: W, item: string) => host.holdings(w).reduce((sum, h) => sum + (h.item === item ? h.count : 0), 0)
      for (const item of content.all('item')) {
        const { id } = item
        if (mustStay(item) && !spent.includes(id) && count(world, id) < count(game.world, id)) draft.problem('story-item-lost', `${id} must not get lost, but the game took it away. Ask mayLose() before.`, id)
      }
      for (const event of events) hear(draft, event)
      for (const effect of effects) applyEffect(draft, effect, { source: 'report', asker: {} })
      return commit(draft)
    },
    next(game) {
      // An open conversation goes on first.
      if (game.story.running || game.story.staged.length === 0 || (game.story.open && !game.story.open.waiting)) return { action: null, game }
      const queue = [...game.story.staged]
      let action: Staged | null = null
      while (!action && queue.length > 0) {
        const first = queue.shift()!
        if (applies(game, first)) action = first
      }
      // Conversations are started with talk(), and nobody reports their end.
      const running = action && kindOf(action.start) === 'dialogue' ? null : action
      let after: Game<W> = { ...game, story: { ...game.story, staged: queue, running } }
      const waiting = after.story.open?.waiting
      if (waiting && running?.id !== waiting.staged && !queue.some((s) => s.id === waiting.staged)) after = talks.abandon(after)
      return { action, game: after }
    },
    giveUp(game) {
      const { running, open } = game.story
      const after = { ...game, story: { ...game.story, running: null } }
      return running && open?.waiting?.staged === running.id ? talks.abandon(after) : after
    },
    preflight: (game, interaction) => decide(new Draft(engine, game), interaction),
    foresee(game, told) {
      const fill = filler(host, content, game.world, host.party(game.world).main)
      return brokenBy(content, game.story, this.report(game, told).game.story).map((it) => ({ ...it, warning: it.warning && fill(it.warning), because: it.because && fill(it.because) }))
    },
    shop(game, merchant, by) {
      if (!content.has(merchant)) return { open: false, because: `There is no ${merchant}.` }
      const verdict = decide(new Draft(engine, game), { on: 'trade', with: merchant, ...(by === undefined ? {} : { by }) })
      if (verdict.verdict === 'forbid') return { open: false, because: verdict.because }
      if (verdict.verdict === 'redirect') return { open: false, because: content.get('dialogue', verdict.dialogue).summary }
      return { open: true, shop: openShop(new Draft(engine, game), merchant, by) }
    },
    merchantOf: (character) => content.all('merchant').find((m) => m.character === character)?.id ?? null,
    talk: (game, it) => talks.talk(game, it),
    wanting: (game, by) => wantingOf(readerOf(engine, game)).filter((w) => talks.mayBegin(game, { with: w.dialogue, ...(by === undefined ? {} : { by }) })),
    bubbles: (game, by) => bubblesOf(readerOf(engine, game)).filter((b) => talks.answers(game, { with: b.who, ...(by === undefined ? {} : { by }) })),
    choose: (talk, option, how) => talks.choose(talk, option, how),
    help: (talk, option, how) => talks.help(talk, option, how),
    again: (talk, how) => talks.again(talk, how),
    stand: (talk) => talks.stand(talk),
    answer: (talk, answer) => talks.answer(talk, answer),
    leave: (talk) => talks.leave(talk),
    resume: (game) => talks.resume(game),
    value(game, id) {
      const def = content.find('state', id)
      if (!def || (def.owner !== 'world' && def.owner !== 'party' && def.owner !== 'player')) return undefined
      const reader = readerOf(engine, game)
      return valueOf(reader, def, ownersOf(reader, def, undefined)[0]!)
    },
    regards: (game, at, of, toward) => regardsOf(readerOf(engine, game), at, of, toward ?? host.party(game.world).main),
    moves: (game, since) => movesOf(readerOf(engine, game), since),
    learned: (game, character) => learnedOf(readerOf(engine, game), character),
    foreseen: (talk) => talks.foreseen(talk),
    why: (talk) => talk.trace,
    mayDie: (_, character) => content.killable(character),
    mayLose: (_, item) => !mustStay(content.find('item', item)),
    isQuestItem: (item) => isQuestItem(content.find('item', item)),
    journal: (game) => journal(readerOf(engine, game)),
    texts: () => textsOf(content),
    save: (game) => saveGame(game, host),
    load(text) {
      const { game: saved, notes, changed } = loadGame(text, content, host)
      const { open } = saved.story
      const game = open && !talks.exists(open.dialogue, open.node) ? talks.abandon(saved) : saved
      return { game: changed ? commit(new Draft(engine, game), true).game : handed(engine, game), notes }
    },
  }
}
