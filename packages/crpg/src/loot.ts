// What the fallen leave behind, and things that lie on the ground.
import { BAG, change, container, defaultSlot, equip, itemsIn, keeperOf, look, moveItem, type Content, type GameState, type Point, type World } from '@fukuro/rules'
import { sees, type Ground, type Location } from '@fukuro/world'
import { allTakeBack, belongsToParty, isJunk, moneyIn, moveItems, mustStay, sortStacks, stacksOf, whyKept, type GoodsDeps, type Moved, type Stack } from './goods.ts'
import { purseOf } from './party.ts'
import { placeAt, placeOfSquare, REACH, type Pile, type RunDeps } from './run.ts'
import type { StoryWorld } from './story.ts'

/** One click opens everything this close to what was clicked, in feet, unless the game says otherwise. */
const TOGETHER = 10
const SQUARE = 5
/** From how far away one can search something, a little more than for things that stand. */
const STOOP = REACH + 0.4

export const bodyOf = (creature: string): string => `body:${creature}`
/** "full": there is something to get. "empty": there never was anything. "looted": the party has been through it, and nothing is left. */
export type LootState = 'full' | 'empty' | 'looted'
export function lootState(world: StoryWorld, pile: string): LootState {
  if (moneyIn(world, pile) > 0 || itemsIn(world.game, pile).length > 0) return 'full'
  return world.piles[pile]?.searched ? 'looted' : 'empty'
}

/** On their feet and awake. */
const isAwake = (w: World, id: string): boolean => w.isUp(id) && !w.has(id, 'feature.knocked-out')
/** Whoever was only unconscious and has come round is no body any more. They take back what the party has left them, and put it on. */
function comeRound(world: StoryWorld, content: Content): StoryWorld {
  const awake = look(world.game, content, (w) => Object.entries(world.piles).flatMap(([pile, { of }]) => (of !== null && w.state.creatures[of] && isAwake(w, of) ? [{ pile, of }] : [])))
  if (awake.length === 0) return world
  const { state } = change(world.game, content, (w) => {
    for (const { pile, of } of awake) {
      const theirs = itemsIn(w.state, pile)
      for (const item of theirs) w.itemState(item.id).where = { at: 'carried', creature: of }
      w.touch()
      for (const { id } of theirs) { const slot = defaultSlot(w, of, id); if (slot) equip(w, of, id, slot) }
      const money = w.state.containers[pile]?.money ?? 0
      if (money > 0) container(w, purseOf(of)).money += money
      delete w.state.containers[pile]
    }
    w.touch()
  })
  const gone = new Set(awake.map((a) => a.pile))
  return { ...world, game: state, piles: Object.fromEntries(Object.entries(world.piles).filter(([id]) => !gone.has(id))) }
}
/** Everybody who lies dead in the scene can be searched, and so can those in `fallen`: what they wore and carried lies with them. */
export function layBodies(before: StoryWorld, content: Content, fallen: readonly string[] = []): StoryWorld {
  const world = comeRound(before, content)
  const { creatures, party } = world.game
  const ours = new Set(party.map((m) => m.creature))
  const bodies = Object.keys(world.places).filter((id) => creatures[id] && !ours.has(id) && creatures[id].side !== 'heroes' && (creatures[id].dead || fallen.includes(id)))
  const has = (id: string) => moneyIn(world, purseOf(id)) > 0 || Object.values(world.game.items).some((i) => (i.where.at === 'worn' || i.where.at === 'carried') && i.where.creature === id)
  const fresh = bodies.filter((id) => !world.piles[bodyOf(id)] || has(id))
  if (fresh.length === 0) return world
  const { state } = change(world.game, content, (w) => {
    for (const id of fresh) {
      const body = container(w, bodyOf(id))
      for (const item of Object.values(w.state.items)) if ((item.where.at === 'worn' || item.where.at === 'carried') && item.where.creature === id) moveItem(w, item.id, { at: 'in', container: bodyOf(id) })
      const purse = w.state.containers[purseOf(id)]
      if (purse) { body.money += purse.money; delete w.state.containers[purseOf(id)] }
    }
    w.touch()
  })
  const piles = Object.fromEntries(fresh.map((id): [string, Pile] => [bodyOf(id), { ...world.places[id]!, name: creatures[id]!.name, of: id, searched: false }]))
  return { ...world, game: state, piles: { ...world.piles, ...piles } }
}

