// Going up a level: what there is to choose, whether the choice fits, and what it changes.
import { z } from 'zod'
import { asksWhatFor, assembleProgression, bookState, buildFaults, choiceOptions, classLevel, favorRoom, featRoom, givenBy, hasElsewhere, levelCap, meets, onlyFor, raiseRoom, skillRoom, spellbooks, spellLevelIn, splitChoice, syncFeatures, unmet, withoutCantrips } from './build.ts'
import type { Book } from './moments.ts'
import { progressOf } from './experience.ts'
import { ABILITIES, bareId, FAVORS, type Ability } from './schema.ts'
import { copyState, type GameState } from './state.ts'
import { skillRanks } from './stats.ts'
import type { Content } from './content.ts'
import { emptySlots, excess, fitOf, highestSlot, preparable, slotsNeeded, usefulSlots, writingRoom } from './prepare.ts'
import { World } from './world.ts'

const chosen = z.string().regex(/^feature\.[a-z0-9-]+(:[a-z0-9.-]+)?$/)
export const LevelUpShape = {
  /** The class that goes up; one the hero does not have yet begins at 1. */
  into: z.string().regex(/^class\.[a-z0-9-]+$/).optional(),
  /** Only with the first level in a class. */
  archetypes: z.array(z.string()).optional(),
  /** Class or path → choice → what is picked, on top of what was picked before. */
  choices: z.record(z.string(), z.record(z.string(), z.array(chosen))).optional(),
  feats: z.array(chosen).optional(),
  /** What the level brings for a favored class: one hit point or one skill point. */
  favored: z.enum(FAVORS).optional(),
  /** Ability scores that go up by 1. */
  raise: z.array(z.enum(ABILITIES)).optional(),
  /** New ranks. */
  skills: z.record(z.string(), z.number().int().min(1)).optional(),
  /** Spellbook → spells to learn, one that is given up for another, and spells for slots that are still empty. */
  spells: z.record(z.string(), z.strictObject({ known: z.array(z.string()).optional(), dropped: z.array(z.string()).max(1).optional(), prepared: z.array(z.strictObject({ spell: z.string(), level: z.number().int().min(0) })).optional() })).optional(),
}
export const LevelUpSchema = z.strictObject(LevelUpShape)
export type LevelUp = z.input<typeof LevelUpSchema>

/** What somebody can still choose. */
export interface OpenPicks {
  raises: number
  feats: number
  skills: number
  /** Levels in a favored class that have not brought a hit point or a skill point yet. */
  favored: number
  /** `usual`: something counts already, see `usual` of a choice. It can still be picked. */
  choices: { progression: string; choice: string; count: number; usual?: true }[]
  /** `upTo`: any level from 1 to this one will do, as in a wizard's book. */
  spells: { book: string; kind: 'known' | 'prepared'; level: number; count: number; upTo?: true }[]
}
export function openPicks(w: World, id: string): OpenPicks {
  const room = roomLeft(w, id)
  // Room for which nothing fits is nothing to choose: a small game can have fewer feats than somebody could learn.
  const fits = (of: Parameters<typeof featureOptions>[2]) => featureOptions(w, id, of).some((o) => !o.taken && o.because.length === 0)
  return { ...room, feats: room.feats > 0 && fits('feat') ? room.feats : 0, choices: room.choices.filter(fits) }
}
/** The same, whether there is anything that fits or not. */
export function roomLeft(w: World, id: string): OpenPicks {
  const creature = w.creature(id)
  const left = (room: number, used: number) => (room === Infinity ? 0 : Math.max(0, room - used))
  const spells: OpenPicks['spells'] = []
  for (const book of spellbooks(w, id)) {
    const state = creature.spellbooks[book.id]
    const kind = book.knows ? 'known' as const : 'prepared' as const
    const toWrite = writingRoom(w, id, book)
    if (toWrite > 0) spells.push({ book: book.id, kind: 'known', level: highestSlot(book), count: toWrite, upTo: true })
    const room = book.knows ?? usefulSlots(book)
    room.forEach((n, level) => {
      if (level === 0) return
      const used = kind === 'known' ? (state?.known ?? []).filter((spell) => spellLevelIn(w, book, spell) === level).length : (state?.prepared ?? []).reduce((sum, p) => sum + (p.level === level ? slotsNeeded(w, id, book, p.spell) : 0), 0)
      if (n > used) spells.push({ book: book.id, kind, level, count: n - used })
    })
  }
  // Nobody can have more ranks in a skill than levels, so some points may find no place.
  const level = classLevel(creature)
  const places = w.content.ofKind('skill').reduce((sum, s) => sum + Math.max(0, level - skillRanks(w, id, s.id)), 0)
  return {
    raises: left(raiseRoom(creature), creature.raised.length),
    feats: left(featRoom(w, creature), creature.feats.length),
    skills: Math.min(places, left(skillRoom(w, creature), Object.values(creature.skills).reduce((sum, n) => sum + n, 0))),
    favored: favorRoom(creature),
    choices: creature.progressions.flatMap((entry) => Object.entries(assembleProgression(w, id, entry).choices).flatMap(([choice, { at, usual }]) => {
      const count = at.filter((n) => n <= entry.level).length - (entry.choices[choice]?.length ?? 0)
      return count > 0 ? [{ progression: entry.id, choice, count, ...(usual && !entry.choices[choice]?.length ? { usual: true as const } : {}) }] : []
    })),
    spells,
  }
}
/** Only what a level brings and what stays for good. A slot of somebody who prepares spells is empty again whenever a ring gives one more or a spell is taken out: that is nothing to choose for a level, and has its own page. */
export const lastingPicks = (picks: OpenPicks): OpenPicks => ({ ...picks, spells: picks.spells.filter((s) => s.kind === 'known') })
export const isOpen = (picks: OpenPicks): boolean => picks.raises + picks.feats + picks.skills + picks.favored + picks.choices.filter((it) => !it.usual).length + picks.spells.length > 0

