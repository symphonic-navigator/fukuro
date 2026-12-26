// Puts creatures together: classes, archetypes, choices, feats, stat blocks, equipment, spellbooks.
import { z } from 'zod'
import type { Book, Moments } from './moments.ts'
import { ABILITIES, ALIGNMENTS, SIZES, SLOTS, type Ability, type Choice, type Json, type Slot } from './schema.ts'
import { LinkSchema, type CreatureState, type ItemState, type SpellbookState } from './state.ts'
import { alignmentAt, freshLean, standingOn } from './leanings.ts'
import { placeFor } from './containers.ts'
import type { World } from './world.ts'

const chosen = z.string().regex(/^feature\.[a-z0-9-]+(:[a-z0-9.-]+)?$/)
export const ItemSpecSchema = z.strictObject({
  item: z.string(),
  slot: z.enum(SLOTS).optional(),
  name: z.string().optional(),
  enhancement: z.number().int().min(0).max(10).optional(),
  masterwork: z.boolean().optional(),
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
  classes: z.array(z.strictObject({
    id: z.string(), level: z.number().int().min(1), archetypes: z.array(z.string()).optional(), choices: z.record(z.string(), z.array(z.string())).optional(),
  })),
  /** Feature ids; what was chosen for them follows after a colon: "feature.weapon-focus:item.longsword". */
  feats: z.array(chosen).optional(),
  skills: z.record(z.string(), z.number()).optional(),
  spells: z.record(z.string(), z.strictObject({
    known: z.array(z.string()).optional(), prepared: z.array(z.strictObject({ spell: z.string(), level: z.number().int().min(0) })).optional(),
  })).optional(),
  equipment: z.array(ItemSpecSchema).optional(),
  side: z.string().optional(),
  controller: z.enum(['player', 'ai']).optional(),
  link: LinkSchema.nullable().optional(),
  /** Where they stand when the game begins, by leaning: { leaning.heaven-and-hell: 20 }. Far enough out it changes the alignment, too. */
  leanings: z.record(z.string(), z.number()).optional(),
})
export type HeroSpec = z.infer<typeof HeroSpecSchema>

const slug = (name: string): string => name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'creature'
function freeId(w: World, name: string): string {
  const base = slug(name)
  if (!w.state.creatures[base]) return base
  let n = 2
  while (w.state.creatures[`${base}-${n}`]) n++
  return `${base}-${n}`
}

const blank = { damage: 0, temporary: 0, abilityDamage: {}, negativeLevels: 0, dead: false, stable: false, resources: {}, policies: {}, leanings: {} }

export function addHero(w: World, spec: HeroSpec): string {
  w.mustWrite('add hero')
  const ancestry = w.content.ancestry(spec.ancestry)
  const id = freeId(w, spec.name)
  const scores = { ...spec.scores }
  for (const [ability, change] of Object.entries(ancestry.scores)) scores[ability as Ability] += change
  if (ancestry.freeScore) scores[spec.freeScore ?? 'str'] += 2
  const leanings = Object.entries(spec.leanings ?? {}).filter(([leaning]) => w.content.has(leaning)).map(([leaning, value]) => [w.content.leaning(leaning), value] as const)
  w.state.creatures[id] = {
    ...structuredClone(blank), id, name: spec.name, definition: null, ancestry: spec.ancestry, type: ancestry.type, subtypes: [...ancestry.subtypes],
    alignment: leanings.reduce((alignment, [leaning, value]) => alignmentAt(leaning, value, alignment), spec.alignment ?? 'N'), size: ancestry.size, scores,
    progressions: spec.classes.map((c) => ({ id: c.id, level: c.level, archetypes: [...(c.archetypes ?? [])], choices: structuredClone(c.choices ?? {}) })),
    feats: [...(spec.feats ?? [])], skills: { ...spec.skills }, spellbooks: {}, side: spec.side ?? 'heroes', controller: spec.controller ?? 'player', link: spec.link ?? null,
    leanings: Object.fromEntries(leanings.map(([leaning, value]) => [leaning.id, freshLean(leaning, value)])),
  }
  w.touch()
  syncFeatures(w, id)
  for (const equipment of spec.equipment ?? []) giveItem(w, id, equipment)
  for (const [book, spells] of Object.entries(spec.spells ?? {})) {
    w.creature(id).spellbooks[book] = { known: [...(spells.known ?? [])], prepared: (spells.prepared ?? []).map((p) => ({ ...p, used: false })), spent: [] }
  }
  return id
}

