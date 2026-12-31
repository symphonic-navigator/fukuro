// What heroes do for each other between the fights: a spell, an ability, a potion. What harms or needs a place stands in strike.ts. The rules say what is possible, the places say who is near enough.
import { actionValue, answer, castable, costOf, execute, look, rangeOf, targetProblem, maxTargets, onlyInFight, type Action, type AnyCommand, type Cost, type GameState, type Instance, type Result, type World } from '@fukuro/rules'
import { isBlessing, keyOf, kit, type Ability, type Shortcut } from './kit.ts'
import { marching, strideOf, type RunDeps, type RunEvent, type RunSettings } from './run.ts'
import { isOurs } from './sides.ts'
import type { StoryWorld } from './story.ts'

/** Between fights people come close if they are wanted, so from this many feet on a touch is enough. */
export const CLOSE = 30

/** What deeds ask about the game. The scene has no say in them. */
export interface DeedDeps { content: RunDeps['content']; settings?: Partial<Pick<RunSettings, 'prepare'>> | undefined }
export interface DeedAim {
  /** Everybody it can be meant for, the doer among them. Null: it needs no aim and is done at once. */
  whom: { id: string; problem: string | null }[] | null
  /** How many can be chosen. */
  count: number
}
interface Ready { ability: Ability; action: Action; casterLevel: number }

const abilityOf = (world: StoryWorld, { content }: DeedDeps, who: string, shortcut: Shortcut): Ability | undefined => kit(world.game, content, who).find((a) => a.key === keyOf(shortcut))
function levelFor(w: World, who: string, ability: Ability): number {
  const { shortcut } = ability
  if (shortcut.kind === 'spell') return castable(w, who).find((o) => o.book === shortcut.book && o.spell === shortcut.spell && o.level === shortcut.level)?.casterLevel ?? 1
  return shortcut.kind === 'potion' || shortcut.kind === 'device' ? w.content.item(shortcut.base).useLevel ?? 1 : w.stat(who, 'level').total
}
/** The time a deed takes when it goes round by round: a part of what somebody walks in one. */
const SHARE: Record<Cost, number> = { free: 0, swift: 0, immediate: 0, move: 0.5, standard: 0.5, 'full-round': 1, '1-round': 1 }
export const spentBy = (world: StoryWorld, { content }: DeedDeps, who: string, cost: Cost): number => SHARE[cost] * strideOf(world, content, who)

/** Why somebody cannot do this now, or null. */
export function deedProblem(world: StoryWorld, deps: DeedDeps, who: string, ability: Ability): string | null {
  if (ability.problem !== null) return ability.problem
  if (ability.action === null) return 'only in a fight'
  if (!world.places[who]) return 'is somewhere else'
  if (!marching(world, deps.content).includes(who)) return 'cannot act now'
  return world.rounds && (world.rounds.gone[who] ?? 0) + spentBy(world, deps, who, ability.cost) > strideOf(world, deps.content, who) + 1e-6 ? 'no time left in this round' : null
}
function readyFor(world: StoryWorld, deps: DeedDeps, who: string, shortcut: Shortcut, known?: Ability): Ready | string {
  const ability = known ?? abilityOf(world, deps, who, shortcut)
  if (!ability) return 'not there now'
  const problem = deedProblem(world, deps, who, ability)
  if (problem !== null) return problem
  const action = deps.content.action(ability.action!)
  // What harms or needs a place is aimed with squares: see strike.ts.
  const waits = onlyInFight(action)
  if (waits !== null) return waits
  return { ability, action, casterLevel: look(world.game, deps.content, (w) => levelFor(w, who, ability)) }
}
const feetBetween = (world: StoryWorld, a: string, b: string): number => {
  const [from, to] = [world.places[a]!, world.places[b]!]
  return Math.max(Math.hypot(from.x - to.x, from.y - to.y) * 5, Math.abs(from.height - to.height))
}
const ours = (world: StoryWorld): string[] => Object.keys(world.places).filter((id) => world.game.creatures[id] && isOurs(world, id))