export interface FeatureOption { id: string; name: string; text: string; /** What is missing for it, in sentences. */ because: string[]; taken: boolean; /** What it was chosen for so far, such as the weapon of a weapon feat. Not twice for the same. */ had: string[]; /** All it can be chosen for, if it stands on another one for the same thing. */ only?: string[]; /** Feats that open the way to it, first things first, and itself last. Only if nothing but feats is missing. */ way?: string[] }
/** Everything one can pick for a choice of a class or path, or as a feat. What does not fit yet says why. */
export function featureOptions(w: World, id: string, of: { progression: string; choice: string } | 'feat'): FeatureOption[] {
  const creature = w.creature(id)
  const picked = [...creature.feats, ...creature.progressions.flatMap((p) => Object.values(p.choices).flat())].map(splitChoice)
  const had = new Set(picked.map(([feature]) => feature))
  const entry = of === 'feat' ? undefined : creature.progressions.find((p) => p.id === of.progression)
  const choice = entry && of !== 'feat' ? assembleProgression(w, id, entry).choices[of.choice] : undefined
  const ids = (): string[] => {
    if (of === 'feat') return w.content.ofKind('feature').filter((f) => f.kind === 'feat').map((f) => f.id)
    return choice ? choiceOptions(w, id, of.choice, choice) : []
  }
  const free = Boolean(w.rule(id, 'ignores-prerequisites'))
  /** Null: it takes more than feats, or it has to be said what one of them is for. */
  const wayTo = (feature: string, before: readonly string[] = []): string[] | null => {
    const way: string[] = []
    for (const needed of w.content.feature(feature).prerequisites) {
      if (!('feature' in needed)) { if (!meets(w, id, needed)) return null; else continue }
      if (w.has(id, needed.feature) || way.includes(needed.feature)) continue
      if (w.content.feature(needed.feature).kind !== 'feat' || asksWhatFor(w.content, needed.feature) || before.includes(needed.feature)) return null
      const more = wayTo(needed.feature, [...before, feature])
      if (!more) return null
      way.push(...more.filter((f) => !way.includes(f)))
    }
    return [...way, feature]
  }
  return ids().map((option) => {
    const { name, text = '' } = w.content.feature(option)
    const because = free ? [] : unmet(w, id, option)
    const only = free ? null : onlyFor(w, id, option)
    const mine = picked.flatMap(([feature, whatFor]) => (feature === option && whatFor !== null ? [whatFor] : []))
    const way = of === 'feat' && because.length > 0 ? wayTo(option) : null
    return { id: option, name, text, because, ...(way ? { way } : {}), taken: hasElsewhere(w, id, option) || had.has(option) && (choice?.different || !asksWhatFor(w.content, option) || (only !== null && only.every((it) => mine.includes(it)))), had: mine, ...(only ? { only } : {}) }
  }).sort((a, b) => (a.name < b.name ? -1 : 1))
}

const tooMuch = (w: World, id: string, book: Book): number[] => { const fit = fitOf(w, id, book); return book.slots.map((_, level) => excess(fit, w.creature(id).spellbooks[book.id]?.prepared ?? [], level).by) }
/** A choice can make spells that lie in the slots take more room, such as a school somebody turns away from. What does not fit any more is taken out. */
function takeOut(w: World, id: string, book: Book, before: readonly number[]): void {
  const state = w.creature(id).spellbooks[book.id]
  if (!state) return
  tooMuch(w, id, book).forEach((_, level) => {
    while (tooMuch(w, id, book)[level]! > (before[level] ?? 0)) {
      const mine = state.prepared.filter((p) => p.level === level)
      const out = mine.findLast((p) => slotsNeeded(w, id, book, p.spell) > 1) ?? mine.at(-1)!
      state.prepared.splice(state.prepared.indexOf(out), 1)
      if (out.used) { while (state.spent.length <= level) state.spent.push(0); state.spent[level]!++ }
    }
  })
}
/**
 * The known spells one of which can be given up with this level, for another of the same level. None: this level has no such change.
 * `book` is the book as it is with the new level, `known` what they knew before it.
 */
