// The two rows of the action bar. The lower one is fixed: the same thing at the same place, for every class. The upper one is the player's, on pages, and begins with groups that fill themselves.
// Everything follows from what a skill does. Nobody keeps a list, and nothing has to be marked. Recipe: docs/cookbook/change-the-action-bar.md.
import { isHarmful, type Action, type Content, type GameState } from '@fukuro/rules'
import { z } from 'zod'
import { BarSchema, bundle, everything, front, isGroup, MOST, PLACES, readBar, type Bar, type SkillGroup, type What } from './bar.ts'
import { helpsSkillsAlone, isBlessing, keyOf, STAND_UP, type Ability, type Shortcut } from './kit.ts'

export const blank = (): Bar => Array<null>(PLACES).fill(null)
/** The same skill, whatever level it is cast at. */
export const idOf = (s: Shortcut): string => (s.kind === 'spell' ? `spell ${s.book} ${s.spell}` : keyOf(s))
const same = (a: Shortcut, b: Shortcut): boolean => idOf(a) === idOf(b)
const actionOf = (s: Shortcut, content: Content): Action | null => {
  const id = s.kind === 'spell' ? s.spell : s.kind === 'action' ? s.action : (s.kind === 'potion' || s.kind === 'device') && content.has(s.base) ? content.item(s.base).use : undefined
  return id !== undefined && content.has(id) ? content.action(id) : null
}

// ---- the lower row ----

