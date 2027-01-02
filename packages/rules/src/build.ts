// Puts creatures together: classes, archetypes, choices, feats, stat blocks, equipment, spellbooks.
import { z } from 'zod'
import type { Book, Moments } from './moments.ts'
import { bareId, ABILITIES, ALIGNMENTS, PRONOUNS, SIZES, type Ability, type Casting, type Choice, type Json, type Prerequisite, type Progression, type Slot } from './schema.ts'
import { LinkSchema, type CreatureState, type ItemState, type SpellbookState } from './state.ts'
import { birthright, birthrightOf, insteadOf, splitChoice, tradesClash } from './people.ts'
import { alignmentAt, freshLean, standingOn } from './leanings.ts'
import { placeFor } from './containers.ts'
import { layOutWeapons, notePutAway, noteTaken } from './sets.ts'
import { forgive, moveItem } from './owed.ts'
import { bookName, excess, fitOf, highestSlot, reserveText, writingLimit, writtenIn } from './prepare.ts'
import { asksOf, type Content } from './content.ts'
import { weaponNames } from './combat.ts'
import { choiceName } from './outlook.ts'
import { returnPets, syncPets } from './pets.ts'
import type { World } from './world.ts'

const chosen = z.string().regex(/^feature\.[a-z0-9-]+(:[a-z0-9.-]+)?$/)
export const ItemSpecSchema = z.strictObject({
  item: z.string(),
  slot: z.string().optional(),
  name: z.string().optional(),
  enhancement: z.number().int().min(0).max(10).optional(),
  masterwork: z.boolean().optional(),
  /** For things such as wands: how often it can still be used. Without it: as often as a new one. */
  charges: z.number().int().min(1).optional(),
  /** Feature ids of the kind item-property; a choice follows after a colon: "feature.bane:undead". */
  properties: z.array(chosen).optional(),
})
export type ItemSpec = z.infer<typeof ItemSpecSchema>

/** A character as it is written down: in scenes, ready-made builds and tests. */
export const HeroSpecSchema = z.strictObject({
  name: z.string().min(1),
  ancestry: z.string(),
  alignment: z.enum(ALIGNMENTS).optional(),
  /** Before the changes of the ancestry. */
  scores: z.strictObject(Object.fromEntries(ABILITIES.map((a) => [a, z.number().int()])) as Record<Ability, z.ZodNumber>),
  freeScore: z.enum(ABILITIES).optional(),
  /** Only for a trait that raises two. */
  otherScore: z.enum(ABILITIES).optional(),
  /** Traits they have instead of the usual ones of their people, and what a trait is for that asks: "feature.family-trade:smith". */
  traits: z.array(chosen).optional(),
  /** What they did before: background.fisher. */
  background: z.string().optional(),
  /** Favored class → what its levels have brought so far: { class.fighter: { hp: 2, skills: 1 } }. Without it they have none. */
  favored: z.record(z.string().regex(/^class\.[a-z0-9-]+$/), z.strictObject({ hp: z.number().int().min(0).optional(), skills: z.number().int().min(0).optional() })).optional(),
  classes: z.array(z.strictObject({
    id: z.string(), level: z.number().int().min(1), archetypes: z.array(z.string()).optional(), choices: z.record(z.string(), z.array(z.string())).optional(),
  })),
  /** Feature ids; what was chosen for them follows after a colon: "feature.weapon-focus:item.longsword". */
  feats: z.array(chosen).optional(),
  /** Abilities raised by levels, one for every four. They come on top of the scores. */
  raised: z.array(z.enum(ABILITIES)).optional(),
  /** Without it: exactly what the level asks for. */
  experience: z.number().min(0).optional(),
  skills: z.record(z.string(), z.number()).optional(),
  spells: z.record(z.string(), z.strictObject({
    known: z.array(z.string()).optional(), prepared: z.array(z.strictObject({ spell: z.string(), level: z.number().int().min(0) })).optional(),
  })).optional(),
  equipment: z.array(ItemSpecSchema).optional(),
  side: z.string().optional(),
  controller: z.enum(['player', 'ai']).optional(),
  link: LinkSchema.nullable().optional(),
  /** Where they stand when the game begins, by leaning: { leaning.good-and-evil: 20 }. Far enough out it changes the alignment, too. */
  leanings: z.record(z.string(), z.number()).optional(),
  /** What texts call them. Without it: they. */
  pronoun: z.enum(PRONOUNS).optional(),
  /** What they look and sound like, for whoever draws them. The rules never read it. */
  looks: z.record(z.string(), z.string()).optional(),
})
export type HeroSpec = z.infer<typeof HeroSpecSchema>

const slug = (name: string): string => name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'creature'
/** `taken`: IDs of creatures that are not here right now, but somewhere else. */
export type Taken = (id: string) => boolean
export function freeId(w: World, name: string, taken: Taken = () => false): string {
  const base = slug(name)
  const free = (id: string) => !w.state.creatures[id] && !taken(id)
  if (free(base)) return base
  let n = 2
  while (!free(`${base}-${n}`)) n++
  return `${base}-${n}`
}

const blank = { experience: 0, raised: [], damage: 0, temporary: 0, abilityDamage: {}, negativeLevels: 0, dead: false, stable: false, resources: {}, policies: {}, reactions: {}, leanings: {} }

/** The scores the player has raised by 2, never the same one twice. */
export const raisedAtBirth = ({ freeScore = 'str', otherScore }: { freeScore?: Ability | undefined; otherScore?: Ability | undefined }, count: number): Ability[] =>
  [...new Set([freeScore, ...(otherScore ? [otherScore] : []), ...ABILITIES])].slice(0, count)