export function swappable(w: World, book: Book, into: string | undefined, known: readonly string[]): string[] {
  const { swaps } = book.casting
  if (!book.knows || !swaps || into !== book.id || !swaps.at.includes(book.level)) return []
  return known.filter((spell) => { const level = spellLevelIn(w, book, spell); return level !== null && level > 0 && level <= highestSlot(book) - swaps.below })
}

/** Puts the choice into the build, without asking whether it fits. */
function apply(w: World, id: string, { into, archetypes = [], choices = {}, feats = [], favored, raise = [], skills = {}, spells = {} }: LevelUp): void {
  const creature = w.creature(id)
  if (into !== undefined) {
    // From now on they have what the level costs, even if it was given to them.
    creature.experience = progressOf(w, id).experience
    const entry = creature.progressions.find((p) => p.id === into)
    if (entry) entry.level++
    else creature.progressions.push({ id: into, level: 1, archetypes: [...archetypes], choices: {} })
  }
  // The new level first, then one from before.
  const favor = favored && [...(into === undefined ? [] : [into]), ...Object.keys(creature.favored ?? {})].find((it) => favorRoom(creature, it) > 0)
  if (favored && favor) {
    const brought = creature.favored![favor]!
    brought[favored === 'hp' ? 'hp' : 'skills']++
    brought.last = favored
  }
  for (const [progression, picks] of Object.entries(choices)) {
    const entry = creature.progressions.find((p) => p.id === progression)!
    for (const [choice, features] of Object.entries(picks)) entry.choices[choice] = [...(entry.choices[choice] ?? []), ...features]
  }
  creature.feats.push(...feats)
  for (const ability of raise) {
    creature.raised.push(ability)
    creature.scores[ability] = (creature.scores[ability] ?? 0) + 1
  }
  for (const [skill, ranks] of Object.entries(skills)) creature.skills[bareId(skill)] = (creature.skills[bareId(skill)] ?? 0) + ranks
  const room = new Map(spellbooks(w, id).map((book) => [book.id, tooMuch(w, id, book)]))
  w.touch()
  syncFeatures(w, id)
  const books = spellbooks(w, id)
  for (const book of books) takeOut(w, id, book, room.get(book.id) ?? [])
  for (const [name, { known = [], dropped = [], prepared = [] }] of Object.entries(spells)) {
    const state = bookState(creature, name)
    state.known = state.known.filter((spell) => !dropped.includes(spell))
    state.known.push(...known)
    const book = books.find((b) => b.id === name)
    // A slot whose spell was taken out today stays empty until the next night, whatever goes into it.
    for (const p of withoutCantrips(prepared)) {
      const takes = book ? slotsNeeded(w, id, book, p.spell) : 1
      const used = book !== undefined && emptySlots(w, id, book, p.level) < takes && (state.spent[p.level] ?? 0) > 0
      if (used) state.spent[p.level] = Math.max(0, state.spent[p.level]! - takes)
      state.prepared.push({ ...p, used })
    }
    state.prepared.sort((a, b) => a.level - b.level)
  }
  w.touch()
}