/** What each place of the lower row is for. `switch`: from there on everything is switched on and off. */
export const ROLES: readonly { id: string; name: string; switch?: true }[] = [
  { id: 'strike', name: 'Attack' }, { id: 'near', name: 'Charge, or attack cantrips' }, { id: 'other', name: 'Other attacks and maneuvers' }, { id: 'aid', name: 'Help somebody' },
  { id: 'own-1', name: 'Of the class' }, { id: 'own-2', name: 'Of the class' }, { id: 'blessings', name: 'Little blessings' }, { id: 'turn', name: 'The turn itself' },
  { id: 'guard', name: 'Guards you', switch: true }, { id: 'press', name: 'How you strike and cast', switch: true }, { id: 'mode', name: 'Of the class', switch: true }, { id: 'lasting', name: 'What lasts', switch: true },
]
const OWN = 2
export const BLESSINGS = 6
/** From here on every place of the lower row is switched on and off. */
export const SWITCHES = 8
const worn = new WeakMap<Content, Set<string>>()
/** What only things that are worn or held bring. It comes and goes with them, so it has no fixed place. Switches keep theirs. */
function ofThings(content: Content): Set<string> {
  const known = worn.get(content)
  if (known) return known
  const [things, others] = [new Set<string>(), new Set<string>()]
  for (const { kind, actions } of content.ofKind('feature')) for (const id of actions) (kind === 'item-property' ? things : others).add(id)
  const found = new Set([...things].filter((id) => !others.has(id) && !content.action(id).toggle))
  worn.set(content, found)
  return found
}
/** Does it lie in the lower row? Then nothing puts it into the upper one by itself. The player can. */
export const below = (s: Shortcut, content: Content): boolean => (s.kind === 'spell' ? s.level === 0 : s.kind === 'action' ? !ofThings(content).has(s.action) : s.kind !== 'potion' && s.kind !== 'device')
/** They rather cast than strike: most of their levels bring the slowest base attack. */
export function strikesSlowly(state: GameState, content: Content, id: string): boolean {
  const levels = state.creatures[id]?.progressions ?? []
  const all = levels.reduce((n, p) => n + p.level, 0)
  return levels.filter((p) => content.progression(p.id).bab === 'half').reduce((n, p) => n + p.level, 0) * 2 > all
}
const rises = (value: number | string): boolean => (typeof value === 'number' ? value > 0 : !value.trim().startsWith('-'))
function switchOf(ability: Ability, content: Content): 'guard' | 'press' | 'mode' | 'lasting' {
  if (ability.shortcut.kind === 'order') return 'press'
  const action = actionOf(ability.shortcut, content)
  if (!action?.toggle) return 'lasting'
  const { modifiers, attacksAs, rules, on } = content.feature(action.toggle)
  if (action.uses !== undefined) return 'mode'
  if (modifiers.some((m) => m.stat === 'ac' && rises(m.value))) return 'guard'
  if (attacksAs !== undefined || on['attacks.assembling'] !== undefined || rules.some((r) => r.rule === 'comes-within' || r.rule === 'attacks-fully') || modifiers.some((m) => /^(attack|damage|cmb)\b/.test(m.stat))) return 'press'
  return modifiers.length > 0 ? 'mode' : 'lasting'
}
/** The lower row, place by place. `turns`: time goes by in turns, so that nobody casts everything at once. `slow`: see strikesSlowly. */
export function lower(kit: readonly Ability[], content: Content, { turns, slow }: { turns: boolean; slow: boolean }): Shortcut[][] {
  const mine = kit.filter((a) => below(a.shortcut, content))
  const attacks = mine.filter((a) => a.group === 'attack')
  const charge = mine.filter((a) => a.shortcut.kind === 'charge')
  const small = mine.filter((a) => a.shortcut.kind === 'spell').filter((a, i, all) => all.findIndex((b) => b.action === a.action) === i)
  const zaps = small.filter((a) => isHarmful(content.action(a.action!)))
  const blessings = small.filter((a) => isBlessing(a, content))
  const forWords = blessings.filter((a) => helpsSkillsAlone(content.action(a.action!), content))
  const buffs = [...blessings.filter((a) => !forWords.includes(a)), ...forWords]
  const deeds = mine.filter((a) => a.group === 'ability' && a.shortcut.kind === 'action')
  const all = turns ? [] : mine.filter((a) => a.shortcut.kind === 'order' && a.shortcut.order === 'little-blessings')
  /** Only there because of what has just happened, such as a net or a fall. */
  const sudden = (a: Ability) => a.origin == null && content.action(a.action!).uses === undefined
  const urgent = deeds.filter((a) => a.origin === 'condition' || (sudden(a) && content.action(a.action!).target.kind === 'self'))
  const aids = [...deeds.filter((a) => content.action(a.action!).aid !== undefined || (sudden(a) && !urgent.includes(a) && content.action(a.action!).target.kind === 'creature')), ...small.filter((a) => !zaps.includes(a) && !buffs.includes(a) && helpsTheFallen(content.action(a.action!)))]
  // What costs from the same store shares a place, such as both ways to channel. A blow that costs nothing is a feat and comes after what the class brings.
  const own: Ability[][] = []
  const feats: Ability[] = []
  for (const a of deeds) {
    if (urgent.includes(a) || aids.includes(a)) continue
    const { uses, target } = content.action(a.action!)
    const pile = uses === undefined ? undefined : own.find((it) => content.action(it[0]!.action!).uses === uses)
    if (pile) pile.push(a)
    else if (uses === undefined && target.range === 'weapon') feats.push(a)
    else own.push([a])
  }
  while (own.length < OWN && feats.length > 0) own.push([feats.shift()!])
  if (own.length > OWN) own.push(own.splice(OWN - 1).flat())
  while (own.length < OWN) own.push([])
  const casts = slow && zaps.length > 0
  const switches = mine.filter((a) => a.group === 'stance')
  const flips = (role: ReturnType<typeof switchOf>) => switches.filter((a) => switchOf(a, content) === role)
  const [press, mode, lasting] = [flips('press'), flips('mode'), flips('lasting')]
  // What changes the numbers of every blow comes first. The others get a place of their own while one of the next two is free, because a switch is pressed often and a group takes two presses.
  const counts = (a: Ability) => { const toggle = actionOf(a.shortcut, content)?.toggle; return Number(toggle !== undefined && content.feature(toggle).modifiers.length > 0) }
  press.sort((a, b) => counts(b) - counts(a))
  for (const free of [mode, lasting]) if (free.length === 0 && press.length > 1) free.push(press.splice(1, 1)[0]!)
  const rest = small.filter((a) => ![...zaps, ...buffs, ...aids].includes(a))
  const places: Ability[][] = [
    attacks.slice(0, 1), casts ? zaps : charge, [...attacks.slice(1), ...feats, ...(casts ? charge : zaps), ...mine.filter((a) => ['trip', 'disarm', 'bull-rush'].includes(a.shortcut.kind))], aids,
    ...own, [...all, ...buffs, ...rest], [...urgent, ...mine.filter((a) => a.group === 'tactic' || a.shortcut.kind === 'withdraw')],
    flips('guard'), press, mode, lasting,
  ]
  return places.map((it) => it.map((a) => a.shortcut))
}