export function addHero(w: World, spec: HeroSpec, taken?: Taken): string {
  w.mustWrite('add hero')
  const ancestry = w.content.ancestry(spec.ancestry)
  const id = freeId(w, spec.name, taken)
  const scores = { ...spec.scores }
  for (const [ability, change] of Object.entries(ancestry.scores)) scores[ability as Ability] += change
  for (const ability of raisedAtBirth(spec, birthright(w.content, spec.ancestry, spec.traits).freeScores)) scores[ability] += 2
  for (const ability of spec.raised ?? []) scores[ability] += 1
  const leanings = Object.entries(spec.leanings ?? {}).filter(([leaning]) => w.content.has(leaning)).map(([leaning, value]) => [w.content.leaning(leaning), value] as const)
  w.state.creatures[id] = {
    ...structuredClone(blank), id, name: spec.name, definition: null, ancestry: spec.ancestry, type: ancestry.type, subtypes: [...ancestry.subtypes],
    alignment: leanings.reduce((alignment, [leaning, value]) => alignmentAt(leaning, value, alignment), spec.alignment ?? 'N'), size: ancestry.size, scores,
    progressions: spec.classes.map((c) => ({ id: c.id, level: c.level, archetypes: [...(c.archetypes ?? [])], choices: structuredClone(c.choices ?? {}) })),
    feats: [...(spec.feats ?? [])], skills: { ...spec.skills }, raised: [...(spec.raised ?? [])], experience: spec.experience ?? 0, spellbooks: {}, side: spec.side ?? 'heroes', controller: spec.controller ?? 'player', link: spec.link ?? null,
    leanings: Object.fromEntries(leanings.map(([leaning, value]) => [leaning.id, freshLean(leaning, value)])),
    ...(spec.traits?.length ? { traits: [...spec.traits] } : {}), ...(spec.background ? { background: w.content.background(spec.background).id } : {}),
    ...(spec.favored ? { favored: Object.fromEntries(Object.entries(spec.favored).map(([it, { hp = 0, skills = 0 }]) => [it, { hp, skills }])) } : {}),
    ...(spec.pronoun ? { pronoun: spec.pronoun } : {}), ...(spec.looks ? { looks: { ...spec.looks } } : {}),
  }
  w.touch()
  syncFeatures(w, id)
  layOutWeapons(w, id, (spec.equipment ?? []).map((equipment) => giveItem(w, id, equipment)))
  for (const [book, spells] of Object.entries(spec.spells ?? {})) {
    w.creature(id).spellbooks[book] = { known: [...(spells.known ?? [])], prepared: withoutCantrips(spells.prepared ?? []).map((p) => ({ ...p, used: false })), spent: [], copied: [], fresh: true }
  }
  return id
}

export function addMonster(w: World, definition: string, options: { name?: string; side?: string; controller?: 'player' | 'ai'; equipment?: ItemSpec[]; link?: CreatureState['link']; taken?: Taken | undefined; /** Without it one is made of the name. */ id?: string } = {}): string {
  w.mustWrite('add monster')
  const block = w.content.creature(definition)
  const name = options.name ?? block.name
  const id = options.id ?? freeId(w, name, options.taken)
  w.state.creatures[id] = {
    ...structuredClone(blank), id, name, definition, ancestry: null, type: block.type, subtypes: [...block.subtypes], alignment: block.alignment, size: block.size,
    scores: { ...block.scores }, progressions: [], feats: [], skills: { ...block.skills }, spellbooks: {},
    side: options.side ?? 'monsters', controller: options.controller ?? 'ai', link: options.link ?? null,
  }
  w.touch()
  syncFeatures(w, id)
  for (const equipment of options.equipment ?? block.equipment) giveItem(w, id, equipment)
  return id
}

// ---- progressions ----

export interface AssembledProgression { table: Record<string, string[]>; choices: Record<string, Choice> }

export function assembleProgression(w: World, id: string, entry: CreatureState['progressions'][number]): AssembledProgression {
  const progression = w.content.progression(entry.id)
  const table = structuredClone(progression.table)
  const choices: Record<string, Choice> = structuredClone(progression.choices)
  for (const name of entry.archetypes) {
    const archetype = w.content.archetype(name)
    for (const level of Object.keys(table)) table[level] = table[level]!.filter((feature) => !archetype.removes.includes(feature))
    for (const [level, features] of Object.entries(archetype.adds)) table[level] = [...(table[level] ?? []), ...features]
    for (const choice of archetype.without) delete choices[choice]
    Object.assign(choices, structuredClone(archetype.choices))
    for (const [choice, extra] of Object.entries(archetype.extraPicks)) {
      const existing = choices[choice]
      if (existing) existing.at = [...existing.at, ...Array.from({ length: extra }, () => existing.at[0] ?? 1)].sort((a, b) => a - b)
    }
  }
  const event = w.emit('progression.assembling', { who: id, progression: entry.id, level: entry.level, table, choices })
  return { table: event.table, choices: event.choices }
}
export function choiceOptions(w: World, id: string, choice: string, definition: Choice): string[] {
  const options = definition.from ?? w.content.tagged(definition.tag!).map((feature) => feature.id)
  return w.emit('choices.listing', { who: id, choice, options: [...options] }).options
}