export function addMonster(w: World, definition: string, options: { name?: string; side?: string; controller?: 'player' | 'ai'; equipment?: ItemSpec[]; link?: CreatureState['link'] } = {}): string {
  w.mustWrite('add monster')
  const block = w.content.creature(definition)
  const name = options.name ?? block.name
  const id = freeId(w, name)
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
  if (creature.ancestry) w.content.ancestry(creature.ancestry).features.forEach((f) => want(f))
  for (const entry of creature.progressions) {
    const { table } = assembleProgression(w, id, entry)
    for (const [level, features] of Object.entries(table)) if (Number(level) <= entry.level) features.forEach((f) => want(f))
    Object.values(entry.choices).flat().forEach((f) => want(f))
  }
  creature.feats.forEach((f) => want(f))
  for (const leaning of w.content.leanings) for (const step of standingOn(creature, leaning)) step.features.forEach((f) => want(f))
  return wanted
}
/** "feature.weapon-focus:item.longsword" → the feature and what was chosen for it. */
export function splitChoice(text: string): [string, string | null] {
  const at = text.indexOf(':')
  return at < 0 ? [text, null] : [text.slice(0, at), text.slice(at + 1)]
}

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
    if (!changed) return
    w.touch()
  }
  throw new Error(`the features of ${id} never settle: some of them keep granting and removing each other`)
}

// ---- items ----