/** Whom a deed can be meant for, or why it cannot be done. `known`: as with doDeed. */
export function deedAim(world: StoryWorld, deps: DeedDeps, who: string, shortcut: Shortcut, known?: Ability): DeedAim | string {
  const ready = readyFor(world, deps, who, shortcut, known)
  return typeof ready === 'string' ? ready : aimOf(world, deps, who, ready)
}
function aimOf(world: StoryWorld, deps: DeedDeps, who: string, { action, casterLevel, ability }: Ready): DeedAim {
  if (ability.shortcut.kind === 'potion' || !action.target.kind.startsWith('creature')) return { whom: null, count: 0 }
  const p = { actor: who, action, casterLevel }
  return look(world.game, deps.content, (w) => ({
    count: maxTargets(w, p),
    whom: ours(world).map((id) => ({ id, problem: targetProblem(w, p, id) ?? (feetBetween(world, who, id) > Math.max(CLOSE, rangeOf(w, p)) ? 'too far away' : null) })),
  }))
}
/** What lasts for minutes a level holds until the next night, if the game says so. */
function untilNight(before: GameState, after: GameState, who: string, casterLevel: number): GameState {
  const lasts = (it: Instance) => it.source === who && it.ends.some((e) => e.on === 'rounds' && e.left >= casterLevel * 10) && (before.instances[it.id] === undefined || JSON.stringify(before.instances[it.id]) !== JSON.stringify(it))
  return { ...after, instances: Object.fromEntries(Object.entries(after.instances).map(([id, it]) => [id, lasts(it) ? { ...it, ends: [...it.ends.filter((e) => e.on !== 'rounds'), { on: 'rest' as const }] } : it])) }
}
export type Did = { ok: true; world: StoryWorld; events: RunEvent[] } | { ok: false; because: string }
/** All the small spells that help, one after the other. One that does not work on somebody leaves the others alone. */
function blessAll(world: StoryWorld, deps: DeedDeps, who: string, targets: readonly string[]): Did {
  const small = kit(world.game, deps.content, who).filter((a) => isBlessing(a, deps.content))
  let [now, because]: [StoryWorld, string] = [world, 'not there now']
  const events: RunEvent[] = []
  let any = false
  for (const { shortcut } of small) {
    const did = doDeed(now, deps, who, shortcut, targets)
    if (!did.ok) { because = did.because; continue }
    any = true
    now = did.world
    events.push(...did.events)
  }
  return any ? { ok: true, world: now, events } : { ok: false, because }
}
/** Does it. What spreads around the doer reaches everybody of the party who is near enough. `known`: the ability in this world, for whoever has just asked for it. */
export function doDeed(world: StoryWorld, deps: DeedDeps, who: string, shortcut: Shortcut, targets: readonly string[] = [], known?: Ability): Did {
  const no = (because: string): Did => ({ ok: false, because })
  const { content } = deps
  if (shortcut.kind === 'order' && shortcut.order === 'little-blessings') return blessAll(world, deps, who, targets)
  const ready = readyFor(world, deps, who, shortcut, known)
  if (typeof ready === 'string') return no(ready)
  const { ability, action, casterLevel } = ready
  const aim = aimOf(world, deps, who, ready)
  if (aim.whom) {
    if (targets.length === 0) return no('needs a target')
    for (const id of targets) {
      const one = aim.whom.find((o) => o.id === id)
      if (!one || one.problem !== null) return no(one?.problem ?? 'not one of the party')
    }
  }
  const size = action.target.kind === 'burst' ? look(world.game, content, (w) => actionValue(w, { actor: who, casterLevel }, action.target.size)) : 0
  const meant = aim.whom ? [...targets] : action.target.kind === 'burst' ? ours(world).filter((id) => feetBetween(world, who, id) <= size) : undefined
  const toward = meant ? { targets: meant } : {}
  const command: AnyCommand | null = shortcut.kind === 'spell' ? { type: 'cast', actor: who, book: shortcut.book, spell: shortcut.spell, level: shortcut.level, ...toward }
    : shortcut.kind === 'action' ? { type: 'use', actor: who, action: shortcut.action, ...toward }
      : shortcut.kind === 'potion' || shortcut.kind === 'device' ? { type: 'use-item', actor: who, item: ability.item!, ...toward } : null
  if (!command) return no('only in a fight')
  const cost = shortcut.kind === 'potion' || shortcut.kind === 'device' ? ability.cost : look(world.game, content, (w) => costOf(w, who, action))
  // Nothing is at stake on the road that somebody has to be asked about: whatever has a no is left alone.
  let result: Result = execute(world.game, command, content)
  while (result.status === 'question') result = answer(result.state, (result.question.options.find((o) => o.id === 'no') ?? result.question.options[0]!).id, content)
  if (result.status === 'rejected') return no(result.reason)
  const rounds = world.rounds && { gone: { ...world.rounds.gone, [who]: (world.rounds.gone[who] ?? 0) + spentBy(world, deps, who, cost) } }
  return { ok: true, world: { ...world, game: deps.settings?.prepare?.long ? untilNight(world.game, result.state, who, casterLevel) : result.state, rounds }, events: result.events.map((event) => ({ type: 'rules', event })) }
}
