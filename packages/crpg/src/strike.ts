// Spells that harm or are aimed at the ground, while nobody fights yet. They need squares, so for as long as somebody aims,
// everybody stands where a fight would put them. Whoever is struck fights back: then the spell is the beginning of a fight.
import { answer, castable, caughtBy, change, costOf, deviceOf, execute, finishCast, isHarmful, look, needsSquares, newTurn, outcomeFor, QuestionSignal, space, World, type Action, type AnyCommand, type GameEvent, type GameState, type Point, type Result } from '@fukuro/rules'
import { hearing } from '@fukuro/world'
import { squaresNow } from './brawl.ts'
import { deedProblem, spentBy } from './deeds.ts'
import { fixturesOf, thingsAfter } from './fixtures.ts'
import { layerSecrets } from './ground.ts'
import type { Ability } from './kit.ts'
import { goAndSee, isHidden, settingsOf, watchers } from './meet.ts'
import { freeAll, helpUp, staysHome, withPets } from './party.ts'
import { Draft, marching, placeOfSquare, sideOf, type RunDeps, type RunEvent } from './run.ts'
import { enmities, fightSide, HEROES, isFoe, isOurs } from './sides.ts'
import type { StoryWorld } from './story.ts'
import { visible } from './tale.ts'

/** Is this aimed with squares, and may begin a fight? Everything else that works on the road is a deed. */
export const isStrike = (ability: Ability, { content }: Pick<RunDeps, 'content'>): boolean => ability.action !== null && needsSquares(content.action(ability.action))

/**
 * The game as if it were somebody's turn in a fight, with everybody who is around: what aiming needs to know. Nothing is
 * rolled, and nothing of it is kept. Those who are no enemies count as friends, so that nobody is offered as a target who
 * has done nothing. `all`: with those who lie in wait too. They are no secret for the rules, but for whoever aims.
 */
export function momentOf(world: StoryWorld, deps: RunDeps, who: string, all = false): GameState | null {
  const { ground, content, scene } = deps
  if (world.brawl || !marching(world, content).includes(who)) return null
  const ours = (id: string) => isOurs(world, id)
  const here = visible(world).filter((id) => world.places[id] && !world.game.creatures[id]!.dead && !staysHome(world.game, id) && (all || ours(id) || !isHidden(world, deps, id)))
  const { map, squareFor, squareOf } = squaresNow(world, deps, here)
  // Whoever casts keeps their square, and then the party theirs.
  const rank = (id: string) => (id === who ? 0 : ours(id) ? 1 : 2)
  const standing = here.flatMap((id) => { const at = squareFor(id); return at ? [{ id, at }] : [] }).sort((a, b) => rank(a.id) - rank(b.id))
  if (standing[0]?.id !== who) return null
  const sides = Object.fromEntries(here.map((id) => [id, fightSide(world, deps, id)]))
  const angry = new Set(here.filter((id) => isFoe(world, deps, id)).map((id) => sides[id]))
  const enmity = enmities(world, deps, here).map((e) => { const other = e.sides.find((s) => s !== HEROES); return e.sides.includes(HEROES) && !angry.has(other) ? { ...e, level: 0 } : e })
  const strangers = [...new Set(Object.values(sides))].filter((s) => s !== HEROES)
  return change(world.game, content, (w) => {
    w.state.pending = null
    for (const { id } of standing) if (!ours(id)) Object.assign(w.creature(id), { side: sides[id], controller: 'ai' })
    w.creature(who).controller = 'player'
    layerSecrets(w, scene, ground, squareOf)
    w.state.encounter = {
      map, positions: {}, order: [], current: 0, round: 1, surprise: false, unaware: [], acted: here.filter(ours), turns: {}, opportunities: {}, ready: {}, delaying: [], waiting: [], casting: {}, finished: [],
      fixtures: fixturesOf(world, deps, strangers), coming: [], winner: null, outcome: null, enmity, truces: [], gone: [], recognised: [], place: null, first: null, partyCanDie: settingsOf(deps).heroesKillable,
    }
    const { encounter } = w.state
    for (const { id, at } of standing) {
      const free = space.nearestFree(w, id, at)
      if (!free) continue
      encounter.positions[id] = free
      encounter.order.push({ creature: id, initiative: 0 })
      // Nobody strikes back before there is a fight.
      if (id !== who) encounter.opportunities[id] = 1000
      w.touch()
    }
    encounter.turns[who] = newTurn(w, who, false)
  }).state
}

/** What a cast, a use or an item does, and at whom or where it is aimed. */
function strikeOf(w: World, command: AnyCommand): { action: Action; casterLevel: number } | null {
  const c = command as Record<string, unknown> & { actor: string }
  if (command.type === 'cast') {
    const option = castable(w, c.actor).find((o) => o.book === c['book'] && o.spell === c['spell'] && o.level === c['level'])
    return option ? { action: w.content.action(option.spell), casterLevel: option.casterLevel } : null
  }
  if (command.type === 'use') return { action: w.content.action(String(c['action'])), casterLevel: w.stat(c.actor, 'level').total }
  const device = command.type === 'use-item' ? deviceOf(w, String(c['item'])) : null
  return device && { action: device.action, casterLevel: device.casterLevel }
}
/** Whom this would harm, without the party. Whoever is immune has been attacked all the same. */
export function struckBy(world: StoryWorld, moment: GameState, { content }: Pick<RunDeps, 'content'>, command: AnyCommand): string[] {
  return look(moment, content, (w) => {
    const strike = strikeOf(w, command)
    if (!strike) return []
    const { targets, at } = command as { targets?: string[]; at?: Point }
    const actor = String((command as { actor?: string }).actor)
    const caught = caughtBy(w, { actor, ...strike }, { targets, at }).filter((id) => !isOurs(world, id) && !w.creature(id).dead)
    const does = (id: string) => outcomeFor(w, actor, strike.action, id).does
    return [...new Set(caught.filter((id) => does(id) === 'harms' || (isHarmful(strike.action) && does(id) !== 'helps')).map((id) => master(world, id)))]
  })
}
/** Whoever belongs to somebody leaves the quarrel to them. */
const master = (world: StoryWorld, id: string): string => { const to = world.game.creatures[id]?.link?.to; return to && world.game.creatures[to] ? to : id }

