// Plays everything a player can do, and remembers which situations lead where.
import { evaluate, eventsLike, fateOf, ownersOf, startOf, stepsOf, totals, valueOf, type Reader } from './conditions.ts'
import type { StoryContent } from './content.ts'
import type { CheckView, OptionView, Step, Talk } from './dialogue.ts'
import { readerOf } from './draft.ts'
import { createStory, type Story } from './engine.ts'
import { dialoguesWith } from './graph.ts'
import type { Host } from './host.ts'
import { canonical, hash, keyOf, kindOf } from './names.ts'
import { faceFor, givenEffect, simHost, simOf, stepText, type Force, type Sim } from './play.ts'
import type { Problem } from './problems.ts'
import { mustStay, secondsOf, type Condition, type HookUse, type PlayStep, type QuestDef, type QuestStatus, type StateDef } from './schema.ts'
import { asksNoticed, Questions, sliceOf, type Slice } from './slice.ts'
import type { Game, QuestState } from './state.ts'
import { callingOf, wantingOf } from './wanting.ts'
import { askedOf, mayBe, partsOf, sourcesOf, zonesOf, type Source, type Whose } from './steps.ts'

export interface Budget { /** Different situations per quest. */ situations: number; /** Single steps of the engine per quest. */ steps: number }
interface Next<W> { game: Game<Sim<W>>; step: PlayStep | PlayStep[]; /** Whether it can be done depends on what was done before. */ perhaps?: boolean }
type ToStep = (choose: string[], rolls: number[]) => PlayStep
/** What a player can do: something that is done at once, or a conversation that begins. */
type Move<W> = () => { next: Next<W> } | { first: Step<Sim<W>> | null; toStep: ToStep }
/** A point in a conversation. "from" is the situation in which the conversation began. */
interface Moment<W> { talk: Talk<Sim<W>>; choose: string[]; rolls: number[]; toStep: ToStep; from: number }
/** Moments are part of the graph too, so that every one is played on from only once, whatever led there. */
interface Situation<W> { game: Game<Sim<W>> | null; moment: Moment<W> | null; talking: boolean; from: number; step: PlayStep | PlayStep[] | null; to: Set<number> | null; /** Where it leads if a step were another one. Nobody knows whether it still can be. */ perhaps: Set<number>; /** Where it leads if somebody is attacked or killed. */ harsh: Set<number>; quests: Record<string, QuestStatus> }
export interface Explored { complete: boolean; /** A hook that asked something new every time, so that nothing is proven. */ restless: string | null; situations: number; problems: Problem[]; nodes: Set<string>; options: Set<string>; samples: number; way(at: number): PlayStep[]; stuck(quest: string): Trap[]; reached(quest: string): boolean; reactions: Set<string> }

/** `waits`: another step of a number would help, and nobody can count on it. */
export interface Trap { situation: number; status: QuestStatus; waits: boolean }
/** Nodes, options and reactions somebody is looking for. */
export interface Wanted { nodes: string[]; options: string[]; reactions: string[] }
/** With a goal, a quest, it goes no further where that quest is over for good. If something is wanted, it stops once it is found. `coming`: states that nobody sets yet, and that may change at any time. `begin`: a game to go on from, instead of a new one. */
export function explore<W>(content: StoryContent, host: Host<W>, world: W, tokens: readonly string[], asked: Questions, budget: Budget, goal?: string, wanted?: Wanted, coming: readonly string[] = [], begin?: Game<Sim<W>>): Explored {
  // What a hook asks shows only when it runs. With a new question the search has told too few situations apart, so it begins again.
  for (let round = 1; ; round++) {
    // The first rounds stop at a new question at once. Later ones collect all they can find.
    const result = new Search(content, host, sliceOf(content, tokens, asked), budget, asked, round <= ROUNDS / 2, coming).run(world, goal, wanted, round === ROUNDS, begin)
    if (result) return result
  }
}
/** Where a search begins, for telling parties apart that make no difference to it. Null: they may make one, by what they are or can do. */
export function outsetOf<W>(content: StoryContent, host: Host<W>, world: W, tokens: readonly string[], asked: Questions, budget: Budget): string | null {
  const slice = sliceOf(content, tokens, asked)
  return slice.rolls || slice.hooks.size > 0 ? null : new Search(content, host, slice, budget, asked, false).outset(world)
}
const ROUNDS = 20