export function addItem(w: World, spec: ItemSpec, where: ItemState['where']): string {
  const definition = w.content.item(spec.item)
  const id = w.newId(spec.item.slice('item.'.length))
  w.state.items[id] = { id, base: spec.item, name: spec.name ?? null, enhancement: spec.enhancement ?? 0, masterwork: spec.masterwork ?? false, properties: [...(spec.properties ?? [])], where }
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
export function slotsFor(w: World, id: string): Slot[] {
  const { slot, weapon } = w.content.item(w.itemState(id).base)
  if (slot === 'weapon') return weapon!.hands === 'two' ? ['main-hand'] : ['main-hand', 'off-hand']
  if (slot === 'shield') return ['off-hand']
  if (slot === 'ring') return ['ring-1', 'ring-2']
  return slot === 'none' ? [] : [slot]
}
export const inSlot = (w: World, creature: string, slot: Slot): ItemState | undefined =>
  w.worn(creature).find((item) => item.where.at === 'worn' && item.where.slot === slot)

function defaultSlot(w: World, creature: string, id: string): Slot | null {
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
  for (const item of inTheWay) if (item && item.id !== id) item.where = placeFor(w, creature)
  w.itemState(id).where = { at: 'worn', creature, slot }
  w.touch()
  w.log({ type: 'item', item: id, creature, change: 'equipped' })
}
export function unequip(w: World, id: string): void {
  const item = w.itemState(id)
  if (item.where.at !== 'worn') return
  const { creature } = item.where
  item.where = placeFor(w, creature)
  w.touch()
  w.log({ type: 'item', item: id, creature, change: 'unequipped' })
}

// ---- spellbooks ----

/** The row of a level table that counts at this level. */
const rowFor = (table: Record<string, number[]>, level: number): number[] =>
  table[String(Math.max(...Object.keys(table).map(Number).filter((n) => n <= level)))] ?? []

export function spellbooks(w: World, id: string): Book[] {
  const creature = w.creature(id)
  const books: Book[] = []
  for (const entry of creature.progressions) {
    let casting = w.content.progression(entry.id).casting
    for (const name of entry.archetypes) {
      const change = w.content.archetype(name).casting
      if (change === null) casting = undefined
      else if (change && casting) casting = { ...casting, ...change } as typeof casting
    }
    if (!casting) continue
    const level = Math.max(0, entry.level - creature.negativeLevels)
    const row = rowFor(casting.slots, level)
    if (row.length === 0) continue
    const mod = w.mod(id, casting.ability)
    const slots = row.map((count, spellLevel) => {
      const bonus = spellLevel > 0 && mod >= spellLevel ? 1 + Math.floor((mod - spellLevel) / 4) : 0
      return count + bonus + w.stat(id, `slots.${spellLevel}`, { tags: [entry.id, casting.list] }).total
    })
    books.push({ id: entry.id, list: casting.list, casting, level: entry.level, casterLevel: level, slots, extra: [], conversions: [], forbidden: [], ...(casting.known ? { knows: rowFor(casting.known, level) } : {}) })
  }
  return w.emit('spellbooks.assembling', { who: id, books }).books
}
export const bookState = (creature: CreatureState, book: string): SpellbookState => (creature.spellbooks[book] ??= { known: [], prepared: [], spent: [] })

/** Level of the slot a spell needs in this book, or null if the book doesn't offer it. */
export function spellLevelIn(w: World, book: Book, spell: string): number | null {
  if (book.forbidden.includes(spell)) return null
  const extra = [...book.extra, ...book.conversions].find((entry) => entry.spell === spell)
  if (extra) return extra.level
  return w.content.action(spell).spell?.lists[book.list] ?? null
}

// ---- checking a build ----

/** Everything about a character that doesn't follow the rules, in sentences. The sandbox shows it but allows it. */
export function checkBuild(w: World, id: string): string[] {
  const creature = w.creature(id)
  const problems: string[] = []
  const name = (feature: string) => w.content.feature(feature).name
  const level = creature.progressions.filter((p) => p.id.startsWith('class.')).reduce((sum, p) => sum + p.level, 0)
  const cap = Number(w.rule(id, 'level-cap'))
  if (level > cap) problems.push(`Level ${level} is above the limit of ${cap}.`)

  let featSlots = creature.ancestry ? Math.ceil(level / 2) + w.content.ancestry(creature.ancestry).bonusFeats : Infinity
  if (level === 0) featSlots = Infinity
  if (creature.feats.length > featSlots) problems.push(`${creature.feats.length} feats chosen, but only ${featSlots} available.`)

  for (const entry of creature.progressions) {
    const progression = w.content.progression(entry.id)
    const touched = new Map<string, string>()
    for (const archetypeId of entry.archetypes) {
      const archetype = w.content.archetype(archetypeId)
      if (archetype.of !== entry.id) problems.push(`${archetype.name} is not an archetype of ${progression.name}.`)
      for (const feature of archetype.removes) {
        const other = touched.get(feature)
        if (other && !w.rule(id, 'archetypes-overlap')) problems.push(`${archetype.name} and ${other} both replace ${name(feature)}.`)
        touched.set(feature, archetype.name)
      }
    }
    const { choices } = assembleProgression(w, id, entry)
    for (const [key, choice] of Object.entries(choices)) {
      const picks = entry.choices[key] ?? []
      const allowed = choice.at.filter((n) => n <= entry.level).length
      if (picks.length !== allowed) problems.push(`${progression.name}: ${picks.length} of ${allowed} picks made for "${key}".`)
      const options = choiceOptions(w, id, key, choice)
      for (const pick of picks) if (!options.includes(splitChoice(pick)[0])) problems.push(`${name(splitChoice(pick)[0])} cannot be chosen for "${key}".`)
    }
    for (const key of Object.keys(entry.choices)) if (!choices[key]) problems.push(`${progression.name} has no choice "${key}".`)
  }

  if (!w.rule(id, 'ignores-prerequisites')) {
    const picks = [...creature.feats, ...creature.progressions.flatMap((p) => Object.values(p.choices).flat())].map((f) => splitChoice(f)[0])
    for (const pick of new Set(picks)) {
      for (const needed of w.content.feature(pick).prerequisites) {
        if ('feature' in needed) {
          if (!w.has(id, needed.feature)) problems.push(`${name(pick)} needs ${name(needed.feature)}.`)
        } else if (w.value(needed.value, undefined, {}, id) < needed.min) problems.push(`${name(pick)} needs ${describeValue(String(needed.value))} ${needed.min}.`)
      }
    }
  }

  const books = spellbooks(w, id)
  for (const book of books) {
    const state = creature.spellbooks[book.id]
    if (!state) continue
    if (book.knows) {
      const count = book.slots.map(() => 0)
      for (const spell of state.known) {
        const needs = spellLevelIn(w, book, spell)
        if (needs === null) problems.push(`${w.content.action(spell).name} is not on the spell list.`)
        else count[needs] = (count[needs] ?? 0) + 1
      }
      count.forEach((n, spellLevel) => {
        const allowed = book.knows![spellLevel] ?? 0
        if (n > allowed) problems.push(`${w.content.has(book.id) ? w.content.progression(book.id).name : book.id}: ${n} spells of level ${spellLevel} known, but only ${allowed} allowed.`)
      })
    }
    const perLevel = new Map<number, number>()
    for (const { spell, level: slot } of state.prepared) {
      perLevel.set(slot, (perLevel.get(slot) ?? 0) + 1)
      const needs = spellLevelIn(w, book, spell)
      if (needs === null) problems.push(`${w.content.action(spell).name} is not on the spell list.`)
      else if (needs > slot) problems.push(`${w.content.action(spell).name} does not fit into a slot of level ${slot}.`)
    }
    for (const [slot, count] of perLevel) if (count > (book.slots[slot] ?? 0)) problems.push(`${count} spells of level ${slot} prepared, but only ${book.slots[slot] ?? 0} slots.`)
  }
  return problems
}
const describeValue = (value: string): string => value === 'bab' ? 'a base attack bonus of' : value.startsWith('score.') ? value.slice(6).toUpperCase() : value

// ---- time off ----

/** What a night is going to do for one creature. Whoever listens to rest.before can change it. */
export type Night = Moments['rest.before']
export interface RestOptions {
  /** Everything, or by the rulebook: 1 hit point per level and 1 point of each ability. */
  heals?: 'all' | 'rulebook'
  /** The word of the game about each creature, before anything heals and after. */
  before?(w: World, who: string, night: Night): void
  after?(w: World, who: string): void
}
/** They come and go with the hit points and the scores. */
const FOLLOWS = ['feature.dying', 'feature.disabled', 'feature.collapsed']

/** Eight hours of sleep for the given creatures. One night heals everything but death and what is tagged "lasting". */
export function rest(w: World, creatures: readonly string[], { heals = 'all', before, after }: RestOptions = {}): void {
  w.mustWrite('rest')
  const nights = new Map<string, Night>()
  const kept = new Set<string>()
  for (const id of creatures) {
    const creature = w.creature(id)
    if (creature.dead) continue
    const all = heals === 'all'
    const own = Object.values(w.state.instances).filter((i) => i.bearer.kind === 'creature' && i.bearer.id === id && i.source !== 'build' && !i.id.includes('>') && !FOLLOWS.includes(i.feature))
    const ending = own.filter((i) => i.ends.some((e) => e.on === 'rest') || (all && isCondition(w, i.feature)))
    const night = w.emit('rest.before', {
      who: id, hp: all ? creature.damage : Math.max(1, w.stat(id, 'level').total), ability: all ? Math.max(0, ...Object.values(creature.abilityDamage)) : 1,
      levels: all ? creature.negativeLevels : 0, ends: [...new Set(ending.map((i) => i.feature))], spells: true, uses: true,
    })
    before?.(w, id, night)
    nights.set(id, night)
    for (const i of own) if (!night.ends.includes(i.feature)) kept.add(i.id)
  }
  w.state.clock += 8 * 600
  w.countDown(8 * 600, () => true)
  w.removeWhere((ends, { id }) => (ends.on === 'rest' && !kept.has(id)) || ends.on === 'concentration' || (ends.on === 'clock' && ends.at <= w.state.clock), 'rested')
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
    if (night.uses) refresh(w, id, 'rest')
    if (night.spells) for (const book of Object.values(creature.spellbooks)) {
      book.prepared.forEach((p) => { p.used = false })
      book.spent = []
    }
  }
  for (const id of nights.keys()) {
    w.emit('rest', { who: id })
    after?.(w, id)
  }
  w.log({ type: 'rested', who: [...creatures] })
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
