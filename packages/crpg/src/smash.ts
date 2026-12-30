// Chests that are struck until they give way. Some of what is in them does not survive that.
import { addItem, blowOf, change, container, itemsIn, look, removeItem, strike, type Content, type ItemSpec, type World } from '@fukuro/rules'
import { BEATS_PER_ROUND } from './beats.ts'
import { containerOf, keyOfSpec, moneyIn, nameOfItem, specOf } from './goods.ts'
import { marching, SETTINGS, strideOf, worldsTurn, type Draft, type RunDeps, type RunSettings } from './run.ts'
import type { SceneObject } from './scene.ts'
import type { StoryWorld } from './story.ts'

type Chest = Extract<SceneObject, { kind: 'chest' }>
/** What is left of a thing. */
export const DEBRIS = 'item.debris'
/** Half an hour. Somebody weak needs long for good wood, and nobody wants to click again and again. */
const MOST = 300
/** Coins are counted in so many heaps, and each of them has its own luck. */
const HEAPS = 10

/** How likely it is that something in a chest breaks with it, 0 to 1: what the chest says of this thing, else what it says of everything, else what the game says. */
export function breakageOf(chest: Chest, settings: Partial<RunSettings> | undefined, spec?: ItemSpec): number {
  const own = spec && chest.items.find((it) => it.breakage !== undefined && keyOfSpec(it) === keyOfSpec(spec))?.breakage
  return own ?? chest.breakage ?? settings?.breakage ?? SETTINGS.breakage
}
/** Who of these strikes hardest, usually of the whole party. */
export function strongest(world: StoryWorld, { content }: Pick<RunDeps, 'content'>, among = marching(world, content)): string | null {
  return look(world.game, content, (w) => {
    const force = (id: string) => { const { least, most } = blowOf(w, id); return least + most }
    return among.reduce<string | null>((best, id) => (best !== null && force(best) >= force(id) ? best : id), null)
  })
}

/** Strikes until it breaks, or until somebody comes. Round by round it is one blow. Says why it is not possible, or null. */
export function smashChest(draft: Draft, chest: Chest, who: string): string | null {
  const { deps } = draft
  if (chest.breaks === false) return 'it does not break'
  const { hp, hardness } = chest.breaks
  if (look(draft.world.game, deps.content, (w) => !w.rule(who, 'can-attack') || blowOf(w, who).most <= hardness)) return 'nobody gets through that'
  const inRounds = draft.world.rounds !== null
  if (inRounds && (draft.world.rounds!.gone[who] ?? 0) > 1e-6) return 'no time left in this round'
  let left = draft.world.worn[chest.key]?.hp ?? hp
  let blows = 0
  while (left > 0 && blows < (inRounds ? 1 : MOST)) {
    blows++
    draft.world.game = change(draft.world.game, deps.content, (w) => { left -= Math.max(0, strike(w, who) - hardness) }).state
    draft.world.worn = { ...draft.world.worn, [chest.key]: { ...draft.world.worn[chest.key], hp: Math.max(0, left) } }
    if (inRounds) draft.world.rounds!.gone[who] = strideOf(draft.world, deps.content, who)
    else worldsTurn(draft, BEATS_PER_ROUND)
    if (draft.events.some((e) => e.type === 'noticed')) break
  }
  const broken = left <= 0
  const { lost, money } = broken ? shatter(draft, chest) : { lost: [], money: 0 }
  draft.events.push({ type: 'smashed', who, object: chest.key, blows, broken, lost, money })
  if (!broken) return null
  draft.setObject(chest.key, 'broken', who)
  if (!draft.events.some((e) => e.type === 'noticed')) draft.events.push({ type: 'looks', container: containerOf(chest), who })
  return null
}
const unlucky = (w: World, chance: number): boolean => w.die(100) <= Math.round(chance * 100)
/** Keys, and what the story cannot do without, always come through. */
const isSafe = (content: Content, matters: RunDeps['matters'], base: string): boolean => content.item(base).fits !== undefined || content.item(base).tags.includes('junk') || (matters?.(base) ?? false)
function shatter(draft: Draft, chest: Chest): { lost: string[]; money: number } {
  const { content, settings, matters } = draft.deps
  const id = containerOf(chest)
  const lost: string[] = []
  let money = 0
  const copper = moneyIn(draft.world, id)
  draft.world.game = change(draft.world.game, content, (w) => {
    for (const item of itemsIn(w.state, id)) {
      const spec = specOf(item)
      if (isSafe(content, matters, item.base) || !unlucky(w, breakageOf(chest, settings, spec))) continue
      const name = nameOfItem(content, spec)
      lost.push(name)
      removeItem(w, item.id)
      addItem(w, { item: DEBRIS, name: `Broken ${name}` }, { at: 'in', container: id })
    }
    for (let i = 0; i < HEAPS; i++) {
      const heap = Math.floor((copper * (i + 1)) / HEAPS) - Math.floor((copper * i) / HEAPS)
      if (heap > 0 && unlucky(w, breakageOf(chest, settings))) money += heap
    }
    container(w, id).money -= money
  }).state
  return { lost, money }
}