export type Struck =
  | { ok: false; because: string }
  /** Somebody would be struck: nothing has happened yet, and a fight with these has to begin first. */
  | { ok: true; against: string[] }
  /** It is done. `shown` has the squares, for the pictures. `hurt`: whom it has harmed after all, by a detour such as a barrel. */
  | { ok: true; against: null; world: StoryWorld; events: RunEvent[]; shown: GameState; hurt: string[] }

/** Casts something that is aimed with squares. If it strikes nobody it is done at once, and may be heard. */
export function doStrike(world: StoryWorld, deps: RunDeps, who: string, ability: Ability, command: AnyCommand): Struck {
  const { content } = deps
  const no = (because: string): Struck => ({ ok: false, because })
  const problem = deedProblem(world, deps, who, ability)
  if (problem !== null) return no(problem)
  const moment = momentOf(world, deps, who, true)
  if (!moment) return no('cannot act now')
  const strike = look(moment, content, (w) => { const it = strikeOf(w, command); return it && { ...it, cost: costOf(w, who, it.action) } })
  if (!strike) return no('not there now')
  let result: Result = execute(moment, command, content)
  while (result.status === 'question') result = answer(result.state, quietly(result.question.options), content)
  if (result.status === 'rejected') return no(result.reason)
  const against = struckBy(world, moment, deps, command)
  if (against.length > 0) return { ok: true, against }

  // On the road a spell that takes a round is waited for.
  const done = finished(result.state, content, who)
  const shown = done.state
  const events = [...result.events, ...done.events].filter((e) => e.type !== 'combat-ended' && e.type !== 'work')
  const after = thingsAfter(world, shown, deps)
  const party = withPets(world.game, world.game.party.filter((m) => m.as !== 'reserve').map((m) => m.creature))
  const { state } = change(shown, content, (w) => {
    helpUp(w, party.filter((id) => w.state.creatures[id]))
    if (settingsOf(deps).held === 'end') freeAll(w, party)
    for (const [id, old] of Object.entries(world.game.creatures)) if (w.state.creatures[id] && !isOurs(world, id)) Object.assign(w.creature(id), { side: old.side, controller: old.controller })
    w.creature(who).controller = world.game.creatures[who]!.controller
    w.removeWhere((ends) => ends.on === 'combat-end', 'nobody fights')
    w.state.encounter = null
    w.state.secrets = structuredClone(world.game.secrets)
    w.touch()
  })
  const places = { ...after.world.places }
  for (const [id, at] of Object.entries(shown.encounter!.positions)) {
    const before = moment.encounter!.positions[id]
    if (!state.creatures[id] || (before && space.keyOf(before) === space.keyOf(at))) continue
    places[id] = placeOfSquare(deps.ground, shown.encounter!.map, at, sideOf(state, content, id), places[id]?.facing ?? places[who]!.facing)
  }
  const rounds = world.rounds && { gone: { ...world.rounds.gone, [who]: (world.rounds.gone[who] ?? 0) + spentBy(world, deps, who, strike.cost) } }
  const draft = new Draft({ ...after.world, game: state, places, rounds }, deps)
  const at = (command as { at?: Point }).at
  if (isHarmful(strike.action)) startle(draft, at ? placeOfSquare(deps.ground, shown.encounter!.map, at, 1) : places[who]!)
  const worse = (id: string) => { const [old, now] = [world.game.creatures[id]!, state.creatures[id]]; return now !== undefined && (now.damage > old.damage || (now.dead && !old.dead)) }
  return {
    ok: true, against: null, world: draft.world, shown, hurt: [...new Set(Object.keys(world.game.creatures).filter((id) => !isOurs(world, id) && worse(id)).map((id) => master(world, id)))],
    events: [...events.map((event: GameEvent): RunEvent => ({ type: 'rules', event })), ...after.changed.map(({ object, state }): RunEvent => ({ type: 'object', object, state, by: who }))],
  }
}
/** Does what somebody has begun, without the round it takes. */
function finished(state: GameState, content: RunDeps['content'], who: string): { state: GameState; events: GameEvent[] } {
  const work = state.encounter?.casting[who]
  if (!work) return { state, events: [] }
  const answers: { question: string; choice: string }[] = []
  for (;;) {
    const w = new World(structuredClone(state), content, { answers })
    w.state.encounter!.casting[who]!['left'] = 1
    try {
      finishCast(w, who)
      return { state: w.state, events: w.run.events }
    } catch (error) {
      if (!(error instanceof QuestionSignal)) throw error
      answers.push({ question: error.question.id, choice: quietly(error.question.options) })
    }
  }
}
/** Nobody is asked on the road: whatever has a no is left alone, and otherwise the first will do. */
const quietly = (options: readonly { id: string }[]): string => (options.find((o) => o.id === 'no') ?? options[0]!).id
/** Enemies who hear a blast go and look, as they do for the noise of a fight. */
function startle(draft: Draft, at: { x: number; y: number; layer: number }): void {
  const { world, deps } = draft
  const heard = hearing(deps.ground, at, settingsOf(deps).fight, { objects: world.objects })
  for (const id of watchers(world, deps)) {
    if (isHidden(world, deps, id) || heard(world.places[id]!) === Infinity) continue
    goAndSee(draft, id, at)
  }
}
