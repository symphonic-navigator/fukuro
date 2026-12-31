// Little blessings that are switched on once and stay on: what somebody can cast as often as they like is renewed by itself, as long as nobody fights. What is switched on for whom lies in the plan of the preparations, in the part "always".
// It says nothing and shows nothing. Recipe: docs/cookbook/let-the-party-prepare.md.
import { change, type Content, type GameEvent, type GameState } from '@fukuro/rules'
import { deedAim, doDeed, type DeedAim } from './deeds.ts'
import { keyOf, kit, shines, type Ability } from './kit.ts'
import { activeParty } from './party.ts'
import { EVERYBODY, firstPlan, plannedOn, prepBoard, prepLine, prepLines, prepSettings } from './preparing.ts'
import type { RunDeps, RunSettings } from './run.ts'
import type { StoryWorld } from './story.ts'

export interface UpkeepDeps { content: Content; settings?: Partial<Pick<RunSettings, 'prepare'>> | undefined }
/** With so many rounds left it is renewed, or at half of its time if that is less. More than a symbol waits before it blinks. */
const SOON = 5

/** Whether it could be free at all. Only a first look, so that nobody works out a whole plan for nothing. */
const mayBeFree = (id: string, content: Content): boolean => {
  if (!content.has(id)) return false
  const { uses, spell, apply } = content.action(id)
  return uses === undefined && (!spell || Object.values(spell.lists).includes(0)) && !(apply.length > 0 && shines(content.action(id), content))
}
/** Is anything to be done? It is asked in every round of the clock, and mostly nothing is. */
function lacks(world: StoryWorld, { content }: UpkeepDeps, lines: readonly (readonly [string, readonly string[]])[], enough: number): boolean {
  const people = activeParty(world.game).filter((id) => world.places[id])
  const there = new Set(Object.values(world.game.instances).filter((it) => it.bearer.kind === 'creature' && it.ends.every((e) => (e.on === 'rounds' ? e.left : e.on === 'clock' ? e.at - world.game.clock : Infinity) > enough)).map((it) => `${it.feature} ${it.bearer.id}`))
  return lines.some(([id, on]) => {
    const gives = content.action(id).apply[0]?.feature
    return people.some((p) => (on.includes(EVERYBODY) || on.includes(p)) && (gives === undefined || !there.has(`${gives} ${p}`)))
  })
}
/**
 * The world with every little blessing in place that is switched on. Whoever lies on the ground or is too far away casts nothing, and nobody misses it.
 * `fresh`: all of them have their whole time again.
 */
export function keepUp(world: StoryWorld, deps: UpkeepDeps, { fresh = false }: { fresh?: boolean } = {}): StoryWorld {
  const { content } = deps
  const { always, first } = prepSettings(deps)
  if (!always || world.game.encounter) return world
  const { plan: own } = world.preparations
  if (own) {
    const lines = Object.entries(own).filter(([id, line]) => line.on.length > 0 && (line.when === null || line.when === 'always') && mayBeFree(id, content)).map(([id, line]) => [id, line.on] as const)
    if (lines.length === 0 || !lacks(world, deps, lines, fresh ? Infinity : SOON)) return world
  } else if (first !== 'suggestion' && !first.some((id) => mayBeFree(id, content))) return world
  const board = prepBoard(world, deps)
  const plan = own ?? firstPlan(board, deps)
  let now: StoryWorld = { ...world, rounds: null }
  const kits = new Map<string, Ability[]>()
  const aims = new Map<string, DeedAim | string>()
  /** What somebody would do it with, and whom they reach. Nobody moves meanwhile, and it costs nothing, so it is looked up once. */
  const ableTo = (who: string, id: string, target: string): Ability | null => {
    const known = kits.get(who) ?? kit(now.game, content, who)
    kits.set(who, known)
    const ability = known.find((a) => a.action === id && a.left === null && (a.shortcut.kind === 'action' || (a.shortcut.kind === 'spell' && a.shortcut.level === 0)))
    if (!ability) return null
    const key = `${who} ${keyOf(ability.shortcut)}`
    const aim = aims.get(key) ?? deedAim(now, deps, who, ability.shortcut, ability)
    aims.set(key, aim)
    return typeof aim === 'string' || (aim.whom && aim.whom.find((it) => it.id === target)?.problem !== null) ? null : ability
  }
  /** What is still there only gets its time back: the same as another casting, and many times faster. */
  const again: { feature: string; on: string; rounds: number }[] = []
  for (const buff of prepLines(board, plan, 'always')) {
    const { by } = prepLine(plan, buff.id)
    const ways = buff.ways.filter((w) => w.kind === 'cantrip')
    const feature = buff.ways[0]!.gifts[0]!.feature
    for (const target of plannedOn(plan, buff)) {
      const running = board.running[buff.id]?.[target]
      if (running && (fresh ? running.left >= running.of : running.left > Math.min(SOON, running.of / 2))) continue
      for (const way of ways.filter((w) => (buff.aim === 'self' ? w.who === target : by === null || w.who === by))) {
        const ability = ableTo(way.who, buff.id, target)
        if (!ability) continue
        if (running && way.gifts.length === 1) { again.push({ feature, on: target, rounds: way.rounds }); break }
        const did = doDeed(now, deps, way.who, ability.shortcut, buff.aim === 'self' || buff.aim === 'all' ? [] : [target], ability)
        if (did.ok) { now = did.world; break }
      }
      if (buff.aim === 'all') break
    }
  }
  const { game } = again.length === 0 ? now : { game: change(now.game, content, (w) => {
    for (const { feature, on, rounds } of again) for (const it of Object.values(w.state.instances)) if (it.feature === feature && it.bearer.id === on) for (const end of it.ends) if (end.on === 'rounds') end.left = rounds
  }).state }
  return game === world.game ? world : { ...world, game }
}

/** The first moment of a fight uses some of them up: everybody tries to tell what stands before them. No time has gone by, so whoever had one still has it for the first blow. */
export function keptThrough(before: StoryWorld, after: GameState, events: GameEvent[], deps: UpkeepDeps): { state: GameState; events: GameEvent[] } {
  const { content } = deps
  const plan = before.preparations.plan ?? {}
  const { always, first } = prepSettings(deps)
  if (!always) return { state: after, events }
  const ids = before.preparations.plan ? Object.entries(plan).filter(([, l]) => l.on.length > 0 && (l.when === null || l.when === 'always')).map(([id]) => id) : first === 'suggestion' ? content.ofKind('action').filter((a) => a.spell).map((a) => a.id) : first
  const kept = new Set(ids.filter((id) => mayBeFree(id, content)).flatMap((id) => content.action(id).apply.map((a) => a.feature)))
  const lost = Object.values(before.game.instances).filter((it) => kept.has(it.feature) && it.bearer.kind === 'creature' && !after.instances[it.id] && after.creatures[it.bearer.id])
  if (lost.length === 0) return { state: after, events }
  return {
    state: { ...after, instances: { ...after.instances, ...Object.fromEntries(lost.map((it) => [it.id, it])) } },
    events: events.filter((e) => e.type !== 'removed' || !lost.some((it) => it.feature === e.feature && it.bearer.id === e.target)),
  }
}
