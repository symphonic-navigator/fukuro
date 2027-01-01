// What a scene has planned for its fights: reinforcements, phases of a boss, other goals than to beat everybody.
// It only looks at the fight as it stands. What has happened already is written down in the world, and saved with it.
import { holdsOut, look, space, type AnyCommand, type Content, type GameState, type Json, type World } from '@fukuro/rules'
import { locationIn, standIn } from './ground.ts'
import { squaresOfPlace, whoIs } from './fixtures.ts'
import { Draft, freePlace, type RunDeps, type RunEvent } from './run.ts'
import type { ObjectState, Scene, SceneFight, When } from './scene.ts'
import { HEROES } from './sides.ts'
import { isSceneTrap } from './traps.ts'
import type { StoryWorld } from './story.ts'

export interface Said { /** The creature, or null if it is only told. */ who: string | null; text: string }
export interface Plan { world: StoryWorld; entering: string[]; commands: AnyCommand[]; events: RunEvent[]; said: Said[]; effects: Record<string, Json>[] }

/** Whether there is more to a fight here than those who fight: things to use, places, a plan. Then it needs the running world. */
export const isDirected = (scene: Scene): boolean => scene.fights.length + scene.places.length + scene.objects.length > 0
/** Whether this fight of the scene is the one that goes on. */
export const fightCounts = (fight: SceneFight, world: StoryWorld, { scene }: Pick<RunDeps, 'scene'>, game: GameState): boolean => {
  const { positions = {}, gone = [] } = game.encounter ?? {}
  return countsWith(fight, world, scene, game, (id) => positions[id] !== undefined || gone.includes(id))
}
const countsWith = (fight: SceneFight, world: StoryWorld, scene: Scene, game: GameState, takesPart: (id: string) => boolean): boolean => !fight.with || whoIs(scene, world.ids, fight.with, game).some(takesPart)
/** Whether something is true at this moment of the fight. */
export function holds(when: When, fight: Pick<SceneFight, 'key'>, world: StoryWorld, deps: RunDeps, game: GameState): boolean {
  const { encounter } = game
  if (!encounter) return false
  const { scene, ground, content } = deps
  const ids = (names: string | readonly string[]) => whoIs(scene, world.ids, names, game)
  return look(game, content, (w) => {
    /** Not in it any more: dead, down, or away. Whoever has not come yet is not. */
    const out = (id: string) => encounter.gone.includes(id) || w.creature(id).dead || (encounter.positions[id] !== undefined && !w.isUp(id))
    const works = (who: string | undefined, list: readonly { who: string; what: readonly (string | null)[] }[], what: string) => list.some((f) => f.what.includes(what) && (who === undefined || ids(who).includes(f.who)))
    const is = (q: When): boolean => {
      if (q.round !== undefined && encounter.round < q.round) return false
      if (q.after !== undefined && encounter.round <= q.after) return false
      if (q.health) { const all = ids(q.health.of); if (!all.some((id) => w.hp(id) <= w.stat(id, 'hp').total * q.health!.below)) return false }
      if (q.fallen !== undefined) {
        const { of, count } = typeof q.fallen === 'object' && !Array.isArray(q.fallen) ? q.fallen : { of: q.fallen, count: undefined }
        const all = ids(of)
        if (all.length === 0 || all.filter(out).length < (count ?? all.length)) return false
      }
      if (q.enters) {
        const place = scene.places.find((p) => p.key === q.enters!.place)
        const squares = place ? squaresOfPlace(ground, world.objects, place) : []
        if (!ids(q.enters.who).some((id) => encounter.positions[id] && w.isUp(id) && space.squaresOf(w, id).some((s) => squares.includes(space.keyOf(s))))) return false
      }
      if (q.done && !works(q.done.who, encounter.finished.map(({ who, what }) => ({ who, what: [what] })), q.done.what)) return false
      if (q.begun && !works(q.begun.who, workNow(w), q.begun.what)) return false
      if (q.object && world.objects[q.object.key] !== q.object.is) return false
      if (q.cleared !== undefined && q.cleared !== cleared(w)) return false
      if (q.happened !== undefined && world.brawl?.happened?.[q.happened.includes(':') ? q.happened : `${fight.key}:${q.happened}`] === undefined) return false
      if (q.any && !q.any.some(is)) return false
      return !q.not || !is(q.not)
    }
    return is(when)
  })
}
const workNow = (w: World) => Object.entries(w.state.encounter!.casting).map(([who, c]) => ({ who, what: [c['action'], c['spell'], c['thing']].map((v) => (typeof v === 'string' ? v : null)) }))
const cleared = (w: World): boolean => !w.present().some((id) => w.isUp(id) && w.present().some((hero) => w.creature(hero).side === HEROES && !w.isAlly(hero, id)))

