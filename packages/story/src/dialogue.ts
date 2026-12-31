// Conversations. They run on a working copy; only their end, or a boundary, makes anything real.
import { commit, type Commit } from './commit.ts'
import { evaluate, ownersOf, refusal, say, type Asker, type Explanation } from './conditions.ts'
import { pick, type NodeHome, type StoryContent } from './content.ts'
import { Draft, type Engine } from './draft.ts'
import { applyEffect, doDeed, mindersOf, type EffectContext } from './effects.ts'
import type { CheckOutcome, CheckRequest, Help, Outlook, Question } from './host.ts'
import { filler } from './fill.ts'
import { hash, keyOf, kindOf, nameOf, sameId } from './names.ts'
import { decide } from './preflight.ts'
import type { Problem } from './problems.ts'
import { mayWrite, runHook } from './run-hook.ts'
import { stepsInWith } from './rolled.ts'
import { doersOf, saidBy, type ContributionDef, type DialogueDef, type HookUse, type Line, type OptionDef } from './schema.ts'
import { foreseenOf, type Foreseen } from './shown.ts'
import type { Game } from './state.ts'
import { isDeed } from './texts.ts'
import { wantingOf } from './wanting.ts'

export interface CheckView {
  skill: string
  dc?: number
  roller: string
  chance?: number
  bonus?: number
  /** A natural 1, or a natural 20, has an outcome of its own. */
  one?: true
  twenty?: true
  /** If the player may choose who rolls. */
  choices?: ({ roller: string; chance?: number; bonus?: number } | { roller: string; because: string })[]
}
export interface OptionView {
  id: string
  text: string
  state: 'open' | 'locked'
  /** Why it is locked. Null if the game director wants no reasons. */
  because: string | null
  label?: string
  /** It ends the conversation. */
  leave: boolean
  /** The hero does it, and does not say it. */
  deed?: true
  check?: CheckView
}
export interface DialogueView {
  dialogue: string
  node: string
  /** The character of the player who talks. */
  speaker: string
  /** Who talks to them. */
  voice: string | null
  lines: { id: string; voice: string | null; text: string; /** Character → what they do meanwhile. Only for the eyes. */ gestures?: Record<string, string>; /** Character, or `everyone` → the face they make from here on. Only for the eyes. */ moods?: Record<string, string> }[]
  options: OptionView[]
}
/** For authors: what became of an option, and why. */
export interface OptionTrace { option: string; is: 'open' | 'locked' | 'hidden' | 'spent' | 'removed'; reasons: Explanation[]; by: string[] }

/** A conversation at one moment. Plain JSON, but not to be saved: save "base". */
export interface Talk<W> {
  /** The game at the last commit. */
  base: Game<W>
  draft: Game<W>
  at: { dialogue: string; node: string }
  speaker: string
  player: string
  /** Options picked in this conversation. */
  picked: string[]
  roller: string | null
  view: DialogueView
  trace: OptionTrace[]
  /** Options that hooks and contributions brought along. */
  extra: { option: OptionDef; contribution: string | null }[]
  pending: { option: string; roller: string | null; answers: string[]; with: string[]; rolls: number[] } | null
  /** A roll that has failed and could be thrown again: see again() and stand(). */
  tried?: { option: string; roller: string | null; with: string[]; rolls: number[]; outcome: Rolled<W> } | null
}
type Rolled<W> = Extract<CheckOutcome<W>, { status: 'rolled' }>
/** A roll before it falls, with everything that helps. Numbers are left out where the game does not show them. */
export interface HelpView {
  option: string
  skill: string
  roller: string
  dc?: number
  bonus?: number
  chance?: number
  /** With the best choice. */
  best?: number
  given: Help[]
  /** `on`: it is chosen. `more`: what it adds to the chance now, or would take from it. */
  offers: (Help & { on: boolean; more?: number })[]
  /** Ids of the best choice. */
  choice: string[]
  /** What is chosen and can really be done, in order. */
  with: string[]
  /** Why nothing helps, if the author says so. */
  because?: string
  /** Somebody on the other side pays attention to such things. */
  notices: string[]
  /** What another roll would be paid with. Null: there is none. */
  again: { name: string; left: number; most: number } | null
}
/** "commit" is there if a boundary was passed. "problems" are faults of the content that the engine survived. */
export type Step<W> =
  | { status: 'talking'; talk: Talk<W>; commit?: Commit<W>; problems: Problem[] }
  | { status: 'question'; talk: Talk<W>; question: Question }
  /** The roll went wrong, and another one can be paid for: again() or stand(). Nothing is written down yet. */
  | { status: 'failed'; talk: Talk<W>; roll: { check: string; skill: string; dc: number; roller: string; success: false; natural: number; bonus: number; total: number; critical?: string; helps?: string[] }; again: { name: string; left: number; most: number } }
  /** Something else comes first, such as a fight: story.next(), then report(), then resume(). */
  | { status: 'paused'; commit: Commit<W> }
  | { status: 'ended'; commit: Commit<W> }
  | { status: 'rejected'; reason: Explanation; because: string }