// ---- on the ground ----

/** What each place is for while somebody lies on the ground. The turn itself stays where it always is. */
export const GROUND_ROLES: readonly { id: string; name: string }[] = [
  { id: 'stand-up', name: 'Stand up' }, { id: 'crawl', name: 'Crawl' }, { id: 'strike', name: 'Attack from the ground' }, { id: 'other', name: 'Other attacks' },
  { id: 'harm', name: 'Spells that harm' }, { id: 'help', name: 'Spells that help' }, { id: 'own', name: 'Of the class, and things' }, { id: 'turn', name: 'The turn itself' }, { id: 'switches', name: 'Switched on and off' },
]
const notLying = (a: Ability): boolean => a.problem !== null && /prone/.test(a.problem)
/** The one row there is while somebody lies on the ground: getting up first, then what can be done from down there. What needs feet is left out. */
export function ground(kit: readonly Ability[], content: Content, how: { slow: boolean }): Shortcut[][] {
  const known = new Map(kit.map((a) => [a.key, a]))
  const feet = (s: Shortcut) => s.kind === 'charge' || s.kind === 'withdraw'
  const [strike, near, other, aid, own, more, small, turn, ...switches] = lower(kit, content, { turns: true, ...how }).map((it) => it.filter((s) => !feet(s))) as [Shortcut[], Shortcut[], Shortcut[], Shortcut[], Shortcut[], Shortcut[], Shortcut[], Shortcut[], ...Shortcut[][]]
  // A bow is of no use down there: the first weapon that works comes first.
  const attacks = [...strike, ...other.filter((s) => s.kind === 'attack')].sort((a, b) => Number(notLying(known.get(keyOf(a))!)) - Number(notLying(known.get(keyOf(b))!)))
  const spells = upper(kit, content).filter((a) => a.shortcut.kind === 'spell').map((a) => castable(a.shortcut, kit)).filter((s) => known.get(keyOf(s))?.left !== 0)
  const harmful = (s: Shortcut) => { const action = actionOf(s, content); return action !== null && (isHarmful(action) || action.pours !== undefined) }
  const things = kit.filter((a) => a.shortcut.kind === 'potion' || a.shortcut.kind === 'device' || (a.shortcut.kind === 'action' && !below(a.shortcut, content))).map((a) => a.shortcut)
  const heals = (s: Shortcut) => Number(actionOf(s, content)?.heal === undefined)
  const places: Shortcut[][] = [
    [STAND_UP], [{ kind: 'crawl' }], attacks.slice(0, 1), [...attacks.slice(1), ...other.filter((s) => s.kind !== 'attack' && s.kind !== 'spell')],
    [...[...near, ...other].filter((s) => s.kind === 'spell'), ...spells.filter(harmful)], [...spells.filter((s) => !harmful(s)).sort((a, b) => heals(a) - heals(b)), ...small, ...aid.filter((s) => s.kind === 'spell')],
    [...own, ...more, ...aid.filter((s) => s.kind !== 'spell'), ...things], turn, switches.flat(),
  ]
  // A group holds twelve. Everything else is in the book.
  return Array.from({ length: PLACES }, (_, n) => (places[n] ?? []).slice(0, MOST))
}

const helpsTheFallen = (action: Action): boolean => action.heal !== undefined || action.tags.includes('only-dying')

// ---- families: groups that fill themselves ----

