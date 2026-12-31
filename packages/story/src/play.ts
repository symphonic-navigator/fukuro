// Plays a story without an app: single steps, as playthroughs write them and as the search tries them.
import type { Commit } from './commit.ts'
import { evaluate, say } from './conditions.ts'
import { readerOf } from './draft.ts'
import type { Step } from './dialogue.ts'
import { createStory, type Story } from './engine.ts'
import type { StoryContent } from './content.ts'
import { beats, type Host } from './host.ts'
import { keyOf, kindOf, type Json } from './names.ts'
import type { Problem } from './problems.ts'
import { secondsOf, type Effect, type PlaythroughDef, type PlayStep } from './schema.ts'
import type { Game } from './state.ts'

/** The world of a game with a clock that can be put forward, and with dice that can be decided. */
export interface Sim<W> { world: W; late: number; rolls: number[]; force: Force | null; /** Before a roll everything is done that helps. */ helped: boolean; /** Somebody notices what has helped. */ noticed: boolean }
/** How a roll shall end. A natural 20 or 1 counts only where the author gave it an outcome of its own. */
export type Force = 'success' | 'failure' | 'critical-success' | 'critical-failure'
/** The face that ends like this, if any does. */
export const faceFor = (force: Force, { one, twenty }: { one: boolean; twenty: boolean }): number => ({ 'critical-success': 20, 'critical-failure': 1, success: twenty ? 19 : 20, failure: one ? 2 : 1 })[force]
export const simOf = <W>(world: W): Sim<W> => ({ world, late: 0, rolls: [], force: null, helped: false, noticed: false })
/** What a deed earns is left out: no condition of a story sees it, and the search would take twice as long. */
export function simHost<W>(host: Host<W>): Host<Sim<W>> {
  const inside = (sim: Sim<W>, world: W): Sim<W> => (world === sim.world ? sim : { ...sim, world })
  return {
    vocabulary: host.vocabulary,
    party: (s) => host.party(s.world),
    here: (s) => host.here(s.world),
    fact: (s, name, character) => host.fact(s.world, name, character),
    holdings: (s) => host.holdings(s.world),
    give: (s, item, count, where) => inside(s, host.give(s.world, item, count, where)),
    take: (s, item, count) => inside(s, host.take(s.world, item, count)),
    clock: (s) => host.clock(s.world) + s.late,
    apply: (s, effect, who) => inside(s, host.apply(s.world, effect, who)),
    setFate: (s, character, fate) => inside(s, host.setFate(s.world, character, fate)),
    setHostile: (s, character, hostile) => inside(s, host.setHostile(s.world, character, hostile)),
    witnesses: (s, victim) => host.witnesses(s.world, victim),
    outlook: (s, check) => host.outlook(s.world, check),
    check(s, check, answers) {
      if (s.rolls.length === 0 && s.force === null) {
        const result = host.check(s.world, check, answers)
        return result.status === 'rolled' ? { ...result, world: inside(s, result.world) } : result
      }
      const plain = host.outlook(s.world, check)
      const helped = () => (host.helps ? host.outlook(s.world, { ...check, with: host.helps(s.world, check).most }) : plain)
      // What can be won with everything that helps can be won. Trying all choices would take forever and show nothing more.
      const hopeless = s.force !== null && s.force !== 'failure' && s.force !== 'critical-failure' && !(plain.possible && beats(check, check.twenty ? 19 : 20, plain.bonus))
      const outlook = s.helped || hopeless ? helped() : plain
      const bonus = outlook.possible ? outlook.bonus : 0
      const chance = outlook.possible ? outlook.chance : 0
      const noticed = s.noticed ? { noticed: true } : {}
      if (s.rolls.length > 0) {
        const [natural, ...rolls] = s.rolls as [number, ...number[]]
        const all = s.helped && check.notices?.length ? host.helps?.(s.world, check) : undefined
        const seen = all?.offers.some((o) => o.noticed && all.most.includes(o.id)) ? { noticed: true } : {}
        return { status: 'rolled', world: { ...s, rolls }, success: beats(check, natural, bonus), natural, bonus, total: natural + bonus, ...seen }
      }
      const force = s.force!
      if (check.one || check.twenty) {
        const natural = faceFor(force, check)
        return { status: 'rolled', world: s, success: outlook.possible && beats(check, natural, bonus), natural, bonus, total: natural + bonus, ...noticed }
      }
      const success = chance >= 1 || (chance > 0 && force === 'success')
      return { status: 'rolled', world: s, success, natural: null, bonus, total: bonus, ...noticed }
    },
    save: (s) => ({ world: host.save(s.world), late: s.late, rolls: s.rolls, force: s.force, helped: s.helped, noticed: s.noticed }),
    load(json) {
      const { world, ...rest } = json as unknown as Omit<Sim<W>, 'world'> & { world: Json }
      return { ...rest, world: host.load(world) }
    },
  }
}

