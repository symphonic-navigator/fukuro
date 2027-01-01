// Lists to choose from: feats, skills, spells and whatever a class lets somebody pick. What stands on a card, by which tags one finds it, and what a press on it does.
// Group and tags come from `shelf` in the content: docs/cookbook/sort-what-players-choose-from.md. No window here, and nothing about a hero who is made only.
import { nameOfItem, roman, specOf } from '@fukuro/crpg'
import { BAG, keeperOf, look, setsOf, splitChoice, weaponKind, type Content, type Favor, type GameState, type LevelUp, type OutlookStep } from '@fukuro/rules'
import type { Pill } from '@fukuro/ui'
import { isGlyph, type GlyphName } from '@fukuro/ui/glyphs'
import { howOf } from '../gui/action-facts.ts'
import { numbersOf, signed } from './numbers.ts'
import { addRank, addSpell, nameFor, optionsAfter, picksOf, togglePick, togglePickFor, type LevelSheet, type Named, type PickGroup, type SpellGroup } from './level.ts'
import { holdsFeats, pickName } from './chapters.ts'

export interface Card {
  id: string; name: string; text: string; glyph: GlyphName
  group: string; tags: readonly string[]
  /** One line more, such as how a spell gets to somebody and what is rolled for it. */
  how?: string
  /** It is chosen. */
  on: boolean
  /** Why it cannot be chosen now. */
  because: string | null
  /** What it was chosen for already, such as weapons. */
  had?: readonly string[]
  /** All it can be chosen for, if it stands on another one for the same thing. */
  only?: readonly string[]
  /** It is chosen, and another press adds one more. */
  more?: true
}
/** Somebody for whom something is chosen from the lists: a hero who is being made (making.ts), or one who goes up a level (rising.ts). */
export interface Chooser {
  readonly content: Content
  readonly sheet: LevelSheet
  /** The rules can say how much there is to pick. */
  readonly known: boolean
  /** What is picked so far. */
  readonly picks: LevelUp
  /** Another one after every choice: what was worked out before counts no longer. */
  readonly stamp: object
  /** They have never been out there. */
  readonly fresh: boolean
  /** What the favored class brings. Null: nothing. */
  readonly bonus: { picked: Favor | null } | null
  /** What there is to choose on later levels. */
  readonly ahead: OutlookStep[]
  plan(next: LevelUp): void
  favor(what: Favor): void
  /** They as they would be with these picks, or as they are chosen. */
  as(picks?: LevelUp): { state: GameState; id: string }
  /** Puts the points into the skills they have already, the best one first, or gives them all back. */
  asBefore?(on?: boolean): void
  /** The points are there now. */
  readonly goesOn?: boolean
}
export type ListName = 'feats' | 'skills' | 'spells'
/** The groups in the order in which they are read. What a game adds comes behind them. */
const ORDER: Record<ListName, readonly string[]> = {
  feats: ['Melee', 'Ranged', 'Defense', 'Team', 'Magic', 'Everybody'],
  spells: ['Damage', 'Control', 'Protection', 'Strength for friends', 'Healing', 'Ground', 'Calling'],
  skills: ['Talking', 'Noticing', 'Hands', 'Moving', 'Knowing', 'Trade'],
}
/** For whatever has no `shelf`. */
export const OTHER = 'Other'
/** The first pill: only what can be chosen now. It is no tag of the content. */
export const POSSIBLE = 'Possible now'
/** Skills of the class, which count for three more. */
export const OF_CLASS = 'Of your class'