export interface Family { id: string; name: string; glyph: string | null }
interface Theme extends Family { has(a: Ability, action: Action | null): boolean }
const area = ({ target }: Action): boolean => target.kind === 'burst' || target.kind === 'cone' || target.kind === 'line'
const hurts = ({ target, damage, attack, shots, save }: Action): boolean => damage.length > 0 || attack !== undefined || shots !== undefined || (target.who === 'enemies' && save === undefined)
const magic = (a: Ability): boolean => a.shortcut.kind === 'spell'
const harms = (a: Ability, it: Action | null): it is Action => magic(a) && it !== null && it.pours === undefined && isHarmful(it)
const blesses = (a: Ability, it: Action | null): it is Action => magic(a) && it !== null && it.pours === undefined && !isHarmful(it) && !it.heal && (it.apply.length > 0 || it.target.who === 'allies' || it.target.kind === 'self' || (it.target.kind === 'burst' && it.target.range === 0))
/** Everybody lies in the first one that has them. The order is also that of the bar. */
const THEMES: readonly Theme[] = [
  { id: 'many', name: 'Hurts many', glyph: 'flame', has: (a, it) => harms(a, it) && hurts(it) && area(it) },
  { id: 'one', name: 'Hurts one', glyph: 'ray', has: (a, it) => harms(a, it) && hurts(it) },
  { id: 'ground', name: 'Ground that holds them', glyph: 'web', has: (a, it) => magic(a) && it?.pours !== undefined },
  { id: 'hold', name: 'Takes their turn', glyph: 'spiral', has: (a, it) => harms(a, it) },
  { id: 'heal', name: 'Healing', glyph: 'heal', has: (a, it) => magic(a) && it?.heal !== undefined },
  { id: 'all', name: 'Blessings for all', glyph: 'bless', has: (a, it) => blesses(a, it) && (it.target.kind === 'burst' || it.target.kind === 'creatures') },
  { id: 'each', name: 'Blessings for one', glyph: 'ward', has: (a, it) => blesses(a, it) },
  { id: 'use', name: 'Useful spells', glyph: 'eye', has: (a) => magic(a) },
  { id: 'potion', name: 'Potions', glyph: 'potion', has: (a) => a.shortcut.kind === 'potion' },
  { id: 'device', name: 'Scrolls and wands', glyph: 'scroll', has: (a) => a.shortcut.kind === 'device' },
  { id: 'worn', name: 'What you wear', glyph: 'belt', has: (a) => a.shortcut.kind === 'action' },
]
const themeOf = (a: Ability, content: Content): Theme => { const action = actionOf(a.shortcut, content); return THEMES.find((t) => t.has(a, action))! }

interface Variants { name: string; of: string[] }
const variants = new WeakMap<Content, Map<string, Variants>>()
/** The words of a name that say something. */
export const wordsOf = (name: string): string[] => name.split(/[\s,:]+/).filter((w) => w.length > 2 && !/^(of|the|and|for)$/i.test(w))
/** What it does, without how much and how far. Two spells of one form that share a word in their names are variants of each other. */
const formOf = ({ target, save, damage, heal, apply, pours, zone, attack, shots, handler, params, tags, toggle, spell }: Action): string =>
  JSON.stringify([target.kind, target.only, target.except, save && [save.type, save.effect, save.harmless], damage.map((d) => d.type), heal !== undefined, apply.map((a) => a.feature), pours, zone?.feature, attack, shots !== undefined, handler, params, [...tags].sort(), toggle, spell?.school])