/** A value that is simply there, without the deeds that lead to it. */
export const givenEffect = ({ given, is, of, toward }: Extract<PlayStep, { given: string }>): Effect => ({ set: given, ...(of === undefined ? {} : { of }), ...(toward === undefined ? {} : { toward }), to: is })

/** A step that cannot be done, in words for the author. */
export class CannotPlay extends Error {}

export class Player<W> {
  readonly story: Story<Sim<W>>
  game: Game<Sim<W>>
  readonly problems: Problem[] = []
  /** Quests that had an objective done before they began. */
  readonly early = new Set<string>()
  /** What was said, for "pnpm story play". */
  readonly heard: string[] = []
  constructor(story: Story<Sim<W>>, game: Game<Sim<W>>) {
    this.story = story
    this.game = game
  }
  static begin<W>(content: StoryContent, host: Host<W>, world: W, seed = 1): Player<W> {
    const story = createStory({ content, host: simHost(host) })
    const first = story.start(simOf(world), { seed })
    const player = new Player(story, first.game)
    player.problems.push(...first.problems)
    // Nothing can come before a quest that is there from the beginning.
    for (const e of first.events) if (e.type === 'quest' && e['is'] === 'active') player.early.add(String(e['quest']))
    return player
  }
  #report(...events: Parameters<Story<Sim<W>>['report']>[1]['events']): void {
    this.#took(this.story.report(this.game, { world: this.game.world, events }))
  }
  #took(commit: Commit<Sim<W>>): void {
    this.game = commit.game
    const begun = commit.events.filter((e) => e.type === 'quest' && e['is'] === 'active').map((e) => String(e['quest']))
    for (const e of commit.events) if (e.type === 'objective' && e['is'] === 'done' && begun.includes(String(e['quest']))) this.early.add(String(e['quest']))
    this.problems.push(...commit.problems)
  }
  #world(change: Partial<Sim<W>>): void {
    this.game = { ...this.game, world: { ...this.game.world, ...change } }
  }
  /** Picks the options one after the other. Whoever has nothing left to say walks away. */
  #converse(first: Step<Sim<W>> | null, choose: readonly string[]): void {
    const { story } = this
    const { content } = story
    let step = first
    const wanted = [...choose]
    for (let guard = 0; step; guard++) {
      if (step.status === 'rejected') throw new CannotPlay(step.because)
      if (step.status === 'failed') { step = story.stand(step.talk); continue }
      if (step.status === 'question') { step = story.answer(step.talk, step.question.options[0]!.id); this.#tellRolls(step, 0); continue }
      if (step.status !== 'talking') { this.#took(step.commit); break }
      this.problems.push(...step.problems)
      if (step.commit) this.#took(step.commit)
      const { view } = step.talk
      for (const line of view.lines) this.heard.push(`${line.voice ? content.nameOf(line.voice) : '…'}: ${line.text}`)
      const only = view.options.length === 1 && view.options[0]!.id === 'continue'
      const next: string | undefined = only ? 'continue' : wanted.shift()
      if (only && wanted[0] === 'continue') wanted.shift()
      if (next === undefined || guard > 1000) { step = story.leave(step.talk); continue }
      const option = view.options.find((o) => o.id === next || o.id.split('~')[0] === next || o.id.split('~')[1] === next.split('~')[1])
      if (option && !only) this.heard.push(`  > ${option.text}`)
      const before = step.talk.draft.story.log.length
      step = story.choose(step.talk, next)
      this.#tellRolls(step, before)
    }
    if (wanted.length > 0) throw new CannotPlay(`the conversation is over, but these are left to say: ${wanted.join(', ')}`)
  }
  /** Somebody who reads a playthrough wants to know why a roll went wrong. */
  #tellRolls(step: Step<Sim<W>>, since: number): void {
    const log = step.status === 'talking' ? step.talk.draft.story.log : step.status === 'ended' || step.status === 'paused' ? step.commit.game.story.log : []
    const roll = log.slice(since).findLast((e) => e.type === 'check')
    if (roll) this.heard.push(`    ${roll['roller']} rolls ${roll['skill']}: ${roll['natural'] ?? '-'} + ${roll['bonus']} = ${roll['total']} against ${roll['dc']}, ${roll['critical'] ? 'critical ' : ''}${roll['success'] ? 'success' : 'failure'}`)
  }
  perform(step: PlayStep): void {
    const { story } = this
    const { host } = story
    const main = host.party(this.game.world).main
    const world = () => this.game.world
    if ('talk' in step) {
      this.#world({ rolls: step.rolls, helped: step.helped ?? false })
      const begins = this.game.story.staged[0]?.start === step.talk
      if (begins) this.game = story.next(this.game).game
      else if (kindOf(step.talk) === 'dialogue' && story.content.find('dialogue', step.talk)?.['wants-to-talk'] && !story.wanting(this.game).some((w) => w.dialogue === step.talk)) throw new CannotPlay(`nobody wants to talk about ${step.talk} right now`)
      this.#converse(story.talk(this.game, { with: step.talk, ...(step.by === undefined ? {} : { by: step.by }) }), step.choose)
      this.#world({ rolls: [], helped: false })
    } else if ('get' in step) this.#took(story.report(this.game, { world: host.give(world(), step.get, step.count, step.into), events: [] }))
    else if ('lose' in step) this.#took(story.report(this.game, { world: host.take(world(), step.lose, step.count), events: [] }))
    else if ('kill' in step) this.#report({ type: 'fate', character: step.kill, is: 'dead', by: main, ...(step.seen ? {} : { witnesses: [] }) })
    else if ('attack' in step) this.#report({ type: 'attacked', character: step.attack, by: main, ...(step.seen ? {} : { witnesses: [] }) })
    else if ('enter' in step) this.#report({ type: 'entered', place: step.enter })
    else if ('wait' in step) {
      this.#world({ late: world().late + secondsOf(step.wait) })
      this.#report()
    } else if ('finish' in step) {
      const { action, game } = story.next(this.game)
      if (action?.start !== step.finish) throw new CannotPlay(`there is no ${step.finish} to finish${action ? `, but ${action.start}` : ''}`)
      this.game = game
      this.#world({ rolls: step.rolls, helped: step.helped ?? false })
      this.#report(...step.dead.map((character) => ({ type: 'fate', character, is: 'dead', by: main })), { type: 'action', action: step.finish, outcome: step.outcome })
      if (this.game.story.open) this.#converse(story.resume(this.game), step.choose)
      this.#world({ rolls: [], helped: false })
    } else if ('given' in step) this.#took(story.report(this.game, { world: world(), events: [], effects: [givenEffect(step)] }))
    else if ('do' in step) this.#took(story.report(this.game, { world: world(), events: [], effects: [step] }))
    else if ('report' in step) this.#report({ ...step.with, type: step.report })
    else if ('reload' in step) this.game = story.load(story.save(this.game)).game
    else for (const condition of step.expect) {
      const reader = readerOf(story, this.game, { speaker: main })
      const answer = evaluate(condition, reader)
      if (!answer.met) throw new CannotPlay(`expected something else: ${say(answer, story.content, 'author')}`)
    }
  }
}