function wantedFeatures(w: World, id: string): { feature: string; state: Record<string, Json> }[] {
  const creature = w.creature(id)
  const wanted: { feature: string; state: Record<string, Json> }[] = []
  const want = (text: string, state: Record<string, Json> = {}) => {
    const [feature, choice] = splitChoice(text)
    wanted.push({ feature, state: choice === null ? state : { ...state, choice } })
  }
  if (creature.definition) {
    const block = w.content.creature(creature.definition)
    block.features.forEach((f) => want(f))
    block.attacks.forEach((attack, index) => attack.features.forEach((f) => want(f, { $weapon: `natural:${index}` })))
  }
  birthrightOf(w.content, creature)?.features.forEach((f) => want(f))
  // One that the game no longer has counts for nothing.
  if (creature.background && w.content.has(creature.background)) w.content.background(creature.background).features.forEach((f) => want(f))
  for (const entry of creature.progressions) {
    const { table, choices } = assembleProgression(w, id, entry)
    for (const [level, features] of Object.entries(table)) if (Number(level) <= entry.level) features.forEach((f) => want(f))
    for (const [key, choice] of Object.entries(choices)) if (choice.usual && !entry.choices[key]?.length && choice.at.some((n) => n <= entry.level)) want(choice.usual.find((f) => unmet(w, id, f).length === 0) ?? choice.usual[0]!)
    Object.values(entry.choices).flat().forEach((f) => want(f))
  }
  creature.feats.forEach((f) => want(f))
  for (const leaning of w.content.leanings) for (const step of standingOn(creature, leaning)) step.features.forEach((f) => want(f))
  return wanted
}
export { splitChoice }

/** Brings the active features in line with the build. What stays keeps its state. */
export function syncFeatures(w: World, id: string): void {
  // Features may change the level table that grants features, so repeat until nothing changes.
  for (let round = 0; round < 6; round++) {
    const wanted = new Map<string, { feature: string; state: Record<string, Json> }>()
    for (const entry of wantedFeatures(w, id)) {
      const suffix = typeof entry.state['choice'] === 'string' ? `:${entry.state['choice']}` : typeof entry.state['$weapon'] === 'string' ? `@${entry.state['$weapon']}` : ''
      wanted.set(`${id}/${entry.feature.slice('feature.'.length)}${suffix}`, entry)
    }
    let changed = false
    for (const instance of Object.values(w.state.instances)) {
      if (instance.bearer.kind !== 'creature' || instance.bearer.id !== id || instance.source !== 'build' || instance.id.includes('>') || wanted.has(instance.id)) continue
      for (const key of Object.keys(w.state.instances)) if (key === instance.id || key.startsWith(`${instance.id}>`)) delete w.state.instances[key]
      changed = true
    }
    for (const [key, { feature, state }] of wanted) {
      if (w.state.instances[key]) continue
      w.addInstance({ id: key, feature, bearer: { kind: 'creature', id }, source: 'build', ends: [], state: { ...structuredClone(w.content.feature(feature).state), ...state } })
      changed = true
    }
    if (!changed) return syncPets(w, id)
    w.touch()
  }
  throw new Error(`the features of ${id} never settle: some of them keep granting and removing each other`)
}

// ---- items ----

export function addItem(w: World, spec: ItemSpec, where: ItemState['where']): string {
  const definition = w.content.item(spec.item)
  const id = w.newId(spec.item.slice('item.'.length))
  w.state.items[id] = { id, base: spec.item, name: spec.name ?? null, enhancement: spec.enhancement ?? 0, masterwork: spec.masterwork ?? false, properties: [...(spec.properties ?? [])], ...(spec.charges === undefined || definition.charges === undefined ? {} : { charges: Math.min(spec.charges, definition.charges) }), where }
  for (const text of [...definition.features, ...(spec.properties ?? [])]) {
    const [feature, choice] = splitChoice(text)
    w.addInstance({ id: `${id}/${text.slice('feature.'.length)}`, feature, bearer: { kind: 'item', id }, source: 'build', ends: [], state: { ...structuredClone(w.content.feature(feature).state), ...(choice === null ? {} : { choice }) } })
  }
  w.touch()
  return id
}
export function giveItem(w: World, creature: string, spec: ItemSpec): string {
  const id = addItem(w, spec, placeFor(w, creature))
  const slot = spec.slot ?? defaultSlot(w, creature, id)
  if (slot) equip(w, creature, id, slot)
  return id
}
export function removeItem(w: World, id: string): void {
  delete w.state.items[id]
  for (const instance of Object.values(w.state.instances)) if (instance.bearer.kind === 'item' && instance.bearer.id === id) delete w.state.instances[instance.id]
  w.touch()
}
/** The slots into which something of this kind goes, such as the two rings for "ring". */
export const slotsTaking = (content: Content, kind: string): Slot[] => content.slots.filter((it) => (it.takes ?? [bareId(it.id)]).includes(kind)).map((it) => bareId(it.id))
export function slotsFor(w: World, id: string): Slot[] {
  const { slot, weapon } = w.content.item(w.itemState(id).base)
  return slotsTaking(w.content, slot).filter((it) => it !== 'off-hand' || weapon?.hands !== 'two')
}
export const inSlot = (w: World, creature: string, slot: Slot): ItemState | undefined =>
  w.worn(creature).find((item) => item.where.at === 'worn' && item.where.slot === slot)

/** Where somebody would put this on by themselves, or null. */
export function defaultSlot(w: World, creature: string, id: string): Slot | null {
  const twoHanded = isTwoHanded(w, inSlot(w, creature, 'main-hand'))
  return slotsFor(w, id).find((slot) => !inSlot(w, creature, slot) && !(slot === 'off-hand' && (twoHanded || w.content.item(w.itemState(id).base).slot === 'weapon'))) ?? null
}
export const isTwoHanded = (w: World, item: ItemState | undefined): boolean => item !== undefined && w.content.item(item.base).weapon?.hands === 'two'

