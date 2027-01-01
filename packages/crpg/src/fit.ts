// Does a thing suit somebody? Three levels, worked out by the rules on a copy of the world. No list of items or classes anywhere.
import { actionsOf, addItem, BAG, change, deviceOf, deviceProblem, hurdleOf, inSlot, isTwoHanded, look, parseDice, profile, setsOf, slotsFor, spellbooks, weaponFeats, weaponNames, type Content, type GameState, type ItemSpec, type World } from '@fukuro/rules'
import { differences, measures, tryOn, without, type Difference, type Garment, type Measure } from './wear.ts'

/** Somewhere in the bag, where it changes nothing. */
function placed(now: GameState, content: Content, spec: ItemSpec): { state: GameState; item: string } {
  const { state, result } = change(now, content, (w) => addItem(w, spec, { at: 'in', container: BAG }))
  return { state, item: result }
}

/** unfit: harms whoever takes it. idle: does no harm and no good. good: better than now, or made for what they can do. */
export type FitLevel = 'unfit' | 'idle' | 'good'
export interface Fit { level: FitLevel; /** To be worn or held. Potions and scrolls are not. */ wear: boolean; /** It is theirs already: on them or in one of their sets. */ has: boolean; /** Better at what it is for, worse at something else. */ mixed: boolean; why: string; changes: Difference[] }

/** What a blow is worth against somebody in chain mail. Only for comparing two weapons of one person. */
const ARMOR_CLASS = 15
function worth(w: World, id: string, item: string): number {
  const p = profile(w, id, item)
  const query = { tags: p.tags, weapon: p.ref, ability: p.ability, strength: p.strength }
  const { count, sides, bonus } = parseDice(p.dice)
  const [from, times] = p.crit
  const hit = Math.min(0.95, Math.max(0.05, (21 + w.stat(id, 'attack', query).total - ARMOR_CLASS) / 20))
  return hit * ((count * (sides + 1)) / 2 + bonus + w.stat(id, 'damage.weapon', query).total) * (1 + ((21 - from) / 20) * (times - 1) * hit)
}
/** A feature with a condition, such as "only for fighters", counts when the condition holds. */
const working = (w: World, id: string) => w.actives(id).filter((a) => w.holds(a.feature.when, a, {}))
/** What the strip of numbers does not show: uses, spells, and attacks with everything they own. */
function more(w: World, id: string, weapons: readonly string[]): Measure[] {
  const list: Measure[] = []
  const add = (key: string, name: string, value: number) => void list.push({ key, name, value, text: String(value) })
  const uses = new Set(working(w, id).flatMap((a) => Object.keys(a.feature.resources)))
  for (const name of uses) add(`resource.${name}`, nameOfUse(w, name), w.stat(id, `resource.${name}`).total)
  for (const book of spellbooks(w, id)) book.slots.forEach((n, level) => { if (level > 0) add(`slots.${book.id}.${level}`, `Spells of level ${level}`, n) })
  for (const item of weapons) {
    const p = profile(w, id, item)
    const { total } = w.stat(id, 'attack', { tags: p.tags, weapon: p.ref, ability: p.ability, strength: p.strength })
    list.push({ key: `attack.${item}`, name: `Attack, ${p.name}`, value: total, text: total < 0 ? `−${-total}` : `+${total}` })
  }
  return list
}
const nameOfUse = (w: World, name: string) => { const it = w.content.ofKind('feature').find((f) => Object.hasOwn(f.resources, name)); return it ? `${it.name}, uses` : name }
const KINDS: Record<string, string> = { light: 'light armor', medium: 'medium armor', heavy: 'heavy armor', shield: 'shields', simple: 'simple weapons', martial: 'martial weapons', exotic: 'exotic weapons' }
/** A little worse at these is a price worth naming. */
const PRICES = new Set(['ac', 'attack', 'damage', 'speed', 'hp', 'save.fort', 'save.ref', 'save.will'])