/** What is wrong with a choice, or null. Faults the build had before don't count. */
export function levelProblem(w: World, id: string, up: LevelUp): string | null {
  const { content } = w
  const creature = w.creature(id)
  if (creature.dead) return `${creature.name} is dead`
  if (up.into === undefined && !Object.entries(up).some(([key, value]) => key !== 'type' && key !== 'actor' && value !== undefined && Object.keys(value).length > 0)) return 'nothing is chosen'
  if (classLevel(creature) === 0) return `${creature.name} has no class`
  if (up.into !== undefined) {
    if (!content.has(up.into)) return `there is no class "${up.into}"`
    if (content.progression(up.into).companion) return `${content.progression(up.into).name} is only for companions`
    if (classLevel(creature) >= levelCap(w, id)) return `level ${levelCap(w, id)} is the highest there is`
    const { ready, next, experience } = progressOf(w, id)
    if (ready < 1) return `not enough experience: ${experience} of ${next}`
  }
  if (up.archetypes?.length) {
    if (up.into === undefined || creature.progressions.some((p) => p.id === up.into)) return 'an archetype is chosen with the first level in a class'
    for (const archetype of up.archetypes) if (!content.has(archetype)) return `there is no archetype "${archetype}"`
  }
  const picked = [...(up.feats ?? []), ...Object.values(up.choices ?? {}).flatMap((c) => Object.values(c).flat())]
  for (const pick of picked) {
    const [feature, whatFor] = splitChoice(pick)
    if (!content.has(feature)) return `there is no "${feature}"`
    if (whatFor === null && asksWhatFor(content, feature)) return `${content.feature(feature).name} has to say what it is for`
  }
  for (const feat of up.feats ?? []) if (content.feature(splitChoice(feat)[0]).kind !== 'feat') return `${content.feature(splitChoice(feat)[0]).name} is no feat`
  for (const [progression] of Object.entries(up.choices ?? {})) {
    if (progression !== up.into && !creature.progressions.some((p) => p.id === progression)) return `${creature.name} does not have "${progression}"`
  }
  for (const skill of Object.keys(up.skills ?? {})) if (!content.skill(skill)) return `there is no skill "${skill}"`
  for (const ability of up.raise ?? []) if (creature.scores[ability as Ability] === null) return `${creature.name} has no ${ability.toUpperCase()}`
  for (const { known = [], dropped = [], prepared = [] } of Object.values(up.spells ?? {})) for (const spell of [...known, ...dropped, ...prepared.map((p) => p.spell)]) if (!content.has(spell)) return `there is no spell "${spell}"`

  if (up.favored && favorRoom(creature) + (up.into !== undefined && creature.favored?.[up.into] ? 1 : 0) === 0) return 'a hit point or a skill point more comes only with a level in a favored class'

  const trial = new World(copyState(w.state), content)
  const had = [...creature.feats, ...creature.progressions.flatMap((p) => Object.values(p.choices).flat())]
  // What the level brings by itself counts before what is picked with it.
  const risen = up.into === undefined || picked.length === 0 ? w : new World(copyState(w.state), content)
  if (risen !== w) apply(risen, id, { into: up.into, ...(up.archetypes ? { archetypes: up.archetypes } : {}) })
  for (const [i, pick] of picked.entries()) {
    const again = had.includes(pick) || picked.indexOf(pick) !== i
    // Two picks of one plan can bring the same, too.
    const others = picked.filter((_, n) => n < i).flatMap((it) => givenBy(content, it))
    const double = !asksWhatFor(content, splitChoice(pick)[0]) && givenBy(content, pick).every((it) => others.includes(it))
    if (again || double || hasElsewhere(risen, id, pick)) return `${content.feature(splitChoice(pick)[0]).name} is there already`
  }
  apply(trial, id, up)
  const books = spellbooks(trial, id).map((b) => b.id)
  for (const book of Object.keys(up.spells ?? {})) if (!books.includes(book)) return `${creature.name} has no spellbook "${book}"`
  for (const [name, { known = [], dropped = [], prepared = [] }] of Object.entries(up.spells ?? {})) {
    const book = spellbooks(trial, id).find((b) => b.id === name)!
    const old = creature.spellbooks[name]?.known ?? []
    const twice = known.find((spell, i) => old.includes(spell) || known.indexOf(spell) !== i)
    if (twice) return dropped.includes(twice) ? `${content.action(twice).name} cannot be given up and learned at once` : `${content.action(twice).name} is known already`
    for (const spell of dropped) if (!swappable(trial, book, up.into, old).includes(spell)) return `${content.action(spell).name} cannot be given up now`
    if (!book.casting.written) continue
    // What stood in the book before, and what is written into it now.
    const mine = new Set([...known, ...(w.creature(id).spellbooks[name] ? preparable(w, id, spellbooks(w, id).find((b) => b.id === name) ?? book).map((s) => s.spell) : [])])
    for (const { spell } of prepared) if (!mine.has(spell) && spellLevelIn(trial, book, spell) !== 0) return `${content.action(spell).name} is not in the ${book.casting.written?.in ?? 'spellbook'}`
  }
  const before = new Map(buildFaults(w, id).map((f) => [f.key, f.by]))
  const fresh = buildFaults(trial, id).find((f) => !f.missing && f.by > (before.get(f.key) ?? 0))
  return fresh?.text ?? null
}
export function levelUp(w: World, id: string, up: LevelUp): void {
  w.mustWrite('level up')
  apply(w, id, up)
  if (up.into === undefined) return
  const level = classLevel(w.creature(id))
  w.log({ type: 'level', who: id, level, into: up.into })
  w.emit('level.gained', { who: id, level, into: up.into })
}
/** The game as it would be after a choice, whether it fits or not. For a window that shows what will change. */
export function levelPreview(state: GameState, content: Content, id: string, up: LevelUp): GameState {
  const trial = new World(copyState(state), content)
  apply(trial, id, up)
  return trial.state
}