/** Which spells are variants of one, by the id of each. */
function variantsOf(content: Content): Map<string, Variants> {
  const known = variants.get(content)
  if (known) return known
  const piles = new Map<string, Variants[]>()
  for (const action of content.ofKind('action').filter((a) => a.spell !== undefined).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const form = formOf(action)
    const some = piles.get(form) ?? []
    piles.set(form, some)
    const common = (it: Variants) => wordsOf(it.name).filter((w) => wordsOf(action.name).includes(w))
    const pile = some.find((it) => common(it).length > 0)
    if (pile) [pile.name, pile.of] = [common(pile).join(' '), [...pile.of, action.id]]
    else some.push({ name: action.name, of: [action.id] })
  }
  const found = new Map([...piles.values()].flat().filter((it) => it.of.length > 1).flatMap((it) => it.of.map((id): [string, Variants] => [id, it])))
  variants.set(content, found)
  return found
}
/** `=` and a spell: its variants. Without: a theme. */
const isVariants = (family: string): boolean => family.startsWith('=')
export function family(id: string, content: Content): Family | null {
  if (!isVariants(id)) return THEMES.find((t) => t.id === id) ?? null
  const it = variantsOf(content).get(id.slice(1))
  return it ? { id, name: it.name, glyph: content.action(id.slice(1)).glyph ?? null } : null
}
const variantsWith = (s: Shortcut, content: Content): Variants | undefined => (s.kind === 'spell' ? variantsOf(content).get(s.spell) : undefined)
const levelOf = (s: Shortcut): number => (s.kind === 'spell' ? s.level : 0)
/** What can lie in the upper row, each spell once, at its lowest level. */
export function upper(kit: readonly Ability[], content: Content): Ability[] {
  const lowest = new Map<string, Ability>()
  for (const a of kit) if (!below(a.shortcut, content)) { const id = idOf(a.shortcut); const was = lowest.get(id); if (!was || levelOf(a.shortcut) < levelOf(was.shortcut)) lowest.set(id, a) }
  return [...lowest.values()]
}
/** What may fail, such as a scroll that is too difficult, lies in the row only if the player puts it there. */
const reliable = (a: Ability): boolean => (a.chance ?? 100) >= 100
/** Who belongs to a family. `taken`: spells whose variants have a group of their own. A theme leaves them out, so that nothing lies in two groups. */
export function membersOf(id: string, kit: readonly Ability[], content: Content, taken: ReadonlySet<Variants> = new Set()): Ability[] {
  const mine = isVariants(id) ? variantsOf(content).get(id.slice(1)) : undefined
  return upper(kit, content).filter(reliable).filter((a) => { const own = variantsWith(a.shortcut, content); return isVariants(id) ? own !== undefined && own === mine : !(own && taken.has(own)) && themeOf(a, content).id === id }).sort((a, b) => levelOf(a.shortcut) - levelOf(b.shortcut))
}
/** The families this one could use. Variants need two of a kind, a theme begins with the first in it. */
export function familiesOf(kit: readonly Ability[], content: Content): Family[] {
  const piles = new Set(upper(kit, content).map((a) => variantsWith(a.shortcut, content)).filter((v) => v !== undefined))
  return [...[...piles].map((v) => family(`=${v.of[0]!}`, content)!).filter((f) => membersOf(f.id, kit, content).length > 1), ...THEMES.filter((t) => membersOf(t.id, kit, content).length > 0).map(({ id, name, glyph }) => ({ id, name, glyph }))]
}
/** The spells whose variants lie together somewhere on these pages. */
export const takenOn = (pages: readonly Page[], content: Content): Set<Variants> => new Set(pages.flatMap((p) => p.slots.flatMap((it) => (isGroup(it) && it.family && isVariants(it.family) ? [variantsOf(content).get(it.family.slice(1))].filter((v) => v !== undefined) : []))))
/** What is in a group now that fills itself. The order the player gave it stays, and new ones come last. With nobody left it stays as it was, and says so. */
export function resolve(what: What | null, kit: readonly Ability[], content: Content, taken: ReadonlySet<Variants> = new Set()): What | null {
  if (!isGroup(what) || what.family === undefined) return what
  const now = membersOf(what.family, kit, content, taken).map((a) => a.shortcut)
  if (now.length === 0) return what
  const of = [...what.of.filter((s) => now.some((o) => same(o, s))), ...now.filter((s) => !what.of.some((o) => same(o, s)))].slice(0, MOST)
  return { ...what, of, last: Math.max(0, of.findIndex((s) => same(s, front(what)!))) }
}
/** A group that fills itself, as it is now. Null: there is nothing for it. */
export function familyGroup(id: string, kit: readonly Ability[], content: Content, taken: ReadonlySet<Variants> = new Set()): SkillGroup | null {
  const of = membersOf(id, kit, content, taken).slice(0, MOST).map((a) => a.shortcut)
  return of.length > 0 ? { kind: 'group', of, last: 0, family: id } : null
}
/** The name of a group that fills itself. Null: the player has made it, or it is no group. */
export const titleOf = (what: What | null | undefined, content: Content): string | null => (isGroup(what) && what.family !== undefined ? family(what.family, content)?.name ?? null : null)

// ---- pages ----