/** Puts an item on. Whatever is in the way is put away. */
export function equip(w: World, creature: string, id: string, slot: Slot): void {
  w.mustWrite('equip')
  if (!slotsFor(w, id).includes(slot)) throw new Error(`${w.content.item(w.itemState(id).base).name} does not go into the slot ${slot}`)
  const inTheWay = [inSlot(w, creature, slot)]
  if (slot === 'main-hand' && isTwoHanded(w, w.itemState(id))) inTheWay.push(inSlot(w, creature, 'off-hand'))
  if (slot === 'off-hand' && isTwoHanded(w, inSlot(w, creature, 'main-hand'))) inTheWay.push(inSlot(w, creature, 'main-hand'))
  for (const item of inTheWay) if (item && item.id !== id) moveItem(w, item.id, placeFor(w, creature))
  noteTaken(w, creature, id, slot)
  moveItem(w, id, { at: 'worn', creature, slot })
  w.log({ type: 'item', item: id, creature, change: 'equipped' })
}
export function unequip(w: World, id: string): void {
  const item = w.itemState(id)
  if (item.where.at !== 'worn') return
  const { creature } = item.where
  moveItem(w, id, placeFor(w, creature))
  notePutAway(w, creature, id)
  w.log({ type: 'item', item: id, creature, change: 'unequipped' })
}

// ---- spellbooks ----

/** The row of a level table that counts at this level. */
const rowFor = (table: Record<string, number[]>, level: number): number[] =>
  table[String(Math.max(...Object.keys(table).map(Number).filter((n) => n <= level)))] ?? []

/** How a class or a path casts, with what its archetypes change. Undefined: not at all. */
export function castingOf(content: Content, progression: string, archetypes: readonly string[]): Casting | undefined {
  let casting = content.progression(progression).casting
  for (const name of archetypes) {
    const change = content.archetype(name).casting
    if (change === null) casting = undefined
    else if (change && casting) casting = Object.fromEntries(Object.entries({ ...casting, ...change }).filter(([, part]) => part !== null)) as unknown as Casting
  }
  return casting
}
export function spellbooks(w: World, id: string): Book[] {
  const creature = w.creature(id)
  const books: Book[] = []
  for (const entry of creature.progressions) {
    const casting = castingOf(w.content, entry.id, entry.archetypes)
    if (!casting) continue
    const level = Math.max(0, entry.level - creature.negativeLevels)
    const row = rowFor(casting.slots, level)
    if (row.length === 0) continue
    const mod = w.mod(id, casting.ability)
    const slots = row.map((count, spellLevel) => {
      const bonus = spellLevel > 0 && mod >= spellLevel ? 1 + Math.floor((mod - spellLevel) / 4) : 0
      return count + bonus + w.stat(id, `slots.${spellLevel}`, { tags: [entry.id, casting.list] }).total
    })
    books.push({ id: entry.id, list: casting.list, casting, level: entry.level, casterLevel: Math.max(0, level - casting.behind), slots, extra: [], conversions: [], forbidden: [], ...(casting.known ? { knows: rowFor(casting.known, level) } : {}) })
  }
  return w.emit('spellbooks.assembling', { who: id, books }).books
}
/** Nobody chooses or prepares cantrips: they are always there. Older saves and lists still name them, and that means nothing. */
export const withoutCantrips = <T extends { level: number }>(plan: readonly T[]): T[] => plan.filter((p) => p.level > 0)
/** Spell list → its cantrips by name. Asked for with every look at what somebody can cast, so it is kept. */
const cantripLists = new WeakMap<Content, Map<string, string[]>>()
function cantripsOn(content: Content, list: string): string[] {
  let lists = cantripLists.get(content)
  if (!lists) cantripLists.set(content, (lists = new Map()))
  let all = lists.get(list)
  if (!all) lists.set(list, (all = content.ofKind('action').filter((a) => a.spell?.lists[list] === 0).sort((a, b) => (a.name < b.name ? -1 : 1)).map((a) => a.id)))
  return all
}
/** The cantrips somebody can always cast from this book: all of its list, if the class has any at this level, and those that something else gives. */
export function cantripsOf(w: World, book: Book): string[] {
  const has = (book.slots[0] ?? 0) > 0 || (book.knows?.[0] ?? 0) > 0
  const extra = book.extra.filter((e) => e.level === 0).map((e) => e.spell)
  return [...new Set([...(has ? cantripsOn(w.content, book.list) : []), ...extra])].filter((spell) => spellLevelIn(w, book, spell) === 0)
}
/** Is there anything they could cast on an ordinary day? */
export const castsSpells = (w: World, id: string): boolean =>
  Object.values(w.creature(id).spellbooks).some((b) => b.known.length > 0 || b.prepared.length > 0) || (w.creature(id).progressions.length > 0 && spellbooks(w, id).some((b) => cantripsOf(w, b).length > 0))
export const bookState = (creature: CreatureState, book: string): SpellbookState => (creature.spellbooks[book] ??= { known: [], prepared: [], spent: [], copied: [], fresh: false })

/** Level of the slot a spell needs in this book, or null if the book doesn't offer it. */
export function spellLevelIn(w: World, book: Book, spell: string): number | null {
  if (book.forbidden.includes(spell)) return null
  const extra = [...book.extra, ...book.conversions].find((entry) => entry.spell === spell)
  if (extra) return extra.level
  return w.content.action(spell).spell?.lists[book.list] ?? null
}

// ---- checking a build ----

/** Something about a character that doesn't follow the rules. */
export interface BuildFault {
  /** The same for the same fault, even if its numbers change. */
  key: string
  text: string
  /** By how much there is too much of something. */
  by: number
  /** Only something that has not been chosen yet. */
  missing: boolean
}
/** Everything about a character that doesn't follow the rules, in sentences. The sandbox shows it but allows it. */
export const checkBuild = (w: World, id: string): string[] => buildFaults(w, id).map((fault) => fault.text)

