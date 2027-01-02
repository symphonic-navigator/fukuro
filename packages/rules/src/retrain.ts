// Somebody learns everything anew: back to the first level with other choices. Who they are and what they have lived through stays.
// The levels after that are taken as always, one after the other, because their experience still counts.
import { z } from 'zod'
import { birthright } from './people.ts'
import { asksWhatFor, buildFaults, classLevel, giveItem, HeroSpecSchema, ItemSpecSchema, raisedAtBirth, removeItem, spellbooks, splitChoice, syncFeatures, unequip, withoutCantrips } from './build.ts'
import type { Content } from './content.ts'
import { experienceOf } from './experience.ts'
import { ABILITIES, ALIGNMENTS, bareId, FAVORS, kindOf, type Ability } from './schema.ts'
import { layOutWeapons } from './sets.ts'
import { copyState, type GameState } from './state.ts'
import { World } from './world.ts'

const picked = z.array(z.string().regex(/^feature\.[a-z0-9-]+(:[a-z0-9.-]+)?$/))
export const RetrainShape = {
  into: z.string().regex(/^class\.[a-z0-9-]+$/),
  archetypes: z.array(z.string()).default([]),
  /** Before their birth raises any of them. */
  scores: HeroSpecSchema.shape.scores,
  /** Which ones their birth raises, if their people may choose. */
  freeScore: z.enum(ABILITIES).optional(),
  otherScore: z.enum(ABILITIES).optional(),
  /** What the first level brings, if the class is a favored one. */
  favored: z.enum(FAVORS).optional(),
  /** Choice of the class → what is picked. */
  choices: z.record(z.string(), picked).default({}),
  feats: picked.default([]),
  /** Ranks. */
  skills: z.record(z.string(), z.number().int().min(1)).default({}),
  /** Spellbook → spells. */
  spells: z.record(z.string(), z.strictObject({ known: z.array(z.string()).optional(), prepared: z.array(z.strictObject({ spell: z.string(), level: z.number().int().min(0) })).optional() })).default({}),
  /** What they wear and hold from now on. What they wore, held and had ready in another set is gone. Without it they keep everything. */
  equipment: z.array(ItemSpecSchema).optional(),
  /** Who they are from now on, if that changes too. Everything that is not said is gone: no traits, no background. Without it they stay who they are. */
  person: z.strictObject({
    name: z.string().min(1), ancestry: z.string(), traits: HeroSpecSchema.shape.traits, background: z.string().optional(), alignment: z.enum(ALIGNMENTS).optional(),
    pronoun: HeroSpecSchema.shape.pronoun, looks: HeroSpecSchema.shape.looks,
  }).optional(),
}
export const RetrainSchema = z.strictObject(RetrainShape)
export type Retrain = z.input<typeof RetrainSchema>