export interface Sifted { pills: Pill[]; groups: { name: string; cards: Card[] }[]; count: number }
/** What is missing, on a card that has the name already: "Needs STR 13 and Power Attack". */
function briefly(name: string, because: readonly string[]): string {
  const begins = `${name} needs `
  return because.length > 0 && because.every((it) => it.startsWith(begins)) ? `Needs ${because.map((it) => it.slice(begins.length).replace(/\.$/, '')).join(', ')}.` : because.join(' ')
}
const has = (card: Card, tag: string) => (tag === POSSIBLE ? card.because === null : card.tags.includes(tag))
/** Several tags mean: all of them. What can be chosen now stands first in its group. */
export function sift(list: ListName, cards: readonly Card[], on: readonly string[]): Sifted {
  const inOrder = (names: Iterable<string>) => { const all = [...new Set(names)]; return [...ORDER[list].filter((it) => all.includes(it)), ...all.filter((it) => !ORDER[list].includes(it) && it !== OTHER), ...(all.includes(OTHER) ? [OTHER] : [])] }
  const shown = cards.filter((card) => on.every((tag) => has(card, tag)))
  const tags = [...(cards.some((it) => it.because !== null) || on.includes(POSSIBLE) ? [POSSIBLE] : []), ...(cards.some((it) => it.tags.includes(OF_CLASS)) ? [OF_CLASS] : []), ...inOrder(cards.flatMap((it) => it.tags.filter((tag) => tag !== OF_CLASS)))]
  return {
    count: shown.length,
    pills: tags.map((tag) => ({ tag, on: on.includes(tag), left: shown.filter((it) => has(it, tag)).length })),
    groups: inOrder(shown.map((it) => it.group)).map((name) => ({ name, cards: shown.filter((it) => it.group === name).sort((a, b) => Number(a.because !== null) - Number(b.because !== null)) })),
  }
}

const drawn = (name: string | undefined, usual: GlyphName): GlyphName => (name !== undefined && isGlyph(name) ? name : usual)
const placed = (shelf: readonly string[] | undefined): Pick<Card, 'group' | 'tags'> => ({ group: shelf?.[0] ?? OTHER, tags: shelf ?? [] })

// ---- feats ----

const placesOf = (sheet: LevelSheet, content: Content): PickGroup[] => sheet.picks.filter((it) => it.room > 0 && holdsFeats(it, content)).sort((a, b) => a.options.length - b.options.length)
/** Where feats go, the narrowest place first. */
export const featPlaces = placesOf
export function featCards(sheet: LevelSheet, content: Content): Card[] {
  const places = placesOf(sheet, content)
  const all = new Map(places.flatMap((it) => it.options).map((it) => [it.id, it]))
  const chosen = new Set(places.flatMap((it) => it.picked.map((f) => splitChoice(f)[0])))
  return [...all.values()].filter((it) => chosen.has(it.id) || !it.taken).map((it) => {
    const { glyph, shelf } = content.feature(it.id)
    const on = chosen.has(it.id)
    return { id: it.id, name: it.name, text: it.text, glyph: drawn(glyph, 'rise'), ...placed(shelf), on, because: on || it.because.length === 0 ? null : briefly(it.name, it.because), ...(it.had.length > 0 ? { had: it.had } : {}), ...(it.only ? { only: it.only } : {}) }
  }).sort((a, b) => (a.name < b.name ? -1 : 1))
}
/** What a feat can be chosen for, such as weapons, and which of it is `there` already. Null: nothing has to be said. */
export const forWhat = (content: Content, { id, had = [], only }: Pick<Card, 'id' | 'had' | 'only'>): (Named & { there: boolean })[] | null =>
  optionsAfter(content, id)?.filter((it) => only === undefined || only.includes(it.value)).map((it) => ({ ...it, there: had.includes(it.value) })) ?? null