/** The classes a hero can take. The others are for companions. */
export const heroClasses = (content: Content): Progression[] => content.ofKind('class').filter((it) => !it.companion)
/** The levels of all classes together. Unlike the stat "level", negative levels and hit dice don't count. */
export const classLevel = (creature: CreatureState): number => creature.progressions.reduce((sum, p) => sum + (p.id.startsWith('class.') ? p.level : 0), 0)
/** Does this level bring a feat? Every second one does, beginning with the first. */
export const featLevel = (level: number): boolean => level % 2 === 1
/** One ability score goes up with every so many levels. */
export const RAISE_EVERY = 4
/** How many feats a character has room for. Creatures without a class are not counted. */
export function featRoom(w: World, creature: CreatureState): number {
  const level = classLevel(creature)
  const birth = birthrightOf(w.content, creature)
  return birth && level > 0 ? Math.ceil(level / 2) + birth.bonusFeats : Infinity
}
/** Skill points of all levels together. Intelligence counts with its lasting score. */
export function skillRoom(w: World, creature: CreatureState): number {
  const level = classLevel(creature)
  const birth = birthrightOf(w.content, creature)
  if (!birth || level === 0) return Infinity
  const int = Math.floor(((creature.scores.int ?? 10) - 10) / 2)
  const classes = creature.progressions.filter((p) => p.id.startsWith('class.'))
  return classes.reduce((sum, p) => sum + p.level * Math.max(1, w.content.progression(p.id).skillPoints + int), 0) + level * birth.bonusSkills + Object.values(creature.favored ?? {}).reduce((sum, it) => sum + it.skills, 0)
}
/** Levels in a favored class that have not brought anything yet. */
export function favorRoom(creature: CreatureState, only?: string): number {
  return Object.entries(creature.favored ?? {}).reduce((sum, [id, { hp, skills }]) => sum + (only === undefined || only === id ? Math.max(0, (creature.progressions.find((p) => p.id === id)?.level ?? 0) - hp - skills) : 0), 0)
}
/** One ability score goes up by 1 every four levels. */
export const raiseRoom = (creature: CreatureState): number => Math.floor(classLevel(creature) / RAISE_EVERY)
/** The highest level somebody can reach: by their own rule, and by the game. */
export const levelCap = (w: World, id: string): number => Math.min(Number(w.rule(id, 'level-cap')), w.content.experience['highest-level'] ?? Infinity)
/** What one feature needs that this character lacks, in sentences. */
export const unmet = (w: World, id: string, pick: string): string[] => needsOf(w, id, pick).filter((it) => !it.met).map(({ text }) => `${w.content.feature(splitChoice(pick)[0]).name} needs ${text}.`)
/** What a weapon, a school or a skill that a feature was chosen for is called. */
export const choiceCalled = (content: Content, feature: string, choice: string): string => asksOf(content, content.feature(feature))?.[choice]?.name ?? (content.find(choice) ?? content.school(choice))?.name ?? choice
/** What somebody has this feature for, such as weapons. Older saves may name a weapon that is of a kind now: then it is for the kind too. */
const chosenFor = (w: World, id: string, feature: string): string[] => w.actives(id).flatMap((it) => {
  const choice = it.feature.id === feature ? it.instance.state['choice'] : undefined
  return typeof choice !== 'string' ? [] : choice.startsWith('item.') && w.content.has(choice) ? weaponNames(w.content, choice) : [choice]
})
/** Does this feature want to know what it is for, such as the weapon of a weapon feat? */
export const asksWhatFor = (content: Content, feature: string): boolean => content.feature(feature).asks !== undefined || JSON.stringify({ ...content.feature(feature), text: '' }).includes('$choice')
/** What a pick comes down to: the features it brings along if it does nothing besides, such as the feat of a combat style. Otherwise itself. */
export function givenBy(content: Content, pick: string): string[] {
  const it = content.feature(splitChoice(pick)[0])
  const more = [it.modifiers, it.rules, it.reductions, it.actions, it.attacks, it.reactions, Object.keys(it.resources), Object.keys(it.on)].some((list) => list.length > 0) || it.aura !== undefined || it.brings !== undefined
  return it.features.length > 0 && !more ? it.features : [it.id]
}
/** Would this pick bring nothing new, because they have it by another way: from the class, from their people, or as a feat they have learned before? */
export function hasElsewhere(w: World, id: string, pick: string): boolean {
  const [feature] = splitChoice(pick)
  const given = givenBy(w.content, pick)
  // An option of a class can count without being picked, see `usual` of a choice. That is no other way to have it.
  if (given[0] === feature && (w.content.feature(feature).kind !== 'feat' || asksWhatFor(w.content, feature))) return false
  const lasting = Object.values(w.state.instances).filter((it) => it.source === 'build' && it.bearer.kind === 'creature' && it.bearer.id === id)
  const from = (it: { id: string }) => it.id.slice(id.length + 1).split('>').slice(0, -1)
  return given.every((it) => lasting.some((had) => had.feature === it && !from(had).includes(feature.slice('feature.'.length))))
}
/** Gives picks back that bring only what another pick has brought: nobody is offered those any more, but older saves can have them. Says what is open again. */
export function takeBackDoubles(w: World, id: string): string[] {
  const creature = w.creature(id)
  const picks = () => [...creature.feats, ...creature.progressions.flatMap((p) => Object.values(p.choices).flat())]
  const back: string[] = []
  for (const entry of creature.progressions) for (const [choice, mine] of Object.entries(entry.choices)) for (const pick of [...mine]) {
    const given = w.content.has(splitChoice(pick)[0]) ? givenBy(w.content, pick) : [pick]
    if (given.includes(pick)) continue
    const others = picks().filter((it) => it !== pick && w.content.has(splitChoice(it)[0])).flatMap((it) => givenBy(w.content, it))
    if (!given.every((it) => others.includes(it))) continue
    entry.choices[choice] = entry.choices[choice]!.filter((it) => it !== pick)
    back.push(pick)
  }
  if (back.length > 0) w.touch()
  return back
}
/** What a feature can be for, if it asks for others with the same choice. Null: anything. */
export function onlyFor(w: World, id: string, feature: string): string[] | null {
  const lists = w.content.feature(feature).prerequisites.flatMap((it) => ('feature' in it && it.same ? [chosenFor(w, id, it.feature)] : []))
  return lists.length === 0 ? null : [...new Set(lists[0]!)].filter((it) => lists.every((list) => list.includes(it)))
}
/** Does somebody have what is asked for, if it is no feature? */
export const meets = (w: World, id: string, needed: Exclude<Prerequisite, { feature: string }>): boolean =>
  ('value' in needed ? w.value(needed.value, undefined, {}, id) >= needed.min : 'is' in needed ? w.is(id, needed.is) : !w.is(id, needed.not))