/** Somebody leaves what they had, without having fallen: it lies where they stand, and is gone once it is empty. */
export function leaveBehind(world: StoryWorld, content: Content, creature: string): StoryWorld {
  const [it, at] = [world.game.creatures[creature], world.places[creature]]
  const theirs = Object.values(world.game.items).filter(({ where }) => (where.at === 'worn' || where.at === 'carried') && where.creature === creature)
  const money = moneyIn(world, purseOf(creature))
  if (!it || (theirs.length === 0 && money === 0)) return world
  const to = at ? bodyOf(creature) : BAG
  const { state } = change(world.game, content, (w) => {
    container(w, to).money += money
    delete w.state.containers[purseOf(creature)]
    for (const { id } of theirs) moveItem(w, id, { at: 'in', container: to })
    w.touch()
  })
  return { ...world, game: state, ...(at ? { piles: { ...world.piles, [to]: { ...at, name: it.name, of: null, searched: false } } } : {}) }
}

/** After a fight. What the party threw comes back to the bag, everything else on the ground joins the closest body. */
export function layLoot(before: StoryWorld, fought: GameState, after: StoryWorld, { ground, content }: { ground: Ground; content: Content }): StoryWorld {
  const { encounter } = fought
  const map = encounter?.map ?? null
  // Enemies who are down but not dead can be searched too.
  const beaten = encounter?.winner !== 'heroes' ? [] : look(fought, content, (w) => Object.keys(encounter.positions).filter((id) => fought.creatures[id] && fought.creatures[id].side !== 'heroes' && !w.isUp(id)))
  let world = layBodies(after, content, beaten)
  const standing = encounter?.outcome !== 'fled' && world.game.party.some((m) => !world.game.creatures[m.creature]?.dead)
  const lying = Object.values(world.game.items).filter((i) => i.where.at === 'ground')
  if (lying.length === 0) return world
  const ours = lying.filter((i) => standing && before.game.items[i.id] && belongsToParty(before.game, before.game.items[i.id]!)).map((i) => i.id)
  const { state } = change(world.game, content, (w) => { for (const id of ours) w.itemState(id).where = { at: 'in', container: BAG }; w.touch(); allTakeBack(w) })
  world = { ...world, game: state }
  const leader = world.places[world.march.leader ?? ''] ?? world.places[world.game.party[0]?.creature ?? '']
  for (const item of lying) {
    if (ours.includes(item.id) || item.where.at !== 'ground') continue
    const at = map && item.where.point ? placeOfSquare(ground, map, item.where.point as Point, 1) : leader
    if (at) world = layDown(world, content, ground, at, [item.id], Infinity)
  }
  return world
}

/** What lies there to be taken since a fight: with the fallen and on the ground, and in which piles. What the story asks for comes first, then what is worth most. */
export function leftBehind(before: StoryWorld, after: StoryWorld, deps: GoodsDeps): { stacks: Stack[]; money: number; piles: string[] } {
  const all = Object.keys(after.piles).map((id) => {
    const known = new Set(itemsIn(before.game, id).map((i) => i.id))
    return { id, items: itemsIn(after.game, id).filter((i) => !known.has(i.id) && !isJunk(deps.content, i.base)), money: moneyIn(after, id) - moneyIn(before, id) }
  })
  const stacks = sortStacks(stacksOf(deps, all.flatMap((it) => it.items)), 'price')
  return {
    stacks: [...stacks.filter((s) => s.category === 'quest'), ...stacks.filter((s) => s.category !== 'quest')],
    money: Math.max(0, all.reduce((sum, it) => sum + it.money, 0)), piles: all.filter((it) => it.items.length > 0 || it.money > 0).map((it) => it.id),
  }
}