/** What the hero has of a kind: its name, and where it is. `sets`: the weapon sets it belongs to. None: it lies in the bag. */
export interface Mine { name: string; sets: number[]; where: string }
/** The weapons of a hero by what they are in the rules, and those in the bag that are in nobody else's sets. What is in a set comes first. */
export function weaponsByKind(state: GameState, content: Content, hero: string): Map<string, Mine[]> {
  const { list } = look(state, content, (w) => setsOf(w, hero))
  const all = Object.values(state.items).flatMap((it) => {
    if (!content.item(it.base).weapon) return []
    const sets = list.flatMap((set, i) => (Object.values(set).includes(it.id) ? [i] : []))
    const { where } = it
    const near = sets.length > 0 || (where.at === 'in' ? where.container === BAG && [null, hero].includes(keeperOf(state, it.id)?.creature ?? null) : 'creature' in where && where.creature === hero)
    const place = sets.length === 0 ? 'in the bag' : list.length === 1 ? 'in hand' : `in set ${sets.map(roman).join(', ')}`
    return near ? [{ kind: weaponKind(content, it.base), name: nameOfItem(content, specOf(it)), sets, where: place }] : []
  }).sort((a, b) => (a.sets[0] ?? Infinity) - (b.sets[0] ?? Infinity) || 0)
  const kinds = new Map<string, Mine[]>()
  for (const { kind, ...mine } of all) {
    const others = kinds.get(kind) ?? []
    if (!others.some((it) => it.name === mine.name && it.where === mine.where)) kinds.set(kind, [...others, mine])
  }
  return kinds
}
/** "Old Bell Clapper, in set I". The name is left out where it would only say the kind again. */
export const mineWords = (label: string, mine: readonly Mine[]): string => mine.map((it) => (it.name === label ? it.where : `${it.name}, ${it.where}`)).join('; ')
/** The same for the question which one: what is in a weapon set of the hero comes first, then what lies in the bag, and both say so. A bell clapper stands at the heavy mace, because that is what it is. */
export function forWhich(state: GameState, content: Content, hero: string, card: Pick<Card, 'id' | 'had' | 'only'>): (Named & { there: boolean; mine: string | null; ready: boolean })[] {
  const kinds = weaponsByKind(state, content, hero)
  const rank = (it: { mine: string | null; ready: boolean }) => (it.ready ? 0 : it.mine !== null ? 1 : 2)
  return (forWhat(content, card) ?? []).map((it) => { const mine = kinds.get(it.value); return { ...it, mine: mine ? mineWords(it.label, mine) : null, ready: mine?.some((m) => m.sets.length > 0) ?? false } }).sort((a, b) => rank(a) - rank(b))
}
/** What a press did: a new plan, a question that comes first, or why nothing happened. */
export type Pressed = { plan: LevelUp; say?: string } | { ask: string } | { say: string }
/** Takes a feat, or puts it back. It goes into the narrowest place where it fits, so that the wide ones stay free. */
export function pressFeat(up: LevelUp, sheet: LevelSheet, content: Content, id: string, what?: string): Pressed {
  const places = placesOf(sheet, content)
  const mine = places.find((it) => it.picked.some((f) => splitChoice(f)[0] === id))
  if (what !== undefined && !mine?.picked.includes(`${id}:${what}`) && places.some((it) => it.options.some((o) => o.id === id && o.had.includes(what)))) return { say: `${pickName(content, `${id}:${what}`)} is there already.` }
  if (mine && what === undefined) return { plan: togglePick(up, mine.shelf, id, mine.room, content) }
  if (mine) return { plan: nameFor(up, mine.shelf, id, what!) }
  const option = places.flatMap((it) => it.options).find((it) => it.id === id)
  if (!option) return { say: 'It cannot be learned here.' }
  if (option.because.length > 0) return { say: option.because.join(' ') }
  const free = places.filter((it) => it.picked.length < it.room)
  if (free.length === 0) return { say: 'All places are taken. Take one out first.' }
  const place = free.find((it) => it.options.some((o) => o.id === id))
  if (!place) return { say: 'The place that is left is for other feats.' }
  if (what !== undefined && option.only?.includes(what) === false) return { say: `${option.name} needs ${content.feature(id).prerequisites.flatMap((it) => ('feature' in it && it.same ? [pickName(content, `${it.feature}:${what}`)] : [])).join(' and ')}.` }
  if (what === undefined && optionsAfter(content, id)) return { ask: id }
  const plan = togglePick(up, place.shelf, id, place.room, content)
  return { plan: what === undefined ? plan : nameFor(plan, place.shelf, id, what) }
}
/** What stood on a feat goes with it. */
export function lostWith(content: Content, id: string, before: LevelUp, after: LevelUp): string | null {
  const all = (up: LevelUp) => [...(up.feats ?? []), ...Object.values(up.choices ?? {}).flatMap((it) => Object.values(it).flat())]
  const still = new Set(all(after))
  const lost = all(before).filter((f) => !still.has(f) && splitChoice(f)[0] !== id)
  return lost.length === 0 ? null : `${lost.map((f) => pickName(content, f)).join(' and ')} ${lost.length === 1 ? 'goes' : 'go'} with it.`
}