/** `mark`: it comes up by itself when a fight begins, or when it is over. */
export interface Page { slots: Bar; mark?: 'fight' | 'road' | undefined }
const PageSchema = z.strictObject({ slots: BarSchema, mark: z.enum(['fight', 'road']).optional() })
const page = (its: readonly What[]): Page => ({ slots: [...its, ...blank()].slice(0, PLACES) })
/** Every place is a group. Variants of one spell get their own as long as there is room, those with the most first. Everything else goes into its theme. */
export function freshPages(kit: readonly Ability[], content: Content): Page[] {
  const all = familiesOf(kit, content)
  const themes = all.filter((f) => !isVariants(f.id))
  const own = all.filter((f) => isVariants(f.id)).sort((a, b) => membersOf(b.id, kit, content).length - membersOf(a.id, kit, content).length).slice(0, Math.max(0, PLACES - themes.length))
  const taken = new Set(own.map((f) => variantsOf(content).get(f.id.slice(1))!))
  const groups = [...own, ...themes].map((f) => familyGroup(f.id, kit, content, taken)).filter((g) => g !== null)
  const lies = new Set(groups.flatMap((g) => g.of.map(idOf)))
  const byId = new Map(upper(kit, content).filter(reliable).map((a) => [idOf(a.shortcut), a]))
  // More than a group can hold: the rest follows one by one.
  const its: What[] = [...groups, ...[...byId.values()].filter((a) => !lies.has(idOf(a.shortcut))).map((a) => a.shortcut)]
  const rank = (it: What) => THEMES.indexOf(themeOf(byId.get(idOf(everything(it)[0]!))!, content))
  its.sort((a, b) => rank(a) - rank(b))
  const pages: Page[] = []
  for (let n = 0; n === 0 || n < its.length; n += PLACES) pages.push(page(its.slice(n, n + PLACES)))
  return pages
}
/** Something new: into a group that takes it anyway. The first of its theme begins that group on a free place. Nothing that lies there moves. */
export function takeIn(pages: Page[], ability: Ability, kit: readonly Ability[], content: Content): Page[] {
  const { shortcut } = ability
  if (below(shortcut, content) || !reliable(ability)) return pages
  const taken = takenOn(pages, content)
  if (pages.some((p) => p.slots.some((it) => everything(resolve(it, kit, content, taken)).some((s) => same(s, shortcut))))) return pages
  const theme = themeOf(ability, content).id
  const first = membersOf(theme, kit, content, taken).length === 1
  // The others of its theme are not on the bar, or lie there one by one. The player wanted it so. Things that come and go do not fill it up again.
  if (!first && shortcut.kind !== 'spell') return pages
  const what: What = (first && familyGroup(theme, kit, content, taken)) || shortcut
  const n = pages.findIndex((p) => p.slots.includes(null))
  if (n < 0) return [...pages, page([what])]
  const free = pages[n]!.slots.indexOf(null)
  return pages.map((p, i) => (i === n ? { ...p, slots: p.slots.map((it, j) => (j === free ? what : it)) } : p))
}
/** The name of a page is what most of it is. Nobody types it. */
export function nameOfPage({ slots }: Page, kit: readonly Ability[], content: Content): string {
  const byId = new Map(kit.map((a) => [idOf(a.shortcut), a]))
  const themes = slots.flatMap((it) => {
    const known = everything(it).map((s) => byId.get(idOf(s))).find(Boolean)
    // What also lies in the lower row has no theme: the player has put it here.
    return known ? [below(known.shortcut, content) ? 'Your own' : themeOf(known, content).name] : []
  })
  if (themes.length === 0) return 'Empty'
  const many = (name: string) => themes.filter((t) => t === name).length
  const each = [...new Set(themes)].sort((a, b) => many(b) - many(a))
  return each.length > 3 ? 'A bit of everything' : each[0]!
}

// ---- what a group shows ----