class Search<W> {
  readonly story: Story<Sim<W>>
  readonly content: StoryContent
  readonly slice: Slice
  readonly budget: Budget
  readonly nodes = new Set<string>()
  readonly options = new Set<string>()
  readonly reactions = new Set<string>()
  readonly problems = new Map<string, Problem>()
  steps = 0
  /** Situations that are no moments of a conversation. */
  rests = 0
  readonly list: Situation<W>[] = []
  readonly ids = new Map<string, number>()
  readonly #needs = new Map<string, number>()
  readonly #states
  /** Those that nobody sets yet. They may change at any time. */
  readonly #coming
  /** Who can only fall unconscious, and nobody asks about it: after a while they are up again, and it is as if they had been attacked and beaten back. */
  readonly #tough = new Set<string>()
  /** All that is asked here, as one text: for finding out whether an ID is in it. */
  readonly #askedText: string
  readonly #given: { def: StateDef; sources: Source[]; zones: number[]; whose: Whose[] }[]
  readonly #items
  readonly #characters
  readonly #quests
  readonly #reactions
  readonly #waits: number[]
  /** Dialogues that people come up with by themselves. */
  readonly #callers
  readonly #reports: { report: string; with: Record<string, never> }[]
  readonly #facts: string[]
  /** What merchants may have. */
  readonly #sold: string[]
  readonly #timed: Condition[] = []
  readonly #counted: Extract<Condition, { happened: string }>[] = []
  readonly #offered: string[] = []
  readonly #chosen: string[]
  readonly #hasty: boolean
  /** The hook that asked something new that matters here. */
  #restless: string | null = null