const nameOf = (fight: SceneFight, kind: 'event' | 'goal', index: number, key: string | undefined) => `${fight.key}:${key ?? `${kind}-${index + 1}`}`
/** Whether this will be true some time, whatever anybody does. Then the others have to be waited for. */
const certain = (when: When): boolean => Object.entries(when).every(([key, v]) => v === undefined || key === 'round' || key === 'after' || key === 'cleared')
/**
 * Those who will come for sure and are not here yet. As long as there are any, the fight is not over.
 * Whoever comes by the clock alone is only waited for while somebody the plan is for holds out, or is still to come:
 * once the boss lies there, nobody waits for his helpers. What asks for `cleared` is a wave of its own.
 * It is also asked before the fight begins. Then there is no encounter yet, and `here` says who will be in it.
 */
export function expected(scene: Scene, world: StoryWorld, here: readonly string[], content: Content): string[] {
  const happened = world.brawl?.happened ?? {}
  const { game } = world
  const { encounter } = game
  const all = scene.fights.filter((f) => countsWith(f, world, scene, game, (id) => here.includes(id) || (encounter?.gone.includes(id) ?? false))).flatMap((f) => {
    const planned = f.events.flatMap((e, i) => {
      if (!certain(e.when) || happened[nameOf(f, 'event', i, e.key)] !== undefined) return []
      const ids = e.do.flatMap((d) => ('enter' in d ? whoIs(scene, world.ids, d.enter) : [])).filter((id) => world.game.creatures[id] && !world.game.creatures[id]!.dead && !here.includes(id))
      return [{ ids, wave: e.when.cleared !== undefined }]
    })
    const leaders = f.with && whoIs(scene, world.ids, f.with, game)
    const led = !leaders || planned.some((p) => p.ids.some((id) => leaders.includes(id))) || look(game, content, (w) => leaders.some((id) => (encounter ? holdsOut(w, id) : here.includes(id) && w.isUp(id))))
    return planned.filter((p) => led || p.wave).flatMap((p) => p.ids)
  })
  return [...new Set(all)]
}