/** What stays the same within a conversation, and what it carries along. */
interface Thread { dialogue: DialogueDef; speaker: string; player: string; picked: string[]; roller: string | null; /** What the narrator tells first, because somebody else has rolled. */ bridge?: { id: string; text: string } | undefined }
type Extra = Talk<unknown>['extra'][number]

const CONTINUE = 'continue'
const LEAVE = 'leave'
export const rejected = (code: string, because: string): Extract<Step<never>, { status: 'rejected' }> => ({ status: 'rejected', reason: refusal(code, because), because })

export class Conversations<W> {
  readonly engine: Engine<W>
  readonly content: StoryContent
  constructor(engine: Engine<W>) {
    this.engine = engine
    this.content = engine.content
  }

  // ---- beginning and ending ----

  talk(game: Game<W>, it: { with: string; by?: string; player?: string }): Step<W> {
    if (game.story.open) return rejected('busy', 'Another conversation is still open.')
    const draft = new Draft(this.engine, game)
    const opening = this.#opening(draft, game, it)
    if ('status' in opening) return opening
    const { thread, start } = opening
    draft.log('talk', { dialogue: thread.dialogue.id, who: thread.speaker, player: thread.player })
    return this.#enter(draft, thread, start.to, null)
  }
  /** Whether somebody would talk right now, whatever it is about. Begins nothing. */
  answers(game: Game<W>, it: { with: string; by?: string; player?: string }): boolean {
    return !game.story.open && !('status' in this.#opening(new Draft(this.engine, game), game, it))
  }
  #opening(draft: Draft<W>, game: Game<W>, it: { with: string; by?: string; player?: string }): { thread: Thread; start: DialogueDef['start'][number] } | Extract<Step<W>, { status: 'rejected' }> {
    const verdict = decide(draft, { on: 'talk', ...it })
    if (verdict.verdict === 'forbid') return { status: 'rejected', reason: verdict.reason, because: verdict.because }
    // Whoever has something on their mind says that first.
    const own = () => wantingOf(draft.reader()).find((w) => w.who === it.with && !w.onlyAtRest && this.mayBegin(game, { ...it, with: w.dialogue }))?.dialogue
    const id = verdict.verdict === 'redirect' ? verdict.dialogue : kindOf(it.with) === 'dialogue' ? it.with : own() ?? this.content.find('character', it.with)?.dialogue
    const dialogue = id === undefined ? undefined : this.content.find('dialogue', id)
    if (!dialogue) return rejected('nothing-to-say', `${this.content.nameOf(it.with)} has nothing to say.`)
    const speaker = it.by ?? this.engine.host.party(game.world).main
    const thread: Thread = { dialogue, speaker, player: it.player ?? 'player', picked: [], roller: null }
    const start = this.#startOf(draft, thread)
    if (!start) return rejected('nothing-to-say', `${this.content.nameOf(it.with)} has nothing to say right now.`)
    return { thread, start }
  }
  #startOf(draft: Draft<W>, thread: Thread): DialogueDef['start'][number] | undefined {
    return thread.dialogue.start.find((s) => !s.when || evaluate(s.when, draft.reader(this.#asker(thread))).met)
  }
  /** Whether a dialogue could begin right now, without beginning it. */
  mayBegin(game: Game<W>, it: { with: string; by?: string; player?: string }): boolean {
    const dialogue = this.content.find('dialogue', it.with)
    if (!dialogue || game.story.open) return false
    const draft = new Draft(this.engine, game)
    if (decide(draft, { on: 'talk', ...it }).verdict !== 'allow') return false
    return this.#startOf(draft, { dialogue, speaker: it.by ?? this.engine.host.party(game.world).main, player: it.player ?? 'player', picked: [], roller: null }) !== undefined
  }
  /** Goes on after a fight, or after loading. Null if there is nothing to go on with. */
  resume(game: Game<W>): Step<W> | null {
    const { open } = game.story
    if (!open || open.waiting) return null
    const dialogue = this.content.find('dialogue', open.dialogue)
    if (!dialogue) return null
    return this.#enter(new Draft(this.engine, game), { dialogue, speaker: open.speaker, player: open.player, picked: open.picked, roller: open.roller }, open.node, null, true, undefined, undefined, true)
  }
  leave(talk: Talk<W>): Step<W> {
    return this.#end(new Draft(this.engine, talk.draft), this.#thread(talk), true, talk)
  }
  /** Ends an open conversation whose node is gone or whose fight never came. */
  abandon(game: Game<W>): Game<W> {
    const { open } = game.story
    if (!open) return game
    const draft = new Draft(this.engine, game)
    const dialogue = this.content.find('dialogue', open.dialogue)
    draft.story.open = null
    draft.log('left', { dialogue: open.dialogue, early: true })
    for (const effect of dialogue?.early.effects ?? []) applyEffect(draft, effect, { source: open.dialogue, asker: { speaker: open.speaker, player: open.player } })
    return draft.finish()
  }
  exists(dialogue: string, node: string): boolean {
    const def = this.content.find('dialogue', dialogue)
    return def !== undefined && this.#find(def, null, node) !== undefined
  }

  #end(draft: Draft<W>, thread: Thread, early: boolean, talk: { base: Game<W> } | null): Extract<Step<W>, { status: 'ended' }> {
    draft.story.open = null
    draft.log('left', { dialogue: thread.dialogue.id, early })
    if (early) for (const effect of thread.dialogue.early.effects) applyEffect(draft, effect, this.#context(thread, thread.dialogue.id))
    return { status: 'ended', commit: this.#commit(draft, talk?.base ?? draft.base) }
  }
  /** Commits against the last commit, however many steps lie between. */
  #commit(draft: Draft<W>, base: Game<W>): Commit<W> {
    const { problems } = draft
    const whole = Draft.over(this.engine, base, draft.finish())
    const result = commit(whole)
    return { ...result, problems: [...problems, ...result.problems] }
  }

  // ---- nodes ----

  #find(dialogue: DialogueDef, from: ContributionDef | null, ref: string): NodeHome | undefined {
    const own = from && pick(from.nodes, ref)
    if (own) return { node: own, dialogue: null, contribution: from }
    const node = pick(dialogue.nodes, ref)
    return node ? { node, dialogue, contribution: null } : this.content.node(ref)
  }
  #enter(draft: Draft<W>, thread: Thread, ref: string, from: ContributionDef | null, resuming = false, base: Game<W> = draft.base, before?: Commit<W>, anew = false): Step<W> {
    if (ref === 'end') return this.#end(draft, thread, false, { base })
    const home = this.#find(thread.dialogue, from, ref)
    if (!home) {
      draft.problem('unknown-node', `There is no node "${ref}" to go to.`, thread.dialogue.id)
      return this.#end(draft, thread, true, { base })
    }
    const { node } = home
    if (node.commit && !resuming) {
      draft.story.open = { dialogue: thread.dialogue.id, node: node.id, speaker: thread.speaker, player: thread.player, picked: thread.picked, roller: thread.roller, waiting: null }
      const done = this.#commit(draft, base)
      return this.#enter(new Draft(this.engine, done.game), thread, node.id, home.contribution, true, done.game, done)
    }
    for (const effect of node.effects) applyEffect(draft, effect, this.#context(thread, node.id))
    for (const use of [...node.hooks, ...this.#touching(thread.dialogue, home).filter((c) => !c.when || evaluate(c.when, draft.reader(this.#asker(thread))).met).flatMap((c) => c.hooks)]) this.#hear(draft, thread, use, 'reached', node.id)
    const { view, trace, extra } = this.#view(draft, thread, home, anew)
    const shown = (state: 'open' | 'locked') => view.options.filter((o) => o.state === state && o.id !== CONTINUE && o.id !== LEAVE).map((o) => o.id)
    draft.log('said', { dialogue: thread.dialogue.id, node: node.id, open: shown('open'), locked: shown('locked'), lines: view.lines.map((l) => l.id) })
    const { problems } = draft
    return {
      status: 'talking', problems, ...(before ? { commit: before } : {}),
      talk: { base, draft: draft.finish(), at: { dialogue: thread.dialogue.id, node: node.id }, speaker: thread.speaker, player: thread.player, picked: thread.picked, roller: thread.roller, view, trace, extra, pending: null },
    }
  }

  /** `anew`: it goes on after a break, and whoever plays has nothing before their eyes any more. */
  #view(draft: Draft<W>, thread: Thread, home: NodeHome, anew: boolean): { view: DialogueView; trace: OptionTrace[]; extra: Extra[] } {
    const { node } = home
    const { dialogue } = thread
    const { settings } = this.content
    const reader = draft.reader(this.#asker(thread))
    interface Candidate { option: OptionDef; contribution: ContributionDef | null; generated: boolean; text: string; lock: string | null; removed: boolean; by: string[] }
    const candidate = (option: OptionDef, contribution: ContributionDef | null, generated = false): Candidate => ({ option, contribution, generated, text: option.text, lock: null, removed: false, by: contribution ? [contribution.id] : [] })
    const list: Candidate[] = node.options.map((option) => candidate(option, home.contribution))
    // New options come before the way out.
    const insert = (more: Candidate[]) => {
      const at = list.findIndex((c) => c.option.leave)
      list.splice(at < 0 ? list.length : at, 0, ...more)
    }
    /** The one an ID means, unless it is protected. */
    const touch = (id: string, by: string): Candidate | undefined => {
      const found = list.find((c) => sameId(c.option.id, id))
      if (!found || (!found.option.leave && !found.option.protected)) return found
      draft.problem('protected', `${by} wants to change ${found.option.id}, which is protected.`, by)
      return undefined
    }
    const runHooks = (uses: readonly HookUse[], from: ContributionDef | null) => {
      for (const use of uses) runHook(draft, use, 'options', reader, (hook, base) => {
        if (hook.at !== 'options') return
        const [offers, withdrawn, locks]: [Candidate[], string[], [string, string][]] = [[], [], []]
        hook.run({
          ...base,
          offer: ({ key, text, summary, effects = [], to, leave = false }) => {
            mayWrite(this.content, hook, effects, hook.reads)
            offers.push(candidate({ id: `${hook.name}:${key}`, text, effects, hooks: [], leave, protected: false, ...(summary === undefined ? {} : { summary }), ...(to === undefined ? {} : { to }) }, from, true))
          },
          withdraw: (id) => void withdrawn.push(id),
          lock: (id, because) => void locks.push([id, because]),
        })
        insert(offers)
        for (const id of withdrawn) { const c = touch(id, hook.name); if (c) { c.removed = true; c.by.push(hook.name) } }
        for (const [id, because] of locks) { const c = touch(id, hook.name); if (c) { c.lock = because; c.by.push(hook.name) } }
      })
    }
    runHooks(node.hooks, home.contribution)
    for (const c of this.#touching(dialogue, home)) {
      if (c.when && !evaluate(c.when, reader).met) continue
      insert(c.add.map((option) => candidate(option, c)))
      for (const id of c.remove) { const it = touch(id, c.id); if (it) { it.removed = true; it.by.push(c.id) } }
      for (const { option, because } of c.lock) { const it = touch(option, c.id); if (it) { it.lock = because; it.by.push(c.id) } }
      for (const { option, text } of c.reword) { const it = touch(option, c.id); if (it) { it.text = text; it.by.push(c.id) } }
      for (const { option, by } of c.replace) {
        const it = touch(option, c.id)
        if (it && !it.removed) { it.removed = true; it.by.push(c.id); list.splice(list.indexOf(it), 0, candidate(by, c)) }
      }
      runHooks(c.hooks, c)
    }

    const told = filler(this.engine.host, this.content, draft.world, thread.speaker)
    const options: OptionView[] = []
    const trace: OptionTrace[] = []
    for (const { option, text, lock, removed, by } of list) {
      const note = (is: OptionTrace['is'], ...reasons: Explanation[]) => void trace.push({ option: option.id, is, reasons, by })
      if (removed) { note('removed'); continue }
      const once = option.once ?? (option.check ? 'ever' : 'no')
      if ((once === 'ever' && reader.index.chosen(option.id)) || (once !== 'no' && thread.picked.some((p) => sameId(p, option.id)))) { note('spent'); continue }
      const when = option.when ? evaluate(option.when, reader) : null
      const reasons = [...(when ? [when] : []), ...(lock === null ? [] : [refusal('locked-by', lock, { by })])]
      const check = option.check ? this.#checkView(draft, thread, option) : null
      if (check && 'because' in check) reasons.push(refusal('check-impossible', check.because))
      const failed = reasons.filter((r) => !r.met)
      const how = option.unavailable ?? settings['unavailable-options']
      if (failed.length > 0 && how === 'hide') { note('hidden', ...reasons); continue }
      note(failed.length > 0 ? 'locked' : 'open', ...reasons)
      options.push({
        id: option.id, text: told(text), state: failed.length > 0 ? 'locked' : 'open', leave: option.leave, ...(isDeed(option, dialogue.thing) ? { deed: true as const } : {}),
        because: failed.length > 0 && how === 'explain' ? told(failed.map((f) => say(f, this.content)).join(', and ')) : null,
        ...(option.label !== undefined && settings['show-reasons'] ? { label: told(option.label) } : {}),
        ...(check && !('because' in check) ? { check } : {}),
      })
    }
    if (node.to !== undefined && list.length === 0) options.push({ id: CONTINUE, text: 'Continue', state: 'open', because: null, leave: false })
    else if (!options.some((o) => o.state === 'open')) {
      draft.problem('no-way-out', `Nothing can be picked at ${node.id}. The engine offers a way out.`, dialogue.id)
      options.push({ id: LEAVE, text: 'Leave', state: 'open', because: null, leave: true })
    }
    // Who we talk to stays the same while the narrator tells something.
    const voice = saidBy(node.voice) ?? dialogue.voice ?? null
    const by = (own?: string) => saidBy(own, node.voice, dialogue.voice) ?? null
    const line = (id: string, voice: string | null, text: string, { gesture, mood }: Pick<Line, 'gesture' | 'mood'>): DialogueView['lines'][number] => {
      const named = (what: Line['gesture']) => Object.fromEntries(Object.entries(doersOf(what, voice)).map(([who, it]) => [who === 'speaker' ? thread.speaker : who, it]))
      const [gestures, moods] = [named(gesture), named(mood)]
      return { id, voice, text: told(text), ...(Object.keys(gestures).length > 0 ? { gestures } : {}), ...(Object.keys(moods).length > 0 ? { moods } : {}) }
    }
    const said = [...node.lines, ...this.#touching(dialogue, home).filter((c) => c.lines.length > 0 && (!c.when || evaluate(c.when, reader).met)).flatMap((c) => c.lines)]
    // Where there is something to answer, one comes back to. A node that only leads on is what somebody has asked for.
    const quiet = !anew && list.length > 0 && (node['coming-back'] ?? settings['coming-back']) === 'quiet'
    const since = quiet ? reader.index.ofType('talk').at(-1)?.n ?? 0 : 0
    const fresh = (id: string) => !quiet || !reader.index.with('said', 'lines', id).some((e) => e.n > since)
    const lines = [...(thread.bridge ? [line(thread.bridge.id, null, thread.bridge.text, {})] : []), ...(node.text === undefined || !fresh(node.id) ? [] : [line(node.id, by(), node.text, node)]), ...said.filter((l) => fresh(l.id) && (!l.when || evaluate(l.when, reader).met)).map((l) => line(l.id, by(l.voice), l.text, l))]
    return {
      view: { dialogue: dialogue.id, node: node.id, speaker: thread.speaker, voice, lines, options }, trace,
      extra: list.filter((c) => c.generated || c.contribution).map((c) => ({ option: c.option, contribution: c.contribution?.id ?? null })),
    }
  }
  #touching(dialogue: DialogueDef, { node }: NodeHome): ContributionDef[] {
    return this.content.ranked().filter(({ to }) => to && ('node' in to ? sameId(to.node, node.id) : node.tags.includes(to.tag) || dialogue.tags.includes(to.tag)))
  }

  // ---- choosing ----

  /** `with`: ids of the helps that are wanted for the roll, see help(). */
  choose(talk: Talk<W>, id: string, how: { roller?: string; with?: readonly string[] } = {}): Step<W> {
    if (talk.pending) return rejected('question-open', 'A question has to be answered first.')
    if (talk.tried) return rejected('roll-open', 'First it has to be said whether the roll stands.')
    return this.#choose(talk, id, how.roller ?? null, [], { with: [...(how.with ?? [])], rolls: [] })
  }
  /** Rolls once more after a failure. What has helped stays, and more can be added. */
  again(talk: Talk<W>, how: { with?: readonly string[] } = {}): Step<W> {
    const { tried } = talk
    if (!tried) return rejected('no-roll', 'There is no roll to throw again.')
    const { host } = this.engine
    const world = host.rolled ? host.rolled(talk.draft.world, tried.outcome.world) : talk.draft.world
    return this.#choose({ ...talk, tried: null, draft: { ...talk.draft, world } }, tried.option, tried.roller, [], { with: [...new Set([...tried.with, ...(how.with ?? [])])], rolls: tried.rolls })
  }
  /** Lets the failure stand. */
  stand(talk: Talk<W>): Step<W> {
    const { tried } = talk
    if (!tried) return rejected('no-roll', 'There is no roll that could stand.')
    return this.#choose({ ...talk, tried: null }, tried.option, tried.roller, [], { with: tried.with, rolls: tried.rolls, stands: tried.outcome })
  }
  /** The roll of an option before it falls. It changes nothing. Null: the option asks for no roll now. */
  help(talk: Talk<W>, id: string, how: { roller?: string | undefined; with?: readonly string[] } = {}): HelpView | null {
    const { host } = this.engine
    const seen = talk.view.options.find((o) => o.id === id)
    if (!seen?.check || seen.state !== 'open') return null
    const { settings } = this.content
    const thread = this.#thread(talk)
    const option = talk.extra.find((e) => e.option.id === id)?.option ?? this.#find(thread.dialogue, null, talk.at.node)!.node.options.find((o) => o.id === id)!
    const roller = this.#roller(talk, thread, option, how.roller ?? null)
    if (typeof roller !== 'string') return null
    const draft = new Draft(this.engine, talk.draft)
    const ask = (chosen: readonly string[]): CheckRequest => ({ ...this.#request(draft, thread, option, roller), with: [...chosen] })
    const found = host.helps?.(draft.world, ask(how.with ?? [])) ?? { given: [], offers: [], best: [], most: [] }
    const chosen = (how.with ?? []).filter((it) => found.offers.some((o) => o.id === it))
    const chance = (list: readonly string[]) => { const it = host.outlook(draft.world, ask(list)); return it.possible ? it.chance : 0 }
    const outlook = host.outlook(draft.world, ask(chosen))
    const now = outlook.possible ? outlook.chance : 0
    const check = option.check!
    return {
      option: id, skill: ask([]).skill, roller, given: found.given, choice: found.best, with: chosen, notices: check.notices,
      ...(settings['show-difficulty'] ? { dc: check.dc } : {}),
      ...(settings['show-chance'] ? { chance: now, bonus: outlook.possible ? outlook.bonus : 0, best: chance(found.best) } : {}),
      ...(check.help === 'none' && check['why-no-help'] !== undefined ? { because: check['why-no-help'] } : {}),
      offers: found.offers.map((it) => {
        const on = chosen.includes(it.id)
        return { ...it, on, ...(settings['show-chance'] ? { more: on ? now - chance(chosen.filter((o) => o !== it.id)) : chance([...chosen, it.id]) - now } : {}) }
      }),
      again: check.again ? host.again?.(draft.world, roller) ?? null : null,
    }
  }
  /** Option → who would mind it, as far as the player can know. Only where the game shows it. */
  foreseen(talk: Talk<W>): Record<string, Foreseen[]> {
    if (!this.content.all('state').some((s) => s.show.some((it) => it.at === 'beside-answers'))) return {}
    const thread = this.#thread(talk)
    const draft = new Draft(this.engine, talk.draft)
    const reader = draft.reader(this.#asker(thread))
    const { main } = this.engine.host.party(draft.world)
    const home = this.#find(thread.dialogue, null, talk.at.node)
    const options = [...(home?.node.options ?? []), ...talk.extra.map((e) => e.option)]
    return Object.fromEntries(talk.view.options.flatMap((seen) => {
      const option = seen.state === 'open' ? options.find((o) => o.id === seen.id) : undefined
      if (!option) return []
      const owners = (state: string, of: string, toward?: string) => { const def = this.content.find('state', state); return def ? ownersOf(reader, def, of, toward) : [] }
      const deeds = [...option.effects.flatMap((e) => ('deed' in e ? [e.deed] : [])), ...(option.deeds ?? [])]
      const whole = [
        ...deeds.flatMap((deed) => mindersOf(draft, deed, thread.speaker, thread.dialogue.hears).flatMap(({ character, state, by }) => owners(state, character, this.content.settings.blame === 'doer' ? thread.speaker : main).map((owner) => ({ state, owner, by, deed })))),
        ...option.effects.flatMap((e) => ('change' in e && e.of !== undefined ? owners(e.change, e.of, e.toward).map((owner) => ({ state: e.change, owner, by: e.by })) : [])),
      ]
      const all = foreseenOf(reader, whole)
      return all.length > 0 ? [[option.id, all]] : []
    }))
  }
  answer(talk: Talk<W>, answer: string): Step<W> {
    if (!talk.pending) return rejected('no-question', 'Nobody asked anything.')
    const { option, roller, answers, ...roll } = talk.pending
    return this.#choose({ ...talk, pending: null }, option, roller, [...answers, answer], roll)
  }
  /** `rolls`: what has fallen before and did not stand. `stands`: the last of them does. */
  #choose(talk: Talk<W>, id: string, roller: string | null, answers: string[], roll: { with: string[]; rolls: number[]; stands?: Rolled<W> }): Step<W> {
    const seen = talk.view.options.find((o) => sameId(o.id, id)) ?? talk.view.options.find((o) => nameOf(o.id) === id)
    if (!seen) return rejected('no-such-option', `There is no option "${id}" here. There is: ${talk.view.options.map((o) => o.id).join(', ')}.`)
    if (seen.state === 'locked') return rejected('locked', seen.because ?? 'This cannot be picked now.')
    const thread = this.#thread(talk)
    const draft = new Draft(this.engine, talk.draft)
    const home = this.#find(thread.dialogue, null, talk.at.node)!
    if (seen.id === LEAVE) return this.#end(draft, thread, false, talk)
    if (seen.id === CONTINUE) return this.#enter(draft, thread, home.node.to!, home.contribution, false, talk.base)

    const extra = talk.extra.find((e) => e.option.id === seen.id)
    const option = extra?.option ?? home.node.options.find((o) => o.id === seen.id)!
    const from = extra ? (extra.contribution === null ? null : this.content.get('contribution', extra.contribution)) : home.contribution
    draft.log('chosen', { option: option.id, dialogue: thread.dialogue.id, who: thread.speaker, player: thread.player })
    thread.picked = [...thread.picked, option.id]

    const counter = draft.story.counter
    for (const effect of option.effects) applyEffect(draft, effect, this.#context(thread, option.id))
    for (const deed of option.deeds ?? []) doDeed(draft, deed, this.#context(thread, option.id))
    const uses = [...option.hooks, ...home.node.hooks, ...this.#touching(thread.dialogue, home).filter((c) => !c.when || evaluate(c.when, new Draft(this.engine, talk.draft).reader(this.#asker(thread))).met).flatMap((c) => c.hooks)]
    for (const use of uses) this.#hear(draft, thread, use, 'chosen', option.id)

    let to = option.to
    if (option.check) {
      const who = this.#roller(talk, thread, option, roller)
      if (typeof who !== 'string') return who
      const { host } = this.engine
      const { stands } = roll
      const thrown = roll.rolls.length
      const request: CheckRequest = { ...this.#request(draft, thread, option, who, stands ? 0 : thrown), with: roll.with }
      const result = stands ?? host.check(draft.world, request, answers)
      if (result.status === 'refused') return rejected('help-failed', result.because)
      if (result.status === 'question') return { status: 'question', question: result.question, talk: { ...talk, pending: { option: option.id, roller, answers, with: roll.with, rolls: roll.rolls } } }
      const rolls = stands || result.natural === null ? roll.rolls : [...roll.rolls, result.natural]
      thread.roller = who
      const bridges = who === thread.speaker ? [] : stepsInWith(this.content, this.content.find('character', who), request.skill)
      // The same roll always has the same one.
      thread.bridge = bridges[hash(keyOf(option.id)) % Math.max(1, bridges.length)]
      const { success, natural, bonus, total } = result
      // The host has the last word: whoever may turn a 1 into a success has simply succeeded.
      const critical = request.twenty && natural === 20 && success ? 'success' : request.one && natural === 1 && !success ? 'failure' : null
      const helps: { helps?: string[] } = result.helps?.length ? { helps: result.helps } : {}
      const about = { check: option.id, skill: request.skill, dc: request.dc, roller: who }
      if (!success && !stands && natural !== null && option.check.again) {
        const again = host.again?.(result.world, who) ?? null
        // Nobody is asked for what cannot help: with everything there is, some face has to be enough.
        const hope = () => { const best = host.outlook(draft.world, { ...request, with: [...new Set([...roll.with, ...(host.helps?.(draft.world, request).most ?? [])])] }); return best.possible && best.chance > 0 }
        if (again && again.left > 0 && hope()) return { status: 'failed', again, roll: { ...about, success, natural, bonus, total, ...(critical ? { critical } : {}), ...helps }, talk: { ...talk, tried: { option: option.id, roller, with: roll.with, rolls, outcome: result } } }
      }
      draft.world = result.world
      draft.log('check', { ...about, attempt: request.attempt, success, natural, bonus, total, ...(critical ? { critical } : {}), ...(result.helps?.length ? { helps: result.helps } : {}), ...(result.noticed ? { noticed: true } : {}), ...(rolls.length > 1 ? { rolls } : {}) })
      const way = success ? 'success' : 'failure'
      to = (critical ? option.check[`critical-${way}`] : undefined) ?? option.check[way]
    } else if (option.then) {
      const staged = draft.story.staged.findLast((s) => s.id > counter && kindOf(s.start) !== 'dialogue')
      if (staged) {
        const then = Object.fromEntries(Object.entries(option.then).map(([outcome, ref]) => [outcome, ref === 'end' ? 'end' : (this.#find(thread.dialogue, from, ref)?.node.id ?? 'end')]))
        draft.story.open = { dialogue: thread.dialogue.id, node: home.node.id, speaker: thread.speaker, player: thread.player, picked: thread.picked, roller: thread.roller, waiting: { staged: staged.id, then } }
        return { status: 'paused', commit: this.#commit(draft, talk.base) }
      }
      draft.problem('nothing-staged', `${option.id} waits for an action with "then", but its effects start none.`, option.id)
    }
    if (option.leave) return this.#end(draft, thread, false, talk)
    if (to === undefined) {
      draft.problem('leads-nowhere', `${option.id} does not say where it leads.`, option.id)
      to = home.node.id
    }
    return this.#enter(draft, thread, to, from, false, talk.base)
  }
  /** Code that changes something: a node has been reached, or an option was picked. `of` is its ID. */
  #hear(draft: Draft<W>, thread: Thread, use: HookUse, at: 'reached' | 'chosen', of: string): void {
    const effects = runHook(draft, use, at, draft.reader(this.#asker(thread)), (hook, base) => {
      const wanted: Parameters<typeof applyEffect<W>>[1][] = []
      const effect = (e: (typeof wanted)[number]) => void wanted.push(e)
      if (hook.at === 'reached') hook.run({ ...base, node: of, effect })
      else if (hook.at === 'chosen') hook.run({ ...base, option: of, effect })
      mayWrite(this.content, hook, wanted)
      return wanted
    })
    for (const effect of effects ?? []) applyEffect(draft, effect, this.#context(thread, use.hook))
  }

  // ---- checks ----

  #outlooks(draft: Draft<W>, thread: Thread, option: OptionDef): { roller: string; outlook: Outlook }[] {
    const { main, present } = this.engine.host.party(draft.world)
    const who = option.check!.who ?? this.content.settings['who-rolls']
    const all = [thread.speaker, ...present.filter((p) => p !== thread.speaker), ...(this.engine.host.helpers?.(draft.world) ?? [])]
    const rollers = who === 'main' ? [main] : who === 'speaker' ? [thread.speaker] : all.filter((p) => this.#skillsOf(draft, thread, option, p).length > 0)
    return rollers.filter((r) => !draft.story.fates[r]).map((roller) => ({ roller, outlook: this.engine.host.outlook(draft.world, this.#request(draft, thread, option, roller)) }))
  }
  /** What somebody may roll with. Helpers cannot talk. By skill, only whoever talks uses the skills of talking. And nobody wins themselves over: a companion the party talks to leaves those to the others. */
  #skillsOf(draft: Draft<W>, thread: Thread, option: OptionDef, roller: string): string[] {
    const { who = this.content.settings['who-rolls'], skill } = option.check!
    const talking = roller !== thread.speaker && (who === 'by-skill' || roller === thread.dialogue.voice || !this.engine.host.party(draft.world).present.includes(roller)) ? this.content.vocabulary.kinds?.['talking'] ?? [] : []
    return [skill].flat().filter((s) => !talking.includes(s))
  }
  #checkView(draft: Draft<W>, thread: Thread, option: OptionDef): CheckView | { because: string } {
    const { settings } = this.content
    const all = this.#outlooks(draft, thread, option)
    const able = all.flatMap(({ roller, outlook }) => (outlook.possible ? [{ roller, chance: outlook.chance, bonus: outlook.bonus }] : []))
    const refused = all.find(({ outlook }) => !outlook.possible)?.outlook
    if (able.length === 0) return { because: refused && !refused.possible ? refused.because : 'Nobody can try this.' }
    const player = (option.check!.who ?? settings['who-rolls']) === 'player'
    // On equal chances whoever talks does it.
    const best = player ? able[0]! : able.reduce((a, b) => (b.chance > a.chance || (b.chance === a.chance && b.bonus > a.bonus && a.roller !== thread.speaker) ? b : a))
    const show = ({ roller, chance, bonus }: { roller: string; chance: number; bonus: number }) => ({ roller, ...(settings['show-chance'] ? { chance, bonus } : {}) })
    return {
      skill: this.#request(draft, thread, option, best.roller).skill, ...(settings['show-difficulty'] ? { dc: option.check!.dc } : {}), ...show(best),
      ...(option.check!['critical-failure'] === undefined ? {} : { one: true }), ...(option.check!['critical-success'] === undefined ? {} : { twenty: true }),
      ...(player ? { choices: all.map(({ roller, outlook }) => (outlook.possible ? show({ roller, ...outlook }) : { roller, because: outlook.because })) } : {}),
    }
  }
  #roller(talk: Talk<W>, thread: Thread, option: OptionDef, wanted: string | null): string | Extract<Step<W>, { status: 'rejected' }> {
    const check = talk.view.options.find((o) => o.id === option.id)!.check!
    if (wanted === null || wanted === check.roller) return check.roller
    const choice = check.choices?.find((c) => c.roller === wanted)
    if (!choice) return rejected('wrong-roller', `${wanted} cannot roll here.`)
    return 'because' in choice ? rejected('wrong-roller', choice.because) : wanted
  }
  /** `again`: how often it was rolled before. The first roll is the one it has always been. */
  #request(draft: Draft<W>, thread: Thread, option: OptionDef, roller: string, again = 0): CheckRequest {
    const { dc, tags, help, notices } = option.check!
    const attempt = draft.reader().index.with('check', 'check', option.id).length + 1
    const seed = this.content.settings.dice === 'fixed' ? hash(`${draft.story.seed} ${keyOf(option.id)} ${attempt}${again > 0 ? ` ${again}` : ''}`) : null
    const { host } = this.engine
    const asking = (skill: string): CheckRequest => ({ check: option.id, skill, dc, tags, one: option.check!['critical-failure'] !== undefined, twenty: option.check!['critical-success'] !== undefined, roller, against: thread.dialogue.voice ?? null, attempt, seed, ...(help === 'none' ? { help } : {}), ...(notices.length > 0 ? { notices } : {}), ...(again > 0 ? { again } : {}) })
    // Of several skills, the one with the best chance. The first one, if it makes no difference.
    const skills = this.#skillsOf(draft, thread, option, roller)
    if (skills.length === 1) return asking(skills[0]!)
    return skills.map(asking).map((request) => ({ request, outlook: host.outlook(draft.world, request) })).reduce((a, b) => (b.outlook.possible && (!a.outlook.possible || b.outlook.chance > a.outlook.chance || (b.outlook.chance === a.outlook.chance && b.outlook.bonus > a.outlook.bonus)) ? b : a)).request
  }

  // ---- small things ----

  #thread(talk: Talk<W>): Thread {
    return { dialogue: this.content.get('dialogue', talk.at.dialogue), speaker: talk.speaker, player: talk.player, picked: talk.picked, roller: talk.roller }
  }
  #asker(thread: Thread): Asker {
    return { speaker: thread.speaker, roller: thread.roller, player: thread.player }
  }
  #context(thread: Thread, source: string): EffectContext {
    return { source, asker: this.#asker(thread), by: thread.speaker, hears: thread.dialogue.hears }
  }
}