// ---- one or a few of a kind: domains, a school ----

/** A choice with one thing in it that has to be said for what, such as a favored enemy: then that is the choice, and every kind has a card of its own. */
const kindsIn = ({ options }: PickGroup, content: Content) => { const [only] = options; return options.length === 1 ? forWhat(content, only!) : null }
/** One card for each thing to choose. The id of a card for a kind is the whole pick: "feature.favored-enemy:undead". */
export function pickCards(group: PickGroup, content: Content): Card[] {
  const { picked, options, room } = group
  const kinds = kindsIn(group, content)
  if (kinds) {
    const [it] = options
    const { glyph, shelf } = content.feature(it!.id)
    return kinds.map(({ value, label, text, there }) => {
      const id = `${it!.id}:${value}`
      const on = picked.includes(id)
      return { id, name: label, text: text ?? it!.text, glyph: drawn(glyph, 'prism'), ...placed(shelf), on, because: on ? null : there ? 'Learned already.' : it!.because.join(' ') || null }
    })
  }
  return options.map((it) => {
    const { glyph, shelf } = content.feature(it.id)
    const on = picked.some((f) => splitChoice(f)[0] === it.id)
    return { id: it.id, name: it.name, text: it.text, glyph: drawn(glyph, 'prism'), ...placed(shelf), on, because: on || (it.because.length === 0 && !(it.taken && room > 0)) ? null : it.because.join(' ') || 'Learned already.' }
  })
}
/** The only place there is changes hands. Of several, one has to be taken out first. */
export function pressPick(up: LevelUp, group: PickGroup, content: Content, id: string, what?: string): Pressed {
  const { shelf, room, options } = group
  const mine = picksOf(up, shelf)
  if (kindsIn(group, content)) {
    const card = pickCards(group, content).find((it) => it.id === id)
    if (!card) return { say: 'It cannot be learned here.' }
    if (card.because) return { say: card.because }
    if (!card.on && mine.length >= room && room > 1) return { say: 'All places are taken. Take one out first.' }
    return { plan: togglePickFor(up, shelf, id, room, content) }
  }
  const on = mine.some((f) => splitChoice(f)[0] === id)
  const { because = [], taken = false } = options.find((it) => it.id === id) ?? {}
  if (!on && because.length > 0) return { say: because.join(' ') }
  if (!on && taken) return { say: 'They have learned that already.' }
  if (!on && mine.length >= room && room > 1) return { say: 'All places are taken. Take one out first.' }
  if (!on && what === undefined && optionsAfter(content, id)) return { ask: id }
  const plan = togglePick(up, shelf, id, room, content)
  return { plan: on || what === undefined ? plan : nameFor(plan, shelf, id, what) }
}

// ---- skills ----