const oneOf = (what: string | string[]): string => (typeof what === 'string' ? what : what.join(' or '))
/** Everything a feature asks for, and whether this one has it. `pick`: with what it is chosen for, if that is said already. */
export function needsOf(w: World, id: string, pick: string): { text: string; met: boolean }[] {
  const [feature, whatFor] = splitChoice(pick)
  return w.content.feature(feature).prerequisites.map((needed) => {
    if (!('feature' in needed)) {
      const text = 'value' in needed ? `${describeValue(String(needed.value))} ${needed.min}` : 'is' in needed ? `somebody who is ${oneOf(needed.is)}` : `somebody who is not ${oneOf(needed.not)}`
      return { text, met: meets(w, id, needed) }
    }
    const { name } = w.content.feature(needed.feature)
    if (!needed.same) return { text: name, met: w.has(id, needed.feature) }
    if (whatFor === null) return { text: `${name} for the same choice`, met: w.has(id, needed.feature) }
    return { text: `${name} (${choiceCalled(w.content, needed.feature, whatFor)})`, met: chosenFor(w, id, needed.feature).includes(whatFor) }
  })
}

export function buildFaults(w: World, id: string): BuildFault[] {
  const creature = w.creature(id)
  const faults: BuildFault[] = []
  const fault = (key: string, text: string, by = 1, missing = false) => { faults.push({ key, text, by, missing }) }
  const name = (feature: string) => w.content.feature(feature).name
  const level = classLevel(creature)
  const cap = Number(w.rule(id, 'level-cap'))
  if (level > cap) fault('level', `Level ${level} is above the limit of ${cap}.`, level - cap)

  if (creature.ancestry) {
    const people = w.content.ancestry(creature.ancestry)
    const traits = (creature.traits ?? []).map(splitChoice)
    for (const [trait, what] of traits) if (what !== null && w.content.has(trait) && !w.content.feature(trait).asks?.[what]) fault(`trait ${trait} for`, `${name(trait)} cannot be for "${what}".`)
    // What is only said about one of the usual traits takes the place of nothing.
    const mine = traits.filter(([trait, what]) => what === null || !(people.features as readonly string[]).includes(trait)).map(([trait]) => ({ trait, trade: people.alternates.find((it) => it.feature === trait) }))
    mine.forEach(({ trait, trade }, i) => {
      if (!trade) return fault(`trait ${trait}`, `${w.content.has(trait) ? name(trait) : trait} is no trait of the ${people.name} people.`)
      const other = mine.slice(0, i).find((it) => it.trade && tradesClash(it.trade, trade))
      if (other) fault(`trait ${trait} twice`, `${name(trait)} and ${name(other.trait)} both take the place of ${insteadOf(w.content, { ...trade, instead: trade.instead.filter((it) => other.trade!.instead.includes(it)) }).join(' and ')}.`)
    })
    const favored = Object.entries(creature.favored ?? {})
    if (favored.length > people.favoredClasses) fault('favored', `${favored.length} favored classes, but only ${people.favoredClasses} allowed.`, favored.length - people.favoredClasses)
    for (const [it, { hp, skills }] of favored) {
      const had = creature.progressions.find((p) => p.id === it)?.level ?? 0
      if (hp + skills > had) fault(`favored ${it}`, `${w.content.has(it) ? w.content.progression(it).name : it} as a favored class: ${hp + skills} hit points and skill points for ${had} ${had === 1 ? 'level' : 'levels'}.`, hp + skills - had)
    }
  }
  const feats = featRoom(w, creature)
  if (creature.feats.length > feats) fault('feats', `${creature.feats.length} feats chosen, but only ${feats} available.`, creature.feats.length - feats)
  const ranks = Object.values(creature.skills).reduce((sum, n) => sum + n, 0)
  const points = skillRoom(w, creature)
  if (ranks > points) fault('skills', `${ranks} skill ranks bought, but only ${points} available.`, ranks - points)
  if (points < Infinity) for (const [skill, n] of Object.entries(creature.skills)) {
    if (n > level) fault(`skill ${skill}`, `${w.content.skill(skill)?.name ?? skill}: ${n} ranks, but at level ${level} no more than ${level}.`, n - level)
  }
  if (level > 0 && creature.raised.length > raiseRoom(creature)) fault('raised', `${creature.raised.length} ability scores raised, but only ${raiseRoom(creature)} allowed.`, creature.raised.length - raiseRoom(creature))

  for (const entry of creature.progressions) {
    const progression = w.content.progression(entry.id)
    const touched = new Map<string, string>()
    for (const archetypeId of entry.archetypes) {
      const archetype = w.content.archetype(archetypeId)
      if (archetype.of !== entry.id) fault(`${entry.id} ${archetypeId}`, `${archetype.name} is not an archetype of ${progression.name}.`)
      for (const feature of archetype.removes) {
        const other = touched.get(feature)
        if (other && !w.rule(id, 'archetypes-overlap')) fault(`${entry.id} ${feature} overlap`, `${archetype.name} and ${other} both replace ${name(feature)}.`)
        touched.set(feature, archetype.name)
      }
      for (const choice of new Set([...archetype.without, ...Object.keys(archetype.choices)])) {
        if (!progression.choices[choice]) continue
        const other = touched.get(choice)
        if (other && !w.rule(id, 'archetypes-overlap')) fault(`${entry.id} ${choice} overlap`, `${archetype.name} and ${other} both replace ${choiceName(choice, progression.choices[choice])}.`)
        touched.set(choice, archetype.name)
      }
    }
    const { choices } = assembleProgression(w, id, entry)
    for (const [key, choice] of Object.entries(choices)) {
      const picks = entry.choices[key] ?? []
      const allowed = choice.at.filter((n) => n <= entry.level).length
      if (picks.length !== allowed && !(choice.usual && picks.length === 0)) fault(`${entry.id} ${key} ${picks.length < allowed ? 'open' : 'over'}`, `${progression.name}: ${picks.length} of ${allowed} picks made for "${key}".`, Math.abs(picks.length - allowed), picks.length < allowed)
      const options = choiceOptions(w, id, key, choice)
      if (choice.different) for (const again of new Set(picks.map((p) => splitChoice(p)[0]).filter((it, i, all) => all.indexOf(it) !== i))) fault(`${entry.id} ${key} ${again} twice`, `${name(again)} is there already.`)
      for (const pick of picks) if (!options.includes(splitChoice(pick)[0])) fault(`${entry.id} ${key} ${pick}`, `${name(splitChoice(pick)[0])} cannot be chosen for "${key}".`)
    }
    for (const key of Object.keys(entry.choices)) if (!choices[key]) fault(`${entry.id} ${key} unknown`, `${progression.name} has no choice "${key}".`)
  }

  if (!w.rule(id, 'ignores-prerequisites')) {
    const picks = [...creature.feats, ...creature.progressions.flatMap((p) => Object.values(p.choices).flat())]
    for (const text of new Set(picks.flatMap((pick) => unmet(w, id, pick)))) fault(text, text)
  }

  const books = spellbooks(w, id)
  for (const book of books) {
    const state = creature.spellbooks[book.id]
    if (!state) continue
    if (book.knows) {
      const count = book.slots.map(() => 0)
      for (const spell of state.known) {
        const needs = spellLevelIn(w, book, spell)
        if (needs === null) fault(`${book.id} ${spell}`, `${w.content.action(spell).name} is not on the spell list.`)
        else if (needs > 0) count[needs] = (count[needs] ?? 0) + 1
      }
      count.forEach((n, spellLevel) => {
        const allowed = book.knows![spellLevel] ?? 0
        if (n > allowed) fault(`${book.id} known ${spellLevel}`, `${w.content.has(book.id) ? w.content.progression(book.id).name : book.id}: ${n} spells of level ${spellLevel} known, but only ${allowed} allowed.`, n - allowed)
      })
    }
    if (book.casting.written) {
      const own = writtenIn(w, id, book).filter((spell) => !state.copied.includes(spell)).length
      const limit = writingLimit(w, id, book)
      if (own > limit) fault(`${book.id} written`, `${bookName(w, book.id)}: ${own} spells in the ${book.casting.written.in}, but only ${limit} allowed.`, own - limit)
      for (const spell of state.known) {
        const needs = spellLevelIn(w, book, spell)
        if (needs === null) fault(`${book.id} ${spell}`, `${w.content.action(spell).name} is not on the spell list.`)
        else if (needs > highestSlot(book)) fault(`${book.id} ${spell} early`, `${w.content.action(spell).name} is still too difficult.`)
      }
    }
    for (const { spell, level: slot } of withoutCantrips(state.prepared)) {
      const needs = spellLevelIn(w, book, spell)
      if (needs === null) fault(`${book.id} ${spell}`, `${w.content.action(spell).name} is not on the spell list.`)
      else if (needs > slot) fault(`${book.id} ${spell} ${slot}`, `${w.content.action(spell).name} does not fit into a slot of level ${slot}.`)
    }
    const fit = fitOf(w, id, book)
    for (const slot of new Set(withoutCantrips(state.prepared).map((p) => p.level))) {
      const { by, all, reserve } = excess(fit, state.prepared, slot)
      if (by > 0) fault(`${book.id} slots ${slot}`, reserve ? `${reserveText(reserve, slot, true)}.` : `${all} slots of level ${slot} filled, but only ${book.slots[slot] ?? 0} there.`, by)
    }
  }
  return faults
}
const describeValue = (value: string): string => value === 'bab' ? 'a base attack bonus of' : value.startsWith('score.') ? value.slice(6).toUpperCase() : value