  constructor(content: StoryContent, host: Host<W>, slice: Slice, budget: Budget, asked: Questions, hasty: boolean, coming: readonly string[] = []) {
    this.content = content
    this.#hasty = hasty
    const hear = (use: HookUse, condition: Condition) => {
      // The random games go beyond what is proven, so their questions do not count.
      if (!this.#trail && asked.add(use, condition) && slice.hooks.has(Questions.key(use))) this.#restless = use.hook
    }
    this.story = createStory({ content, host: simHost(host), asked: hear })
    this.slice = slice
    this.budget = budget
    const { tokens } = slice
    const kept = <T extends { id: string }>(all: T[]) => all.filter((d) => tokens.has(d.id))
    this.#states = kept(content.all('state')).filter((s) => !s.when && !slice.given.has(s.id))
    this.#coming = this.#states.filter((s) => coming.includes(s.id))
    const asks = slice.conditions.flatMap(askedOf)
    this.#given = [...slice.given].map((id) => {
      const [def, sources] = [content.get('state', id), sourcesOf(content, id)]
      const whose = asks.filter((a) => a.state === id)
      // Whoever asks the log without a name means everybody whose value can move.
      const open = whose.some((a) => def.owner !== 'world' && def.owner !== 'party' && (a.of === undefined || (def.owner === 'pair' && a.toward === undefined)))
      return { def, sources, zones: zonesOf(def), whose: open ? [...whose, ...sources, ...def.starts] : whose }
    })
    this.#items = kept(content.all('item'))
    this.#characters = kept(content.all('character'))
    this.#quests = kept(content.all('quest'))
    this.#reactions = content.all('reaction').filter((r) => tokens.has(r.id) || slice.conditions.includes(r.when))
    this.#callers = kept(content.all('dialogue')).filter((d) => d['wants-to-talk'])
    const chosen = new Set(slice.spent)
    const waits = new Set<number>()
    const reports = new Map<string, { report: string; with: Record<string, never> }>()
    const facts = new Set<string>()
    const visit = (c: Condition): void => {
      if ('fact' in c) for (const fact of [c.fact, ...(host.vocabulary.facts[c.fact]?.from ?? [])]) facts.add(fact)
      for (const head of ['all', 'any', 'none', 'count'] as const) for (const part of ((c as Record<string, Condition[] | undefined>)[head] ?? []) as Condition[]) visit(part)
      if ('option' in c) { chosen.add(keyOf(c.option)); if (c.was !== 'chosen') this.#offered.push(keyOf(c.option)) }
      if ('since' in c) { this.#timed.push(c); waits.add(secondsOf(c['at-least'])) }
      if ('happened' in c) this.#counted.push(c)
      for (const q of ['happened' in c ? c : null, 'happened' in c ? c.before : null, 'since' in c && typeof c.since !== 'string' ? c.since : null]) {
        if (q && q.happened in host.vocabulary.events) reports.set(canonical(q), { report: q.happened, with: (q.with ?? {}) as Record<string, never> })
      }
      if ('held' in c || 'obtained' in c) for (const item of [('held' in c ? c.held : (c as { obtained: string | string[] }).obtained)].flat().flatMap((id) => content.members(id))) this.#needs.set(item, Math.max(this.#needs.get(item) ?? 1, (c as { 'at-least'?: number })['at-least'] ?? 1))
    }
    const asksOfFate = new Set<string>()
    const fates = (c: Condition): void => {
      for (const head of ['all', 'any', 'none', 'count'] as const) for (const part of ((c as Record<string, Condition[] | undefined>)[head] ?? []) as Condition[]) fates(part)
      const down = 'fate' in c && [c.is].flat().some((is) => is === 'unconscious' || is === 'alive')
      if (down || 'here' in c) for (const id of [('fate' in c ? c.fate : (c as { here: string | string[] }).here)].flat().flatMap((id) => content.members(id))) asksOfFate.add(id)
      if ('happened' in c && canonical(c).includes('"fate"')) this.#characters.forEach((it) => asksOfFate.add(it.id))
    }
    slice.conditions.forEach(fates)
    this.#askedText = JSON.stringify(slice.conditions)
    // What hooks have asked stands among the conditions, too.
    for (const c of this.#characters) if (!content.killable(c.id) && !asksOfFate.has(c.id)) this.#tough.add(c.id)
    slice.conditions.forEach(visit)
    this.#chosen = [...chosen]
    this.#facts = [...facts]
    this.#sold = content.all('merchant').flatMap((m) => [...m.stock.map((s) => s.item), ...m.hooks.flatMap((u) => content.hooks.get(u.hook)?.writes ?? []).flatMap((id) => content.members(id))])
    this.#waits = [...waits].sort((a, b) => a - b)
    this.#reports = [...reports.values()]
  }

  /** The main character goes by the same name in all of them. */
  outset(world: W): string | null {
    if (this.#facts.length > 0) return null
    const { game } = this.story.start(simOf(world), { seed: 1 })
    return this.#key(game).replaceAll(JSON.stringify(this.story.host.party(game.world).main), '"main"')
  }

  /** The steps of the random game that runs just now. */
  #trail: PlayStep[] | null = null

  /** Everybody whose steps matter here. */
  #owners(reader: Reader<Sim<W>>, { def, whose }: { def: StateDef; whose: Whose[] }): string[] {
    const { present } = this.story.host.party(reader.world)
    const askers = [...new Set([reader.asker.speaker ?? null, ...present])]
    return [...new Set(whose.flatMap((w) => askers.flatMap((id) => ownersOf({ ...reader, asker: { speaker: id, roller: id, owner: id } }, def, w.of, w.toward))))].sort()
  }

  /** Two games with the same key are the same situation: nothing in this part of the story can tell them apart. */
  #key(game: Game<Sim<W>>, more = ''): string {
    const { content } = this
    const { story, world } = game
    const reader: Reader<Sim<W>> = readerOf(this.story, game, { speaker: this.story.host.party(world).main })
    const { index, host } = reader
    const held = totals(reader)
    const party = host.party(world)
    const until = secondsOf(content.settings['unconscious-for'])
    const owners = Object.keys(story.values).sort()
    const parts = [
      more,
      this.#states.map((s) => (s.kind === 'time' ? 0 : owners.flatMap((owner) => (s.id in story.values[owner]! ? [owner, story.values[owner]![s.id]!] : [])))),
      this.#given.map((g) => this.#owners(reader, g).map((owner) => stepsOf(reader, g.def, owner))),
      this.#states.map((s) => (s.steps.length === 0 ? 0 : owners.map((owner) => stepsOf(reader, s, owner)))),
      this.#items.map((i) => { const cap = (this.#needs.get(i.id) ?? 1) + 1; return [Math.min(held.get(i.id) ?? 0, cap), Math.min(index.most(i.id), cap - 1)] }),
      this.#characters.map((c) => { const fate = story.fates[c.id]; return [fate?.is ?? 0, fate?.is === 'unconscious' ? Math.min(host.clock(world) - fate.at, until) : 0, story.hostile.includes(c.id)] }),
      this.#quests.map((q) => { const s = story.quests[q.id]; return s ? this.#questKey(q, s) : 0 }),
      this.#reactions.map((r) => [story.held.includes(r.id), r.once && index.with('reacted', 'reaction', r.id).length > 0]),
      story.staged.map((s) => [s.start, s.with]), story.running && [story.running.start, story.running.with], story.open && [story.open.node, story.open.waiting?.then ?? 0],
      this.#callers.map((d) => callingOf(reader, d)),
      this.#chosen.map((o) => index.chosen(o)), this.#offered.map((o) => index.offered(o)),
      this.#timed.map((c) => Math.min(Number(evaluate(c, reader).values['passed'] ?? -1), secondsOf((c as { 'at-least': { days?: number } })['at-least']))),
      this.#counted.map((c) => [Math.min(eventsLike(reader, c).length, c['at-least'] ?? 1), c.before ? [evaluate(c, reader).met, eventsLike(reader, c.before).length > 0] : 0]),
      this.slice.tokens.has('world') || this.#characters.length > 0 ? [party.present, [...host.here(world)].sort()] : 0,
      this.slice.tokens.has('world') ? this.#facts.map((f) => party.present.map((p) => host.fact(world, f, p))) : 0,
    ]
    return JSON.stringify(parts)
  }

  /** Once a quest is over for good, it only matters what somebody asks about it. */
  #questKey(quest: QuestDef, s: QuestState): unknown[] {
    const objectives = Object.entries(s.objectives).sort()
    if (['unknown', 'active'].includes(s.status) || quest.reopens) return [s.status, s.stage, objectives, s.outcome, s.known]
    return [s.status, 0, objectives.filter(([o]) => this.#askedText.includes(o)), s.outcome, s.known]
  }
  /** What waits to begin and changes nothing here is as good as over. */
  #settled(game: Game<Sim<W>>): Game<Sim<W>> {
    const { story } = game
    if (story.staged.length === 0 || story.open || story.running || this.#trail) return game
    const staged = story.staged.filter((s) => kindOf(s.start) !== 'dialogue' || this.slice.tokens.has(s.start))
    return staged.length === story.staged.length ? game : { ...game, story: { ...story, staged } }
  }
  /** A fight that nobody who matters can lose their life in, and that nobody asks about. */
  #harmless(game: Game<Sim<W>>): Game<Sim<W>> | null {
    const { story } = game
    if (this.#trail || story.open || story.running || this.slice.tokens.has('event:action') || story.staged.length === 0) return null
    if (!story.staged.every((s) => s.start === 'fight' && [s.with['against'] ?? []].flat().every((id) => this.#tough.has(String(id))))) return null
    return { ...game, story: { ...story, staged: [] } }
  }

  /** The commit at the end compares with what the player had at its beginning. */
  #momentKey(talk: Talk<Sim<W>>): string {
    const had = totals({ host: this.story.host, world: talk.base.world })
    const once = talk.picked.map(keyOf).filter((k) => this.content.option(k)?.option.once === 'talk').sort()
    return this.#key(talk.draft, JSON.stringify([talk.at, talk.speaker, once, this.#items.map((i) => Math.min(had.get(i.id) ?? 0, (this.#needs.get(i.id) ?? 1) + 1))]))
  }

  #note(problems: readonly Problem[], from: number, step: PlayStep | null): void {
    for (const p of problems) {
      const key = `${p.code} ${p.id ?? ''}`
      if (!this.problems.has(key)) this.problems.set(key, { ...p, message: `${p.message}${wayText([...(this.#trail ?? this.way(from)), ...(step ? [step] : [])])}` })
    }
  }
  #add(before: Game<Sim<W>>, from: number, step: PlayStep | PlayStep[] | null, moment: Moment<W> | null = null): number {
    const game = moment ? before : this.#settled(before)
    const key = moment ? this.#momentKey(moment.talk) : this.#key(game)
    const known = this.ids.get(key)
    // Another way to a known situation may have fired something else.
    for (const r of game.story.log) if (r.type === 'reacted') this.reactions.add(String(r['reaction']))
    if (known !== undefined) return known
    if (!moment) this.rests++
    const id = this.list.length
    this.ids.set(key, id)
    this.list.push({ game: moment ? null : game, moment, talking: moment !== null, from, step, to: null, perhaps: new Set(), harsh: new Set(), quests: Object.fromEntries(this.#quests.map((q) => [q.id, game.story.quests[q.id]?.status ?? 'unknown'])) })
    return id
  }
  way(at: number): PlayStep[] {
    const steps: PlayStep[] = []
    for (let i = at; i >= 0; i = this.list[i]!.from) if (this.list[i]!.step) steps.unshift(...[this.list[i]!.step!].flat())
    return steps
  }

  /** Null: a hook has asked something new, and it has to be done again. The last time it answers anyway. */
  run(world: W, goal: string | undefined, wanted: Wanted | undefined, last: boolean, begin?: Game<Sim<W>>): Explored | null {
    const found = () => wanted !== undefined && wanted.nodes.every((n) => this.nodes.has(n)) && wanted.options.every((o) => this.options.has(o)) && wanted.reactions.every((r) => this.reactions.has(r))
    const final = goal !== undefined && !this.content.get('quest', goal).reopens
    const first = begin ? { game: begin, problems: [] } : this.story.start(simOf(world), { seed: 1 })
    this.#add(first.game, -1, null)
    this.#note(first.problems, 0, null)
    let at = 0
    for (; at < this.list.length && this.rests <= this.budget.situations && this.steps < this.budget.steps && !found() && !(this.#hasty && this.#restless); at++) {
      const situation = this.list[at]!
      const to = new Set<number>()
      const over = final && !['unknown', 'active'].includes(situation.quests[goal]!)
      if (situation.moment) this.#goOn(situation.moment).forEach((id) => to.add(id))
      else if (!over) for (const move of this.#moves(situation.game!, at)) {
        const done = move()
        if ('next' in done) {
          const id = this.#add(done.next.game, at, done.next.step)
          ;(done.next.perhaps ? situation.perhaps : to).add(id)
          if ([done.next.step].flat().some((s) => 'kill' in s || 'attack' in s)) situation.harsh.add(id)
        }
        else this.#visit(done.first, { choose: [], rolls: [], toStep: done.toStep, from: at }).forEach((id) => to.add(id))
      }
      situation.to = to
      situation.moment = null
      if (at > 0) situation.game = null // The way there is enough from now on.
    }
    if (this.#restless && !last && !found()) return null
    const complete = at === this.list.length && !this.#restless
    // Random games look for faults beyond the end of the quest, and beyond the budget.
    const samples = wanted ? 0 : this.#sample(this.list[0]!.game!)
    return {
      complete, restless: this.#restless, samples, situations: this.rests, problems: [...this.problems.values()], nodes: this.nodes, options: this.options, reactions: this.reactions,
      way: (i) => this.way(i),
      reached: (quest) => this.list.some((s) => !s.talking && s.quests[quest] === 'completed'),
      stuck: (quest) => this.#stuck(quest),
    }
  }

  /** Situations from which the quest cannot be completed any more, although nobody said so. Where the search stopped, we do not know. */
  #stuck(quest: string): Trap[] {
    const completed = (s: Situation<W>) => !s.talking && s.quests[quest] === 'completed'
    const over = (s: Situation<W>) => !s.talking && !['unknown', 'active'].includes(s.quests[quest]!)
    // Whoever waits for a step in vain is content with any end of the quest, but should not have to kill for it.
    const from = (perhaps: boolean): Set<number> => {
      const back: number[][] = this.list.map(() => [])
      this.list.forEach((s, i) => {
        if (perhaps) for (const t of s.perhaps) back[t]!.push(i)
        for (const t of s.to ?? []) if (perhaps || !s.harsh.has(t) || completed(this.list[t]!) || !over(this.list[t]!)) back[t]!.push(i)
      })
      const good = new Set(this.list.flatMap((s, i) => (completed(s) || (!perhaps && over(s)) || s.to === null ? [i] : [])))
      for (const i of good) for (const b of back[i]!) good.add(b)
      return good
    }
    const trap = (status: QuestStatus, good: Set<number>, waits: boolean): Trap[] => {
      const situation = this.list.findIndex((s, i) => !s.talking && s.quests[quest] === status && !good.has(i))
      return situation >= 0 ? [{ situation, status, waits }] : []
    }
    // A quest may wait for a step before it begins. Once it is there, it has to be possible on every one.
    const good = from(true)
    const found = [...trap('active', good, false), ...trap('unknown', good, false)]
    if (this.#given.length > 0 && !found.some((t) => t.status === 'active')) found.unshift(...trap('active', from(false), true))
    return found
  }

  /** Always the same ones. */
  #sample(start: Game<Sim<W>>): number {
    let dice = 7
    const roll = (n: number) => (dice = hash(String(dice), 11)) % n
    const games = 60
    for (let g = 0; g < games; g++) {
      let game = start
      this.#trail = []
      for (let i = 0; i < 25; i++) {
        const moves = this.#moves(game, 0)
        if (moves.length === 0) break
        const done = moves[roll(moves.length)]!()
        const next = 'next' in done ? done.next : this.#wander(done.first, done.toStep, roll)
        if (!next) continue
        game = next.game
        this.#trail.push(...[next.step].flat())
      }
      const text = this.story.save(game)
      if (canonical(JSON.parse(this.story.save(this.story.load(text).game))) !== canonical(JSON.parse(text))) this.#note([{ code: 'save-differs', severity: 'error', message: 'The game is not the same after saving and loading.' }], 0, null)
    }
    this.#trail = null
    return games
  }

  // ---- what a player can do ----

  #moves(game: Game<Sim<W>>, at: number): Move<W>[] {
    const { story, content } = this
    const { host } = story
    const outside = (step: PlayStep, report: Parameters<Story<Sim<W>>['report']>[1], from = game): Move<W> => () => {
      this.steps++
      const done = story.report(from, report)
      this.#note(done.problems, at, step)
      return { next: { game: done.game, step } }
    }
    if (game.story.open && !game.story.open.waiting) return [() => ({ first: story.resume(game), toStep: (choose, rolls) => ({ talk: game.story.open!.dialogue, choose, rolls }) })]
    if (game.story.staged.length > 0 || game.story.running) {
      const { action, game: after } = game.story.running ? { action: game.story.running, game } : story.next(game)
      if (!action) return this.#moves(after, at)
      if (kindOf(action.start) === 'dialogue') return [() => {
        const first = story.talk(after, { with: action.start })
        return first.status === 'rejected' ? { next: { game: after, step: { wait: { seconds: 0 } } } } : { first, toStep: (choose, rolls) => ({ talk: action.start, choose, rolls }) }
      }]
      const main = host.party(after.world).main
      const foes = action.start === 'fight' ? [action.with['against'] ?? []].flat().flatMap((id) => content.members(String(id))).filter((c) => fateOf(after.story, c) === 'alive' && host.here(after.world).includes(c) && !this.#tough.has(c)) : []
      return (host.vocabulary.actions[action.start]?.outcomes ?? []).flatMap((outcome) => [[], ...(foes.length > 0 ? [foes] : [])].map((dead): Move<W> => () => {
        this.steps++
        const step: ToStep = (choose, rolls) => ({ finish: action.start, outcome, dead, choose, rolls })
        const done = story.report(after, { world: after.world, events: [...dead.map((character) => ({ type: 'fate', character, is: 'dead', by: main })), { type: 'action', action: action.start, outcome }] })
        this.#note(done.problems, at, step([], []))
        return done.game.story.open ? { first: story.resume(done.game), toStep: step } : { next: { game: done.game, step: step([], []) } }
      }))
    }

    const { tokens } = this.slice
    const { world } = game
    const reader = readerOf(story, game)
    const held = totals(reader)
    const main = host.party(world).main
    const moves: Move<W>[] = []
    for (const c of content.all('character')) if (dialoguesWith(content, c).some((d) => tokens.has(d))) {
      for (const by of this.#speakers(game)) moves.push(() => ({ first: story.talk(game, { with: c.id, by }), toStep: (choose, rolls) => ({ talk: c.id, ...(by === main ? {} : { by }), choose, rolls }) }))
    }
    for (const d of content.all('dialogue')) if (d.thing && tokens.has(d.id)) {
      for (const by of this.#speakers(game)) moves.push(() => ({ first: story.talk(game, { with: d.id, by }), toStep: (choose, rolls) => ({ talk: d.id, ...(by === main ? {} : { by }), choose, rolls }) }))
    }
    // At a rest, one of them begins by itself, and the player can begin with any other.
    for (const w of wantingOf(reader)) if (tokens.has(w.dialogue)) {
      for (const by of this.#speakers(game)) moves.push(() => ({ first: story.talk(game, { with: w.dialogue, by }), toStep: (choose, rolls) => ({ talk: w.dialogue, ...(by === main ? {} : { by }), choose, rolls }) }))
    }
    for (const c of this.#characters) {
      if (fateOf(game.story, c.id) !== 'alive' || !host.here(world).includes(c.id) || host.party(world).present.includes(c.id)) continue
      const others = c.groups.some((g) => content.members(g).length > 1)
      for (const seen of others ? [true, false] : [true]) {
        const event = { character: c.id, by: main, ...(seen ? {} : { witnesses: [] }) }
        if (!this.#tough.has(c.id)) moves.push(outside({ kill: c.id, seen }, { world, events: [{ type: 'fate', is: 'dead', ...event }] }))
        const attack = outside({ attack: c.id, seen }, { world, events: [{ type: 'attacked', ...event }] })
        moves.push(() => {
          const done = attack()
          const over = 'next' in done && this.#tough.has(c.id) ? this.#harmless(done.next.game) : null
          return over ? { next: { game: over, step: [{ attack: c.id, seen }, { finish: 'fight', outcome: 'won', dead: [], choose: [], rolls: [] }] } } : done
        })
      }
    }
    for (const i of this.#items) {
      const has = held.get(i.id) ?? 0
      if (has <= (this.#needs.get(i.id) ?? 1) && i.sources.some((s) => (s.again || reader.index.most(i.id) === 0) && (!s.when || evaluate(s.when, reader).met))) {
        moves.push(outside({ get: i.id, count: 1, into: 'carried' }, { world: host.give(world, i.id, 1), events: [] }))
      }
      if (has > 0 && !mustStay(i)) moves.push(outside({ lose: i.id, count: 1 }, { world: host.take(world, i.id, 1), events: [] }))
    }
    const wantedItems = new Set(this.#items.map((i) => i.id))
    if (this.#sold.some((id) => wantedItems.has(id))) for (const m of content.all('merchant')) {
      const visit = story.shop(game, m.id)
      if (!visit.open) continue
      for (const id of new Set(visit.shop.shelf.filter((s) => wantedItems.has(s.item)).map((s) => s.item))) {
        const most = Math.max(...visit.shop.shelf.filter((s) => s.item === id).map((s) => s.count ?? Infinity))
        if ((held.get(id) ?? 0) <= (this.#needs.get(id) ?? 1) && reader.index.most(id) < most) moves.push(outside({ get: id, count: 1, into: 'carried' }, { world: host.give(world, id, 1), events: [] }))
      }
    }
    for (const p of content.all('place')) if (tokens.has(p.id) && (!p.when || evaluate(p.when, reader).met)) moves.push(outside({ enter: p.id }, { world, events: [{ type: 'entered', place: p.id }] }))
    for (const r of this.#reports) moves.push(outside(r, { world, events: [{ ...r.with, type: r.report }] }))
    for (const g of this.#given) for (const owner of this.#owners(reader, g)) {
      const [now, whose] = [Number(valueOf(reader, g.def, owner)), partsOf(owner)]
      const named: Whose = g.def.owner === 'world' || g.def.owner === 'party' ? {} : { of: whose.of, ...(whose.toward === null ? {} : { toward: whose.toward }) }
      for (const is of g.zones) if (is !== now) {
        const step = { given: g.def.id, ...named, is }
        const sure = g.sources.some((s) => s.always && s.by !== undefined && s.by * (is - now) > 0 && mayBe(s, named))
        moves.push(() => {
          this.steps++
          const done = story.report(game, { world, events: [], effects: [givenEffect(step)] })
          this.#note(done.problems, at, step)
          return { next: { game: done.game, step, perhaps: !sure } }
        })
      }
    }
    for (const def of this.#coming) {
      const now = valueOf(reader, def, 'world')
      if (now !== startOf(reader, def, 'world')) continue
      for (const is of def.kind === 'flag' ? [now !== true] : def.values ?? []) if (is !== now) moves.push(outside({ given: def.id, is }, { world, events: [], effects: [givenEffect({ given: def.id, is })] }))
    }
    const sleeping = Object.values(game.story.fates).some((f) => f.is === 'unconscious')
    const running = this.#timed.some((c) => { const e = evaluate(c, reader); return !e.met && e.values['passed'] !== null })
    for (const seconds of new Set([...(running ? this.#waits : []), ...(sleeping ? [secondsOf(content.settings['unconscious-for'])] : [])])) {
      if (seconds > 0) moves.push(outside({ wait: durationOf(seconds) }, { world: { ...world, late: world.late + seconds }, events: [] }))
    }
    return moves
  }

  /** The main character talks, and if the game lets others do it, whoever differs from them in a way that matters here. */
  #speakers(game: Game<Sim<W>>): string[] {
    const { main, present } = this.story.host.party(game.world)
    if (this.story.content.settings['who-talks'] === 'main' && game.story.fates[main] === undefined) return [main]
    const seen = new Map([main, ...present].filter((c) => game.story.fates[c] === undefined).reverse().map((c) => [canonical(this.#facts.map((f) => this.story.host.fact(game.world, f, c))), c]))
    return [...seen.values()].reverse()
  }

  /** Whatever a step in a conversation leads to: moments that go on, or situations after it. */
  #visit(step: Step<Sim<W>> | null, way: Omit<Moment<W>, 'talk'>): number[] {
    if (!step || step.status === 'rejected') return []
    this.steps++
    // The game that is searched offers no other roll: success and failure are both followed anyway.
    if (step.status === 'failed') return this.#visit(this.story.stand(step.talk), way)
    if (step.status === 'question') return step.question.options.flatMap((o) => this.#visit(this.story.answer(step.talk, o.id), way))
    const now = way.toStep(way.choose, way.rolls)
    this.#hear(step, way.from, now)
    if (step.status !== 'talking') return [this.#add(calm(step.commit.game), way.from, now)]
    return [this.#add(step.talk.draft, way.from, now, { ...way, talk: step.talk })]
  }
  /** Notes faults, and what was reached. */
  #hear(step: Exclude<Step<Sim<W>>, { status: 'rejected' | 'question' | 'failed' }>, from: number, now: PlayStep): void {
    this.#note([...(step.status === 'talking' ? step.problems : []), ...(step.commit?.problems ?? [])], from, now)
    if (step.status !== 'talking') return
    this.nodes.add(keyOf(step.talk.at.node))
    for (const o of step.talk.view.options) if (o.state === 'open') this.options.add(keyOf(o.id))
  }
  /** Everything that can be said at a moment, with every result of a roll. And whoever is fed up walks away. */
  #picks({ talk, choose, rolls }: Pick<Moment<W>, 'talk' | 'choose' | 'rolls'>): { go: () => Step<Sim<W>>; choose: string[]; rolls: number[] }[] {
    const said = talk.view.options.filter((o) => o.state === 'open').flatMap((option) => (option.check ? this.#outcomes(option) : [{ force: null, noticed: false }]).map(({ force, noticed }) => {
      const forced = force === null ? talk : { ...talk, draft: { ...talk.draft, world: { ...talk.draft.world, force, noticed } } }
      return { go: () => this.story.choose(forced, option.id), choose: [...choose, option.id], rolls: force === null ? rolls : [...rolls, faceFor(force, { one: option.check!.one ?? false, twenty: option.check!.twenty ?? false })] }
    }))
    return [...said, { go: () => this.story.leave(talk), choose, rolls }]
  }
  /** What is noticed is followed both ways, but only where something depends on it here. Another line to say is nothing that does. */
  #outcomes({ id, check }: OptionView): { force: Force; noticed: boolean }[] {
    const both = this.slice.conditions.some((c) => asksNoticed(c, id)) && this.content.option(id)?.option.check?.notices.length ? [false, true] : [false]
    return both.flatMap((noticed) => outcomesOf(check!).map((force) => ({ force, noticed })))
  }
  #goOn(moment: Moment<W>): number[] {
    return this.#picks(moment).flatMap(({ go, choose, rolls }) => this.#visit(go(), { ...moment, choose, rolls }))
  }
  /** A conversation at random. */
  #wander(first: Step<Sim<W>> | null, toStep: ToStep, roll: (n: number) => number): Next<W> | null {
    let step = first
    let [choose, rolls]: [string[], number[]] = [[], []]
    while (step && step.status !== 'rejected') {
      this.steps++
      if (step.status === 'failed') { step = this.story.stand(step.talk); continue }
      if (step.status === 'question') { step = this.story.answer(step.talk, step.question.options[roll(step.question.options.length)]!.id); continue }
      this.#hear(step, 0, toStep(choose, rolls))
      if (step.status !== 'talking') return { game: calm(step.commit.game), step: toStep(choose, rolls) }
      const picks = this.#picks({ talk: step.talk, choose, rolls })
      const pick = choose.length > 40 ? picks.at(-1)! : picks[roll(picks.length)]!
      ;({ choose, rolls } = pick)
      step = pick.go()
    }
    return null
  }
}
const outcomesOf = ({ one, twenty }: CheckView): Force[] => ['success', 'failure', ...(twenty ? ['critical-success' as const] : []), ...(one ? ['critical-failure' as const] : [])]
const calm = <W>(game: Game<Sim<W>>): Game<Sim<W>> => (game.world.force === null ? game : { ...game, world: { ...game.world, force: null, noticed: false } })
const durationOf = (seconds: number) => (seconds % 86400 === 0 ? { days: seconds / 86400 } : seconds % 3600 === 0 ? { hours: seconds / 3600 } : { seconds })
/** The way to a situation, ready to be pasted into a playthrough. */
export const wayText = (steps: readonly PlayStep[]): string => (steps.length === 0 ? '' : `\n    The shortest way there:${steps.map((s) => `\n      - ${stepText(s)}`).join('')}`)