/** How much a thing is for somebody. Null: there is nothing to say, as for a potion, which works for everybody, or for something that is neither worn nor used. Works for things that nobody owns yet, such as the goods of a merchant. */
export function fitOf(now: GameState, content: Content, id: string, thing: Garment): Fit | null {
  if (!now.creatures[id]) return null
  const { state, item } = 'item' in thing ? { state: now, item: thing.item } : placed(now, content, thing.spec)
  const it = state.items[item]
  const base = it && content.item(it.base)
  const body = state.creatures[id]
  if (!it || !base || !body) return null
  const who = body.name
  const say = (level: FitLevel, why: string, changes: Difference[] = [], rest: Partial<Fit> = {}): Fit => ({ level, why, changes, wear: true, has: false, mixed: false, ...rest })
  return look(state, content, (w): Fit | null => {
    // ---- not to be worn: only scrolls, wands and the like ask who somebody is ----
    if (slotsFor(w, item).length === 0) {
      const device = deviceOf(w, item)
      if (!device?.definition.reader) return null
      const problem = deviceProblem(w, id, device)
      if (problem) return say('unfit', `${who} ${problem}.`, [], { wear: false })
      const hurdle = hurdleOf(w, id, device)
      if (hurdle?.kind === 'skill') return say('idle', `Not on a spell list of ${who}. ${content.skill(hurdle.skill!)!.name} makes it work ${hurdle.chance}% of the time.`, [], { wear: false })
      return say('good', `${who} has this spell on the list${hurdle ? `, and reads it ${hurdle.chance}% of the time` : ''}.`, [], { wear: false })
    }
    const { list } = setsOf(w, id)
    const mine = new Set(list.flatMap((set) => Object.values(set)))
    const on = it.where.at === 'worn' && it.where.creature === id
    const has = on || mine.has(item)
    const weapons = [...mine].filter((x) => x !== item && content.item(w.itemState(x).base).weapon)
    const all = (s: GameState) => [...measures(s, content, id), ...look(s, content, (v) => more(v, id, weapons))]
    const after = on ? without(state, content, item) : tryOn(state, content, id, { item })?.state
    if (!after) return null
    const before = all(state)
    const then = all(after)
    // A use that only comes with the thing was 0 before.
    const filled = [...before, ...then.filter((m) => !before.some((b) => b.key === m.key)).map((m) => ({ ...m, value: 0, text: '–' }))]
    const changes = differences(filled, then)

    // ---- what harms ----
    const { weapon, armor } = base
    const trained = (kind: string) => Boolean(w.rule(id, 'proficient', { tags: [kind, ...weaponNames(content, it.base)] }))
    const bad: string[] = []
    if (weapon && !trained(weapon.training)) bad.push(`Not trained with ${KINDS[weapon.training]}: −4 to hit`)
    if (armor && !trained(armor.kind)) bad.push(`Not trained with ${KINDS[armor.kind]}${armor.checkPenalty ? `: −${-armor.checkPenalty} to hit` : ''}`)
    const fails = armor?.spellFailure && spellbooks(w, id).some((b) => b.casting.arcane && w.rule(id, 'spell-failure', { tags: [b.id, b.list] }))
    if (fails) bad.push(`Spells fail ${armor.spellFailure}% of the time`)
    if (bad.length > 0) return say('unfit', `${bad.join('. ')}.`, changes, { has })
    if (has) return say('good', on ? `${who} has it on.` : `In a set of ${who}.`, changes, { has })

    // ---- what it is for ----
    const was = (slot: string) => inSlot(w, id, slot)
    const named = (x: string) => {
      const s = w.itemState(x)
      const name = s.name ?? (s.enhancement ? `+${s.enhancement} ${content.item(s.base).name}` : content.item(s.base).name)
      return name.includes("'s ") ? name : `the ${name}`
    }
    const Named = (x: string) => named(x).replace(/^t/, 'T')
    const mixed = changes.some((d) => !d.better && PRICES.has(d.key))
    if (weapon) {
      // Against the best of its sort in any set, not against what the hand happens to hold.
      const rivals = weapons.filter((x) => content.item(w.itemState(x).base).weapon!.melee === weapon.melee)
      if (rivals.length === 0) return say('good', weapon.melee ? `${who} has no weapon for close quarters yet.` : `${who} has nothing to shoot or throw yet.`, changes)
      const best = rivals.reduce((a, b) => (worth(w, id, b) > worth(w, id, a) ? b : a))
      const [a, b] = [worth(w, id, best), worth(w, id, item)]
      if (b <= a + 0.05) return say('idle', b > a - 0.05 ? `As good as ${named(best)}, no better.` : `${Named(best)} does more.`, changes)
      // Side by side with what it would replace, also if that lies in another set.
      const beside = inSlot(w, id, 'main-hand')?.id === best ? filled : all(tryOn(state, content, id, { item: best }, 'main-hand')!.state)
      const against = differences(beside, then).filter((d) => !d.key.startsWith('attack.'))
      return say('good', `Does more than ${named(best)}.`, against, { mixed: against.some((d) => !d.better && PRICES.has(d.key)) })
    }
    if (armor?.kind === 'shield') {
      const free = list.find((set) => set['main-hand'] && !isTwoHanded(w, w.itemState(set['main-hand'])) && (!set['off-hand'] || content.item(w.itemState(set['off-hand']).base).armor))
      if (!free) return say('idle', `${who} has no hand free for it in any set.`, changes)
    }
    const by = changes.find((d) => d.key === 'ac')
    const old = was(armor ? (armor.kind === 'shield' ? 'off-hand' : 'armor') : slotsFor(w, item)[0]!)
    if (armor) return by?.better ? say('good', `Protects better than ${old ? `${named(old.id)}` : 'nothing at all'}.`, changes, { mixed }) : say('idle', old ? `${Named(old.id)} protects ${by ? 'better' : 'as well'}.` : 'Changes nothing.', changes)

    // ---- anything else is for whatever it changes ----
    const gains = changes.filter((d) => d.better)
    const fresh = look(after, content, (v) => actionsOf(v, id)).filter((a) => !actionsOf(w, id).includes(a))
    if (fresh.length === 0 && gains.length > 0 && gains.every((d) => d.key.startsWith('score.'))) return say('idle', `Only ${gains.map((d) => d.name).join(' and ')} goes up, and nothing ${who} lives on.`, changes)
    if (gains.length === 0 && fresh.length === 0) return say('idle', changes.length > 0 ? `${old ? `${Named(old.id)}` : 'Nothing at all'} is better.` : `${who} can wear it, and nothing comes of it.`, changes)
    return say('good', fresh.length > 0 ? `${who} can do something new with it: ${fresh.map((a) => content.action(a).name).join(', ')}.` : `${gains.filter((d) => !/^(score|touch|flat|attack\.)/.test(d.key) || gains.length === 1).slice(0, 3).map((d) => d.name.replace(', uses', '')).join(', ')}.`, changes, { mixed: mixed && gains.length > 0 })
  })
}