/** Everything whose moment has come. One thing can lead to the next, at the same moment. `world` holds the game of the fight. */
export function direct(before: StoryWorld, fought: GameState, deps: RunDeps): Plan {
  const { scene, ground, content } = deps
  const plan: Plan = { world: before, entering: [], commands: [], events: [], said: [], effects: [] }
  const encounter = fought.encounter
  if (!before.brawl || !encounter || scene.fights.length === 0) return plan
  // The last blow has ended the fight. What it brings about still happens, but nobody joins, changes or ends anything any more.
  const closed = encounter.winner !== null
  const draft = new Draft(before, deps)
  const { world } = draft
  world.brawl = { ...before.brawl, sides: { ...before.brawl.sides }, happened: { ...before.brawl.happened } }
  const happened = world.brawl.happened!
  const { round } = encounter
  let [any, over] = [false, false]
  const end = (how: 'won' | 'lost' | 'parted') => {
    if (over || closed) return
    over = true
    const others = Object.keys(encounter.positions).filter((id) => fought.creatures[id]!.side !== HEROES && !fought.creatures[id]!.dead)
    const foe = others.map((id) => fought.creatures[id]!.side)[0] ?? 'monsters'
    // Those who have lost their fight without falling get away.
    const leaves = how === 'won' ? look(fought, content, (w) => others.filter((id) => w.isUp(id) && !w.isAlly(id, Object.keys(encounter.positions).find((h) => fought.creatures[h]!.side === HEROES) ?? id))) : []
    plan.commands.push({ type: 'end-combat', winner: how === 'won' ? HEROES : how === 'lost' ? foe : 'nobody', outcome: how === 'parted' ? 'parted' : 'victory', leaves })
  }
  /** The last blow has silenced them. */
  const silent = (key: string | undefined): boolean => { const id = key === undefined ? undefined : world.ids[key]; return id !== undefined && look(fought, content, (w) => w.creature(id).dead || !w.isUp(id)) }
  for (let turn = 0; turn < 10 && !over; turn++) {
    let more = false
    for (const fight of scene.fights) {
      if (!fightCounts(fight, world, deps, fought)) continue
      const now = (when: When) => holds(when, fight, world, deps, fought)
      fight.events.forEach((event, i) => {
        const key = nameOf(fight, 'event', i, event.key)
        const is = now(event.when)
        // What can happen again has to stop being true in between.
        if (!is && event.again && happened[key] !== undefined) { delete happened[key]; any = true }
        if (!is || happened[key] !== undefined || over) return
        happened[key] = round
        any = more = true
        for (const deed of event.do) {
          if ('enter' in deed && !closed) for (const id of whoIs(scene, world.ids, deed.enter)) {
            if (encounter.positions[id] || plan.entering.includes(id) || encounter.gone.includes(id) || !fought.creatures[id] || fought.creatures[id]!.dead) continue
            const entry = scene.creatures.find((c) => world.ids[c.key] === id)
            const place = scene.places.find((p) => p.key === deed.at) ?? entry
            if (!place) continue
            const middle = 'means' in place ? place.at : [place.at[0], place.at[1]] as [number, number]
            world.places[id] = freePlace(world, deps, id, (place === entry ? standIn : locationIn)(ground, { at: middle, height: place.height }))
            const character = Object.keys(world.creatures).find((c) => world.creatures[c] === id)
            if (character !== undefined && !world.here.includes(character)) world.here = [...world.here, character]
            plan.entering.push(id)
          }
          if ('say' in deed && !(closed && silent(deed.who))) plan.said.push({ who: deed.who === undefined ? null : (world.ids[deed.who] ?? null), text: deed.say })
          if ('set' in deed) {
            // The fight takes no more commands, and its things are put away: then the story does it.
            if (closed) plan.effects.push({ do: 'set-object', with: { object: deed.set, to: deed.to } })
            else if (isSceneTrap(scene, deed.set)) plan.commands.push({ type: 'set-trap', trap: deed.set, to: deed.to as 'armed' })
            else setQuietly(draft, deed.set, deed.to)
          }
          if ('effects' in deed) plan.effects.push(...(deed.effects as Record<string, Json>[]))
          if ('end' in deed) end(deed.end)
        }
      })
      if (closed) continue
      for (const phase of fight.phases) {
        const key = `${fight.key}:${phase.key}`
        if (happened[key] !== undefined || over || !now(phase.when)) continue
        const who = whoIs(scene, world.ids, phase.of).filter((id) => encounter.positions[id] && !fought.creatures[id]!.dead)
        if (who.length === 0) continue
        happened[key] = round
        any = more = true
        for (const id of who) {
          const heals = Math.round(look(fought, content, (w) => w.stat(id, 'hp').total) * phase.heals)
          if (phase.gains.length + phase.loses.length + heals > 0) plan.commands.push({ type: 'alter', who: id, gains: phase.gains, loses: phase.loses, heals })
        }
        if (phase.says !== undefined) plan.said.push({ who: who[0]!, text: phase.says })
      }
      fight.goals.forEach((goal, i) => {
        const key = nameOf(fight, 'goal', i, goal.key)
        if (happened[key] !== undefined || over || !now(goal.when)) return
        happened[key] = round
        any = true
        end(goal.then)
      })
    }
    if (!more) break
  }
  if (!any) return plan
  return { ...plan, world, events: draft.events }
}
/** A door or a bridge, as somebody far away has decided. Nobody falls here: the rules do that when the squares change. */
function setQuietly(draft: Draft, key: string, state: ObjectState): void {
  if (!draft.deps.scene.objects.some((o) => o.key === key) || draft.world.objects[key] === state) return
  draft.world.objects[key] = state
  draft.events.push({ type: 'object', object: key, state, by: null })
}
/** What the player reads about the goals of a running fight, and how far they are. */
export function goalsOf(world: StoryWorld, deps: RunDeps, game: GameState): { text: string; then: 'won' | 'lost' | 'parted'; left: number | null }[] {
  const { encounter } = game
  if (!encounter || !world.brawl) return []
  return deps.scene.fights.filter((f) => fightCounts(f, world, deps, game)).flatMap((f) => f.goals.flatMap((g) => (g.text === undefined ? [] : [{ text: g.text, then: g.then, left: g.when.after === undefined ? null : Math.max(0, g.when.after + 1 - encounter.round) }])))
}