/** Catches whoever stands there, friends as well. */
const reckless = (action: Action | null): boolean => action !== null && isHarmful(action) && area(action) && action.target.who !== 'enemies'
const byKey = (kit: readonly Ability[]) => new Map(kit.map((a) => [a.key, a]))
/** The same spell with a slot that is still there: its own level first, then the next higher one. */
function castable(s: Shortcut, kit: readonly Ability[]): Shortcut {
  if (s.kind !== 'spell' || (byKey(kit).get(keyOf(s))?.left ?? 0) !== 0) return s
  const own = byKey(kit).get(keyOf(s))
  if (own && own.left === null) return s
  const more = kit.filter((a) => a.shortcut.kind === 'spell' && same(a.shortcut, s) && a.left !== 0).sort((a, b) => levelOf(a.shortcut) - levelOf(b.shortcut))[0]
  return more?.shortcut ?? s
}
/** What the group has in its places: each spell with a slot that is still there. */
export const atHand = (what: What, kit: readonly Ability[]): Shortcut[] => everything(what).map((s) => (isGroup(what) && what.family !== undefined ? castable(s, kit) : s))
const spent = (s: Shortcut, kit: readonly Ability[]): boolean => { const some = kit.filter((a) => same(a.shortcut, s)); return some.length > 0 && some.every((a) => a.left === 0) }
export interface Shown { front: Shortcut; /** The player chose this one. It is used up, and `front` only stands in until it is back. */ wanted: Shortcut | null }
/** A place shows what the player chose. Only variants of one spell stand in for each other, and never one that catches friends for one that spares them. */
export function shows(what: What, kit: readonly Ability[], content: Content): Shown {
  const chosen = front(what)!
  if (!isGroup(what)) return { front: chosen, wanted: null }
  const now = atHand(what, kit)[what.last]!
  if (keyOf(now) !== keyOf(chosen)) return { front: now, wanted: chosen }
  const kin = variantsWith(chosen, content)
  if (!kin || !spent(chosen, kit)) return { front: chosen, wanted: null }
  const level = levelOf(chosen)
  const others = what.of.filter((s) => !same(s, chosen) && variantsWith(s, content) === kin && !spent(s, kit) && kit.some((a) => same(a.shortcut, s)) && (reckless(actionOf(chosen, content)) || !reckless(actionOf(s, content))))
  // The closest below, and only then the closest above.
  others.sort((a, b) => Number(levelOf(a) > level) - Number(levelOf(b) > level) || Math.abs(levelOf(a) - level) - Math.abs(levelOf(b) - level))
  return others[0] ? { front: castable(others[0], kit), wanted: chosen } : { front: chosen, wanted: null }
}
/** Remembers what was used, so that it lies in front next time. If the chosen one is used up, everything else only stands in, and nothing changes. The same row, if nothing does. */
export function used(bar: Bar, what: Shortcut, kit: readonly Ability[]): Bar {
  let changed = false
  const next = bar.map((it) => {
    if (!isGroup(it)) return it
    const last = it.of.findIndex((s) => same(s, what))
    if (last < 0 || last === it.last || spent(front(it)!, kit)) return it
    changed = true
    return { ...it, last }
  })
  return changed ? next : bar
}
/** Chosen by hand: this one lies in front, used up or not. */
export const choose = (bar: Bar, slot: number, i: number): Bar => bar.map((it, n) => (n === slot && isGroup(it) && it.of[i] ? { ...it, last: i } : it))

// ---- keeping them ----

/** What is kept of one hero. `pages`: null as long as the player has changed nothing. `known`: what has found its place already, so that nothing comes back that was taken off; null: everything they have now. `fronts`: what the groups of the lower row were used for. */
export interface HeroBars { pages: Page[] | null; known: string[] | null; fronts: Record<string, string> }
const HeroBarsSchema = z.strictObject({ pages: z.array(PageSchema).min(1).nullable(), known: z.array(z.string()).nullable(), fronts: z.record(z.string(), z.string()) })
export const noBars = (): HeroBars => ({ pages: null, known: [], fronts: {} })
/** A single row from before there were two: what lies in the lower one now goes, the rest becomes the first page. With nothing left the hero begins anew. */
function fromOne(bar: Bar, content: Content): HeroBars {
  const slots = bar.map((it) => { const of = everything(it).filter((s) => !below(s, content)); return of.length === 0 ? null : bundle(of, front(it)) })
  return slots.some(Boolean) ? { pages: [{ slots }], known: null, fronts: {} } : noBars()
}
/** The bars of several people, as they were kept, also from before there were two rows. What cannot be read is left out. */
export function readBars(raw: unknown, content: Content): Record<string, HeroBars> {
  if (typeof raw !== 'object' || raw === null) return {}
  return Object.fromEntries(Object.entries(raw).flatMap(([id, it]) => {
    const now = HeroBarsSchema.safeParse(it)
    if (now.success) return [[id, now.data as HeroBars]]
    const one = readBar(it)
    return one ? [[id, fromOne(one, content)]] : []
  }))
}
/** A lower place as one thing. Of two that were used last, it remembers one for real time and one for turns where that makes a difference. */
export const frontKey = (slot: number, turns: boolean, lying = false): string => (lying ? `ground ${slot}` : slot === BLESSINGS ? `${slot} ${turns ? 'turns' : 'time'}` : String(slot))
/** The lower row as it lies there, with what was used last in front. */
export const lowerBar = (places: readonly Shortcut[][], fronts: Record<string, string>, turns: boolean, lying = false): Bar => places.map((of, slot) => {
  const last = fronts[frontKey(slot, turns, lying)]
  return bundle(of, of.find((s) => keyOf(s) === last) ?? null)
})