/** Feats of somebody that are for this kind of weapon, with what they bring: "Weapon Focus", "+1 to hit". */
export const featsFor = (state: GameState, content: Content, id: string, base: string): { name: string; brings: string }[] =>
  !state.creatures[id] || !content.item(base).weapon ? [] : look(state, content, (w) => weaponFeats(w, id, base).map(({ name, modifiers }) => ({
    name, brings: modifiers.flatMap(({ stat, value }) => (typeof value === 'number' && BRINGS[stat] ? [`${value < 0 ? `−${-value}` : `+${value}`} ${BRINGS[stat]}`] : [])).join(', '),
  })))
const BRINGS: Record<string, string> = { attack: 'to hit', 'damage.weapon': 'damage' }

// ---- filters ----

/** What a player asks most often of a bag. Both are strict: what does not suit the hero is gone. */
export const FILTERS = [{ id: 'usables', name: 'Usables' }, { id: 'wearable', name: 'Wearable' }] as const
export type Filter = (typeof FILTERS)[number]['id']
export const isFilter = (kind: string | null): kind is Filter => FILTERS.some((it) => it.id === kind)
/** wearable: it can be worn or held, and does no harm. usables: it is used up or loses charges, and works for this hero without luck: of scrolls and wands only those with a spell of theirs. */
export function passes(content: Content, base: string, fit: Fit | null, filter: Filter): boolean {
  if (filter === 'wearable') return fit !== null && fit.wear && fit.level !== 'unfit'
  const { use, slot } = content.item(base)
  return use !== undefined && !fit?.wear && slot === 'none' && (fit === null || fit.level === 'good')
}
/** The best first, then what is theirs already, then what does no harm. */
export const rankOf = (fit: Fit | null): number => (fit === null ? 2 : fit.has ? 1 : fit.level === 'good' ? 0 : fit.level === 'idle' ? 2 : 3)