export interface PlaythroughReport { playthrough: string; ok: boolean; because: string | null; problems: Problem[]; heard: string[]; /** Quests that had an objective done before they began. */ early: string[]; killed: string[]; /** What it has led to. */ reached: { nodes: string[]; options: string[]; reactions: string[] } }
/** The game at the end of a playthrough. */
export function endOf<W>(content: StoryContent, host: Host<W>, world: W, def: PlaythroughDef): Game<Sim<W>> {
  const player = Player.begin(content, host, world, def.seed)
  for (const step of def.do) player.perform(step)
  return player.game
}
export function runPlaythrough<W>(content: StoryContent, host: Host<W>, world: W, def: PlaythroughDef): PlaythroughReport {
  const player = Player.begin(content, host, world, def.seed)
  let because: string | null = null
  const steps: PlayStep[] = [...def.do, ...(def.expect.length > 0 ? [{ expect: def.expect }] : [])]
  steps.every((step, i) => {
    try {
      player.heard.push(`- ${stepText(step)}`)
      player.perform(step)
      return true
    } catch (error) {
      if (!(error instanceof CannotPlay)) throw error
      because = `step ${i + 1}, ${stepText(step)}: ${error.message}`
      return false
    }
  })
  const { log } = player.game.story
  const said = log.filter((r) => r.type === 'said')
  const reached = { nodes: said.map((r) => keyOf(String(r['node']))), options: said.flatMap((r) => (r['open'] as string[]).map(keyOf)), reactions: log.filter((r) => r.type === 'reacted').map((r) => String(r['reaction'])) }
  return { playthrough: def.id, ok: because === null, because, problems: player.problems, heard: player.heard, early: [...player.early], killed: def.do.flatMap((s) => ('kill' in s ? [s.kill] : 'finish' in s ? s.dead : [])), reached }
}

/** A step as one would write it in YAML. */
export function stepText(step: PlayStep): string {
  const text = (value: Json): string =>
    Array.isArray(value) ? `[${value.map(text).join(', ')}]`
      : value !== null && typeof value === 'object' ? `{ ${Object.entries(value).map(([k, v]) => `${k}: ${text(v)}`).join(', ')} }`
        : typeof value === 'string' && !/^[\w][\w.~:-]*$/.test(value) ? JSON.stringify(value) : String(value)
  const shown = Object.entries(step).filter(([k, v]) => !(Array.isArray(v) && v.length === 0 && k !== 'choose') && !(k === 'count' && v === 1) && !(k === 'into' && v === 'carried') && !(k === 'seen' && v === true) && !(k === 'choose' && 'finish' in step && (v as unknown[]).length === 0))
  return text(Object.fromEntries(shown) as Json)
}