const has = (w: World, what: readonly string[]) => what.find((it) => !w.content.has(it))
/** Somebody else from now on. What they have done moves their leanings no more where they say what they stand for. */
function become(w: World, id: string, { name, ancestry, traits = [], background, alignment, pronoun, looks }: NonNullable<Retrain['person']>): void {
  const creature = w.creature(id)
  const people = w.content.ancestry(ancestry)
  Object.assign(creature, { name, ancestry, type: people.type, subtypes: [...people.subtypes], size: people.size })
  const put = <K extends 'traits' | 'background' | 'pronoun' | 'looks'>(key: K, value: typeof creature[K]) => { if (value === undefined) delete creature[key]; else creature[key] = value }
  put('traits', traits.length > 0 ? [...traits] : undefined)
  put('background', background)
  put('pronoun', pronoun)
  put('looks', looks && { ...looks })
  if (alignment === undefined || alignment === creature.alignment) return
  creature.alignment = alignment
  for (const leaning of w.content.leanings) if (leaning.alignment.some((a) => a.at !== undefined)) delete creature.leanings[leaning.id]
}
/** Other things instead of those on them and in their sets. Whatever else they have brought along stays, and so does what a quest needs. */
function reequip(w: World, id: string, equipment: NonNullable<Retrain['equipment']>): void {
  const creature = w.creature(id)
  const own = new Set([...w.worn(id).map((it) => it.id), ...(creature.sets?.list ?? []).flatMap((set) => Object.values(set))])
  for (const item of own) {
    if (!w.state.items[item]) continue
    if (w.content.item(w.itemState(item).base).quest === true) unequip(w, item)
    else removeItem(w, item)
  }
  delete creature.sets
  layOutWeapons(w, id, equipment.map((it) => giveItem(w, id, it)))
}
/** Puts the new beginning into the build, without asking whether it fits. */
function apply(w: World, id: string, what: Retrain): void {
  const { into, archetypes = [], scores, freeScore, otherScore, favored, choices = {}, feats = [], skills = {}, spells = {} } = what
  const creature = w.creature(id)
  if (what.person) become(w, id, what.person)
  const { ancestry, traits } = creature
  // What a level costs counts as earned, even if the level was given to them.
  creature.experience = experienceOf(w, id)
  const next = { ...scores }
  if (ancestry !== null) {
    const people = w.content.ancestry(ancestry)
    for (const [ability, change] of Object.entries(people.scores)) next[ability as Ability] += change
    for (const ability of raisedAtBirth({ freeScore, otherScore }, birthright(w.content, ancestry, traits).freeScores)) next[ability] += 2
    if (people.favoredClasses > 0) creature.favored = { [into]: { hp: favored === 'hp' ? 1 : 0, skills: favored === 'skill' ? 1 : 0 } }
  }
  // Mythic paths are no class: nobody learns them, so nobody unlearns them either.
  const paths = creature.progressions.filter((p) => kindOf(p.id) !== 'class')
  creature.scores = next
  creature.raised = []
  creature.progressions = [{ id: into, level: 1, archetypes: [...archetypes], choices: structuredClone(choices) }, ...paths]
  creature.feats = [...feats]
  creature.skills = Object.fromEntries(Object.entries(skills).map(([skill, ranks]) => [bareId(skill), ranks]))
  // What somebody has copied into a book is still written there.
  const before = creature.spellbooks
  creature.spellbooks = {}
  for (const name of new Set([...Object.keys(spells), ...Object.keys(before).filter((it) => it === into)])) {
    const { known = [], prepared = [] } = spells[name] ?? {}
    const copied = (before[name]?.copied ?? []).filter((it) => !known.includes(it))
    creature.spellbooks[name] = { known: [...known], prepared: withoutCantrips(prepared).map((p) => ({ ...p, used: false })), spent: [], copied, fresh: true }
  }
  w.touch()
  syncFeatures(w, id)
  if (what.equipment) reequip(w, id, what.equipment)
  // Fewer hit points do not kill anybody.
  creature.damage = Math.max(0, Math.min(creature.damage, w.stat(id, 'hp').total - 1))
  w.touch()
}

/** Why somebody cannot begin anew like this, or null. Whatever is left open can be chosen later. */
export function retrainProblem(w: World, id: string, what: Retrain): string | null {
  const { content } = w
  const creature = w.creature(id)
  const { archetypes = [], choices = {}, feats = [], skills = {}, spells = {} } = what
  if (creature.dead) return `${creature.name} is dead`
  if (classLevel(creature) === 0) return `${creature.name} has no class`
  if (ABILITIES.some((a) => creature.scores[a] === null)) return `${creature.name} is no creature that learns anew`
  const picks = [...feats, ...Object.values(choices).flat()]
  const unknown = has(w, [what.into, ...(what.equipment ?? []).map((it) => it.item), ...archetypes, ...picks.map((it) => splitChoice(it)[0]), ...Object.values(spells).flatMap((it) => [...it.known ?? [], ...(it.prepared ?? []).map((p) => p.spell)])])
  if (unknown !== undefined) return `there is no "${unknown}"`
  const { person } = what
  const strange = person && has(w, [person.ancestry, ...(person.traits ?? []).map((it) => splitChoice(it)[0]), ...(person.background === undefined ? [] : [person.background])])
  if (strange !== undefined) return `there is no "${strange}"`
  for (const skill of Object.keys(skills)) if (!content.skill(skill)) return `there is no skill "${skill}"`
  for (const pick of picks) if (splitChoice(pick)[1] === null && asksWhatFor(content, splitChoice(pick)[0])) return `${content.feature(splitChoice(pick)[0]).name} has to say what it is for`
  for (const feat of feats) if (content.feature(splitChoice(feat)[0]).kind !== 'feat') return `${content.feature(splitChoice(feat)[0]).name} is no feat`
  const twice = picks.find((it, i) => picks.indexOf(it) !== i)
  if (twice !== undefined) return `${content.feature(splitChoice(twice)[0]).name} is there already`
  const trial = new World(copyState(w.state), content)
  apply(trial, id, what)
  const books = spellbooks(trial, id).map((b) => b.id)
  for (const book of Object.keys(spells)) if (!books.includes(book)) return `${creature.name} has no spellbook "${book}"`
  return buildFaults(trial, id).find((f) => !f.missing)?.text ?? null
}
/** Back to level 1 with other choices. Things and experience stay, and so do name, people, traits, background, alignment and looks, unless `person` says otherwise. */
export function retrain(w: World, id: string, what: Retrain): void {
  w.mustWrite('retrain')
  apply(w, id, what)
}
/** The game as it would be after that, whether it fits or not. */
export function retrainPreview(state: GameState, content: Content, id: string, what: Retrain): GameState {
  const trial = new World(copyState(state), content)
  apply(trial, id, what)
  return trial.state
}