/** Whoever got away is gone for good. What the story still needs of theirs lies where they were seen last. */
export function letGo(before: StoryWorld, gone: readonly string[], { ground, content, matters = () => false }: Pick<RunDeps, 'ground' | 'content' | 'matters'>): StoryWorld {
  let world = before
  for (const id of gone) {
    const at = world.places[id]
    const dropped = Object.values(world.game.items).filter((i) => (i.where.at === 'worn' || i.where.at === 'carried') && i.where.creature === id && matters(i.base)).map((i) => i.id)
    if (at && dropped.length > 0) world = layDown(world, content, ground, at, dropped, Infinity)
    const { [id]: _, ...places } = world.places
    world = { ...world, places }
  }
  return world
}

/** Puts things on the ground: into the closest pile within reach, or a new one. */
function layDown(world: StoryWorld, content: Content, ground: Ground, at: Location & { height: number }, items: readonly string[], within: number): StoryWorld {
  const near = Object.entries(world.piles).map(([id, p]) => ({ id, far: distance(p, at) })).filter((p) => p.far <= within).sort((a, b) => a.far - b.far)[0]
  let id = near?.id
  let { piles } = world
  if (id === undefined) {
    let n = 1
    while (world.piles[`pile:${n}`] || world.game.containers[`pile:${n}`]) n++
    id = `pile:${n}`
    piles = { ...piles, [id]: { ...placeAt(ground, at), name: 'Things on the ground', of: null, searched: false } }
  }
  const target = id
  const { state }: { state: GameState } = change(world.game, content, (w) => { container(w, target); for (const item of items) w.itemState(item).where = { at: 'in', container: target }; w.touch() })
  return { ...world, piles, game: state }
}
/** Somebody puts things from the bag down at their feet. */
export function dropItems(world: StoryWorld, deps: GoodsDeps & { ground: Ground }, who: string, items: readonly string[]): Moved {
  const at = world.places[who]
  const mine = items.filter((id) => { const where = world.game.items[id]?.where; return where?.at === 'in' && where.container === BAG })
  if (!at || mine.length === 0) return { ok: false, because: 'there is nothing to put down' }
  if (mine.some((id) => mustStay(deps, world.game.items[id]!.base))) return { ok: false, because: 'this may still be needed' }
  const kept = mine.map((id) => keeperOf(world.game, id)).find((it) => it !== null)
  if (kept) return { ok: false, because: whyKept(world.game, kept) }
  return { ok: true, world: layDown(world, deps.content, deps.ground, at, mine, 1), left: 0 }
}

const distance = (a: { x: number; y: number; height: number }, b: { x: number; y: number; height: number }): number => (Math.abs(a.height - b.height) > 5 ? Infinity : Math.hypot(a.x - b.x, a.y - b.y))
/** What one looks through together with this pile: it, and everything within so many feet that is not empty and does not lie behind a wall. */
export function pilesWith(world: StoryWorld, ground: Ground, pile: string, feet = TOGETHER): string[] {
  const at = world.piles[pile]
  if (!at) return []
  const close = (id: string) => distance(world.piles[id]!, at) * SQUARE <= feet && sees(ground, at, world.piles[id]!, world) !== 'blocked'
  return [pile, ...Object.keys(world.piles).filter((id) => id !== pile && lootState(world, id) === 'full' && close(id))]
}
export const pileInReach = (world: StoryWorld, who: string, pile: string): boolean => {
  const [at, there] = [world.places[who], world.piles[pile]]
  return at !== undefined && there !== undefined && distance(at, there) <= STOOP
}
/** Remembers that the party has been through these. `found` are the bodies nobody had searched before. */
export function searched(world: StoryWorld, piles: readonly string[]): { world: StoryWorld; found: string[] } {
  const fresh = piles.filter((id) => world.piles[id] && !world.piles[id]!.searched)
  if (fresh.length === 0) return { world, found: [] }
  return { world: { ...world, piles: { ...world.piles, ...Object.fromEntries(fresh.map((id) => [id, { ...world.piles[id]!, searched: true }])) } }, found: fresh.flatMap((id) => world.piles[id]!.of ?? []) }
}