const canAdd = ({ skills, open }: LevelSheet, id: string) => { const row = skills.rows.find((it) => it.id === id); return row !== undefined && open.skills > 0 && row.now < row.most }
export function skillCards(sheet: LevelSheet, content: Content): Card[] {
  return sheet.skills.rows.map((row) => {
    const { glyph, shelf } = content.skill(row.id)!
    const { group, tags } = placed(shelf)
    return { id: row.id, name: row.name, text: row.text, glyph: drawn(glyph, 'search'), group, tags: row.own ? [...tags, OF_CLASS] : tags, on: row.now > 0, because: row.now === 0 && row.most === 0 ? 'As well learned as their level allows.' : null, ...(row.now > 0 && canAdd(sheet, row.id) ? { more: true as const } : {}) }
  })
}
/** What each skill is now, and what it would be with one point more, even if none is left: whoever chooses wants to see it before. `now` is null for what nobody can do who has not learned it, `then` where no point fits. */
export interface SkillWorth { now: string | null; then: string | null; /** What the number is made of: with the next point if there is none in it yet. */ made: { value: string; label: string }[] }
export function skillWorths(who: Pick<Chooser, 'as' | 'picks' | 'sheet' | 'content'>): Map<string, SkillWorth> {
  const { sheet, content } = who
  const { state, id: hero } = who.as()
  const creature = state.creatures[hero]!
  // Ranks are put in right here, all at once: no plan has points for that many.
  const skills = { ...creature.skills }
  for (const it of sheet.skills.rows) if (it.now < it.most) skills[it.id] = (skills[it.id] ?? 0) + 1
  const all = (from: GameState) => new Map(numbersOf(from, hero, content).skills.map((it) => [it.key, it]))
  const [now, then] = [all(state), all({ ...state, creatures: { ...state.creatures, [hero]: { ...creature, skills } } })]
  return new Map(sheet.skills.rows.map(({ id, had, now: spent, most }) => {
    const [is, next] = [now.get(id)!, then.get(id)!]
    const { parts } = had + spent === 0 && spent < most ? next : is
    return [id, { now: is.dim ? null : is.value, then: spent < most ? next.value : null, made: parts.filter((it) => it.counts).map((it) => ({ value: signed(it.value), label: it.label })) }]
  }))
}
/** A card for every point that is spent. */
export const skillsIn = (sheet: LevelSheet, content: Content): Card[] => skillCards(sheet, content).flatMap((card) => Array.from({ length: sheet.skills.rows.find((it) => it.id === card.id)!.now }, () => card))
/** Whether a skill they have already has room for a point of this level. Without one there is nothing to go on with. */
export const canGoOn = ({ skills }: LevelSheet): boolean => skills.room > 0 && skills.rows.some((it) => it.had > 0 && it.most > 0)
/** What stands in the places: the same thing twice is told once, with its number. `open`: how many places are left. */
export function inPlaces<T extends { id: string; name: string }>(filled: readonly T[], room: number): { told: { it: T; times: number }[]; open: number } {
  const told: { it: T; times: number }[] = []
  for (const it of filled) {
    const same = told.find((one) => one.it.id === it.id && one.it.name === it.name)
    if (same) same.times++
    else told.push({ it, times: 1 })
  }
  return { told, open: Math.max(0, room - filled.length) }
}
/** One rank more. Where no more fit, all of the new ones are taken back. */
export function pressSkill(up: LevelUp, sheet: LevelSheet, id: string): Pressed {
  const row = sheet.skills.rows.find((it) => it.id === id)
  if (!row) return { say: 'It cannot be learned here.' }
  if (canAdd(sheet, id)) return { plan: addRank(up, id, 1) }
  if (row.now > 0) return { plan: addRank(up, id, -row.now) }
  return { say: sheet.open.skills === 0 ? 'All points are spent. Take one back first.' : 'As well learned as their level allows.' }
}

// ---- spells ----

/** What they know already is no choice any more, and neither is what they are just giving up. */
export function spellCards({ rows, swap }: SpellGroup, content: Content): Card[] {
  return rows.filter((row) => (row.now > 0 || row.most > 0) && row.id !== swap?.given).map((row) => {
    const { glyph, shelf, spell } = content.action(row.id)
    const { kind, roll } = howOf(content.action(row.id))
    return { id: row.id, name: row.name, text: row.text, glyph: drawn(glyph ?? (spell ? content.school(spell.school)?.glyph : undefined), 'spiral'), ...placed(shelf), how: [kind, roll].filter(Boolean).join(', '), on: row.now > 0, because: null }
  }).sort((a, b) => (a.name < b.name ? -1 : 1))
}
export function pressSpell(up: LevelUp, group: SpellGroup, id: string): Pressed {
  const row = group.rows.find((it) => it.id === id)
  if (!row) return { say: 'It cannot be learned here.' }
  if (row.now > 0) return { plan: addSpell(up, group, id, -1) }
  if (group.rows.reduce((sum, it) => sum + it.now, 0) >= group.room) return { say: 'All places are taken. Take one out first.' }
  return { plan: addSpell(up, group, id, 1) }
}