// ---- time off ----

/** What a night is going to do for one creature. Whoever listens to rest.before can change it. */
export type Night = Moments['rest.before']
export interface RestOptions {
  /** Everything, or by the rulebook: 1 hit point per level and 1 point of each ability. */
  heals?: 'all' | 'rulebook'
  /** Normally 8. 0 is no sleep but a blessing or a miracle: all that a night gives, at once, and what somebody concentrates on goes on. */
  hours?: number
  /** How long they wanted to sleep, if somebody has woken them: 8 when it was over after 3 hours. They get back as much as those hours are worth, rounded down, and what goes in the morning stays: conditions, and what lasts until a rest. */
  of?: number
  /** The word of the game about each creature, before anything heals and after. */
  before?(w: World, who: string, night: Night): void
  after?(w: World, who: string): void
  /** They sleep like the others, but get nothing back: no hit points, no spells, no daily uses, and what ails them stays. */
  hungry?: readonly string[]
}
/** They come and go with the hit points and the scores. */
const FOLLOWS = ['feature.dying', 'feature.disabled', 'feature.collapsed']

/** Eight hours of sleep for the given creatures. One night heals everything but death and what is tagged "lasting". */
export function rest(w: World, creatures: readonly string[], { heals = 'all', hours = 8, of = hours, before, after, hungry = [] }: RestOptions = {}): void {
  w.mustWrite('rest')
  const whole = hours >= of
  const worth = (n: number): number => (whole ? n : Math.floor((n * hours) / of))
  if (hours > 0 && whole) returnPets(w, creatures)
  const nights = new Map<string, Night>()
  const kept = new Set<string>()
  for (const id of creatures) {
    const creature = w.creature(id)
    if (creature.dead) continue
    const all = heals === 'all'
    const fed = !hungry.includes(id)
    const own = Object.values(w.state.instances).filter((i) => i.bearer.kind === 'creature' && i.bearer.id === id && i.source !== 'build' && !i.id.includes('>') && !FOLLOWS.includes(i.feature))
    const ending = own.filter((i) => i.ends.some((e) => e.on === 'rest') || (all && isCondition(w, i.feature)))
    const night = w.emit('rest.before', {
      who: id, hp: !fed ? 0 : worth(all ? creature.damage : Math.max(1, w.stat(id, 'level').total)), ability: !fed ? 0 : worth(all ? Math.max(0, ...Object.values(creature.abilityDamage)) : 1),
      levels: all && fed ? worth(creature.negativeLevels) : 0, ends: !whole ? [] : [...new Set(ending.filter((i) => fed || !isCondition(w, i.feature)).map((i) => i.feature))], spells: fed, uses: fed,
    })
    before?.(w, id, night)
    nights.set(id, night)
    for (const i of own) if (!night.ends.includes(i.feature)) kept.add(i.id)
  }
  w.state.clock += hours * 600
  if (hours > 0) w.countDown(hours * 600, () => true)
  w.removeWhere((ends, { id }) => (ends.on === 'rest' && !kept.has(id)) || (hours > 0 && ends.on === 'concentration') || (ends.on === 'clock' && ends.at <= w.state.clock), 'rested')
  for (const [id, night] of nights) {
    const creature = w.creature(id)
    creature.negativeLevels = Math.max(0, creature.negativeLevels - night.levels)
    for (const [ability, lost] of Object.entries(creature.abilityDamage) as [Ability, number][]) {
      if (lost > night.ability) creature.abilityDamage[ability] = lost - night.ability
      else delete creature.abilityDamage[ability]
    }
    w.touch()
    for (const feature of night.ends) w.removeFeature(id, feature, 'rested')
    w.heal(id, night.hp, id)
    if (Object.keys(creature.scores).every((a) => creature.scores[a as Ability] === null || w.stat(id, `score.${a}`).total > 0)) w.removeFeature(id, 'feature.collapsed', 'rested')
    creature.temporary = 0
    if (night.uses && whole) refresh(w, id, 'rest')
    if (night.uses && !whole) {
      refresh(w, id, 'combat')
      const filling = new Set(w.actives(id).flatMap((a) => Object.entries(a.feature.resources).filter(([, r]) => r.empty).map(([name]) => name)))
      for (const [name, used] of Object.entries(creature.resources)) if (!filling.has(name)) creature.resources[name] = used - worth(used)
    }
    if (night.spells && !whole) for (const book of Object.values(creature.spellbooks)) wakeSpells(book, worth)
    if (night.spells && whole) for (const book of Object.values(creature.spellbooks)) {
      book.prepared.forEach((p) => { p.used = false })
      book.spent = []
      book.fresh = true
    }
  }
  if ([...nights.values()].some((night) => night.uses)) forgive(w, (id) => nights.get(id)?.uses ?? false, worth)
  if (whole) for (const id of nights.keys()) {
    w.emit('rest', { who: id })
    after?.(w, id)
  }
  w.log({ type: 'rested', who: [...creatures], ...(hours === 8 ? {} : { hours }) })
}
/** Some of the spells come back, those of the lowest levels first. */
function wakeSpells(book: SpellbookState, worth: (n: number) => number): void {
  const used = book.prepared.filter((p) => p.used).sort((a, b) => a.level - b.level)
  used.slice(0, worth(used.length)).forEach((p) => { p.used = false })
  let left = worth(book.spent.reduce((sum, n) => sum + n, 0))
  book.spent = book.spent.map((n) => { const back = Math.min(n, left); left -= back; return n - back })
}
function isCondition(w: World, id: string): boolean {
  const { kind, tags } = w.content.feature(id)
  return kind === 'condition' && !tags.includes('lasting')
}
/** Resets uses. A rest also resets everything with a shorter rhythm. */
export function refresh(w: World, id: string, per: 'rest' | 'combat' | 'round'): void {
  const order = ['round', 'combat', 'rest']
  const { resources } = w.creature(id)
  const longest = new Map<string, number>()
  for (const active of w.actives(id)) {
    for (const [name, resource] of Object.entries(active.feature.resources)) longest.set(name, Math.max(longest.get(name) ?? 0, order.indexOf(resource.per)))
  }
  for (const name of Object.keys(resources)) if ((longest.get(name) ?? 0) <= order.indexOf(per)) delete resources[name]
}
export { SIZES }
