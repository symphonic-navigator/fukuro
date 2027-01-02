// A level as somebody is still choosing it. Nothing here touches the game: it goes there as one command, when everything is said.
import { assembleProgression, ABILITIES, asksOf, bareId, excess, featureOptions, fitOf, heroClasses, highestSlot, isClassSkill, isOpen, lastingPicks, levelPreview, levelProblem, listOf, look, mainWeapon, openPicks, outlook, preparable, profile, progressOf, skillRanks, spellbooks, spellLevelIn, splitChoice, swappable, readableIn, type Ability, type Content, type CreatureState, type Favor, type FeatureOption, type GameState, type LevelUp, type OpenPicks, type Progress } from '@fukuro/rules'

/** Where a feature is picked: as a feat, or for a choice of a class. */
export type Shelf = 'feat' | { progression: string; choice: string }
export const ABILITY_SHORT: Record<Ability, string> = { str: 'Str', dex: 'Dex', con: 'Con', int: 'Int', wis: 'Wis', cha: 'Cha' }
export interface Named { value: string; label: string; /** What it means, if the content says so. */ text?: string }

/** What has to be named for a feature, such as the weapon of a weapon feat. Null: nothing. */
export function optionsAfter(content: Content, feature: string): Named[] | null {
  const { tags } = content.feature(feature)
  const asks = asksOf(content, content.feature(feature))
  if (asks) return Object.entries(asks).map(([value, { name, text }]) => ({ value, label: name, ...(text === undefined ? {} : { text }) }))
  if (tags.includes('needs-weapon')) return content.ofKind('item').filter((i) => i.weapon && i.weapon.kind === undefined).map((i) => ({ value: i.id, label: i.name })).sort((a, b) => (a.label < b.label ? -1 : 1))
  if (tags.includes('needs-school')) return content.ofKind('school').filter((it) => it.special).map((it) => ({ value: bareId(it.id), label: it.name }))
  if (tags.includes('needs-skill')) return content.ofKind('skill').map((s) => ({ value: s.id, label: s.name })).sort((a, b) => (a.label < b.label ? -1 : 1))
  return null
}

// ---- changing the plan ----

/** Takes a class, or lets go of it. Everything else hangs on the class, so it starts anew. */
export const withClass = (up: LevelUp, into: string): LevelUp => (up.into === into ? {} : { into })
export function withArchetype({ archetypes = [], ...up }: LevelUp, id: string): LevelUp {
  const list = archetypes.includes(id) ? archetypes.filter((a) => a !== id) : [...archetypes, id]
  return list.length > 0 ? { ...up, archetypes: list } : up
}
/** What the level brings for a favored class, or back. */
export const withFavor = ({ favored, ...up }: LevelUp, what: Favor): LevelUp => (favored === what ? up : { ...up, favored: what })
/** What the level before has brought for a favored class. Null: nothing yet, or it is none. */
export function favorBefore({ favored }: CreatureState, cls: string): Favor | null {
  const it = favored?.[cls]
  if (!it || it.hp + it.skills === 0) return null
  return it.last ?? (it.skills > it.hp ? 'skill' : 'hp')
}
export const picksOf = (up: LevelUp, shelf: Shelf): string[] => (shelf === 'feat' ? up.feats : up.choices?.[shelf.progression]?.[shelf.choice]) ?? []
function put(up: LevelUp, shelf: Shelf, list: string[]): LevelUp {
  if (shelf === 'feat') {
    const { feats: _, ...rest } = up
    return list.length > 0 ? { ...rest, feats: list } : rest
  }
  const { choices = {}, ...rest } = up
  const { [shelf.choice]: _, ...others } = choices[shelf.progression] ?? {}
  const mine = list.length > 0 ? { ...others, [shelf.choice]: list } : others
  const { [shelf.progression]: __, ...all } = choices
  const next = Object.keys(mine).length > 0 ? { ...all, [shelf.progression]: mine } : all
  return Object.keys(next).length > 0 ? { ...rest, choices: next } : rest
}
/** The features that this one stands on. */
const needs = (content: Content, pick: string): string[] => content.feature(splitChoice(pick)[0]).prerequisites.flatMap((it) => ('feature' in it ? [it.feature] : []))
export interface HowToPick { /** What opens the way to it is picked along with it. */ way?: string[] | undefined; /** What a feature is for if there is a choice, such as the weapon in the hand. */ prefer?: readonly string[] }
/** Picks a feature or puts it back. Where there is no room left it takes the place of the oldest one that no other pick stands on. */
export function togglePick(up: LevelUp, shelf: Shelf, feature: string, room: number, content: Content, { way = [feature], prefer = [] }: HowToPick = {}): LevelUp {
  const list = picksOf(up, shelf)
  const has = (f: string) => list.some((it) => splitChoice(it)[0] === f)
  if (has(feature)) return put(up, shelf, list.filter((f) => splitChoice(f)[0] !== feature))
  const fresh = way.filter((f) => !has(f)).map((f) => {
    const options = optionsAfter(content, f)
    const what = options?.find((o) => prefer.includes(o.value)) ?? options?.[0]
    return what ? `${f}:${what.value}` : f
  })
  const mine = [up.feats ?? [], ...Object.values(up.choices ?? {}).flatMap((picks) => Object.values(picks))]
  const others = mine.filter((it) => it !== list).flat()
  let old = list
  while (old.length + fresh.length > room) {
    const stood = new Set([...others, ...old, ...fresh].flatMap((f) => needs(content, f)))
    const spare = old.find((f) => !stood.has(splitChoice(f)[0]))
    if (spare === undefined) return up
    old = old.filter((f) => f !== spare)
  }
  return put(up, shelf, [...old, ...fresh])
}
export const nameFor = (up: LevelUp, shelf: Shelf, feature: string, what: string): LevelUp => put(up, shelf, picksOf(up, shelf).map((f) => (splitChoice(f)[0] === feature ? `${feature}:${what}` : f)))
/** Takes a pick or puts it back, and the feature is not enough to say which: "favored enemy" can be there twice, for two kinds. Where there is only one place it changes hands. */
export function togglePickFor(up: LevelUp, shelf: Shelf, pick: string, room: number, content: Content): LevelUp {
  const list = picksOf(up, shelf)
  const next = list.includes(pick) ? list.filter((it) => it !== pick) : [...(room === 1 ? [] : list), pick]
  const out = list.filter((it) => !next.includes(it)).map(splitChoice)
  const stands = (it: string) => { const [feature, what] = splitChoice(it); return content.feature(feature).prerequisites.some((p) => 'feature' in p && p.same && out.some(([f, w]) => f === p.feature && w === what)) }
  // What stood on exactly this goes with it, such as more against the same enemy.
  const keep = (all: string[]) => all.filter((it) => !stands(it))
  let plan = put(up, shelf, next)
  if (plan.feats) plan = put(plan, 'feat', keep(plan.feats))
  for (const [progression, choices] of Object.entries(plan.choices ?? {})) for (const [choice, picks] of Object.entries(choices)) plan = put(plan, { progression, choice }, keep(picks))
  return plan
}
export function addRank({ skills = {}, ...up }: LevelUp, skill: string, by: number): LevelUp {
  const { [skill]: had = 0, ...rest } = skills
  const next = had + by > 0 ? { ...rest, [skill]: had + by } : rest
  return Object.keys(next).length > 0 ? { ...up, skills: next } : up
}
export function addRaise({ raise = [], ...up }: LevelUp, ability: Ability, by: 1 | -1): LevelUp {
  const at = raise.lastIndexOf(ability)
  const next = by > 0 ? [...raise, ability] : raise.filter((_, i) => i !== at)
  return next.length > 0 ? { ...up, raise: next } : up
}
export function addSpell({ spells = {}, ...up }: LevelUp, { book, kind, level }: { book: string; kind: 'known' | 'prepared'; level: number }, spell: string, by: 1 | -1): LevelUp {
  const { [book]: mine = {}, ...others } = spells
  const known = [...(mine.known ?? [])]
  const prepared = [...(mine.prepared ?? [])]
  if (kind === 'known') by > 0 ? known.push(spell) : known.splice(known.indexOf(spell), 1)
  else by > 0 ? prepared.push({ spell, level }) : prepared.splice(prepared.findIndex((p) => p.spell === spell && p.level === level), 1)
  const next = { ...(known.length > 0 ? { known } : {}), ...(mine.dropped ? { dropped: mine.dropped } : {}), ...(prepared.length > 0 ? { prepared } : {}) }
  const all = Object.keys(next).length > 0 ? { ...others, [book]: next } : others
  return Object.keys(all).length > 0 ? { ...up, spells: all } : up
}

/** Gives up a known spell for another of the same level, or keeps it after all. What was learned in the place of the one before goes with it. */
export function swapSpell(up: LevelUp, { spells: groups }: Pick<LevelSheet, 'spells'>, book: string, spell: string): LevelUp {
  let next = up
  const before = groups.find((it) => it.book === book && it.swap?.given)
  const last = before && (up.spells?.[book]?.known ?? []).findLast((it) => before.rows.some((row) => row.id === it))
  if (before?.swap?.room === 0 && last) next = addSpell(next, before, last, -1)
  const { spells = {}, ...rest } = next
  const { [book]: { dropped: _, ...mine } = {}, ...others } = spells
  const kept = before?.swap?.given === spell ? mine : { ...mine, dropped: [spell] }
  const all = Object.keys(kept).length > 0 ? { ...others, [book]: kept } : others
  return Object.keys(all).length > 0 ? { ...rest, spells: all } : rest
}

// ---- what the window shows ----

export interface ClassOption { id: string; name: string; level: number; text: string; archetypes: { id: string; name: string; text: string }[] }
export interface Row { id: string; name: string; text: string; /** What there is already, and what is new. */ had: number; now: number; most: number; /** One of their class, or trained in it before. */ own?: boolean }
export interface PickGroup { shelf: Shelf; room: number; picked: string[]; options: FeatureOption[] }
/** `upTo`: spells of level 1 to `level`, for a book that is written. */
export interface SpellGroup { book: string; name: string; kind: 'known' | 'prepared'; level: number; upTo?: true; /** What holds them, if they are written down. */ holder?: string; room: number; rows: Row[]
  /** One of these can be given up with this level, for another in this group. `room`: places that are still empty. */
  swap?: { spells: { id: string; name: string }[]; given: string | null; room: number } }
export interface LevelSheet {
  progress: Progress
  /** Classes to go up in, if there is a level to take. Their own come first. */
  classes: ClassOption[]
  raises: { room: number; rows: Row[] }
  /** The class whose level brings a hit point or a skill point more. */
  favored: { name: string; picked: Favor | null } | null
  picks: PickGroup[]
  skills: { room: number; rows: Row[] }
  spells: SpellGroup[]
  /** What the plan leaves open. */
  open: OpenPicks
  numbers: { name: string; before: number; after: number }[]
  /** What they can do from now on. */
  gains: { name: string; text: string; /** With what it was chosen for. */ pick: string }[]
  /** Who goes up along with them, and what that brings. */
  along: Along[]
  problem: string | null
}
/** `from`: the level a companion has now, 0 for one that comes only now. `next`: at which level there is something to choose for it again. */
export interface Along { id: string; name: string; from: number; level: number; numbers: LevelSheet['numbers']; gains: LevelSheet['gains']; open: boolean; next: number | null }
const readNumbers = (state: GameState, content: Content, id: string) => look(state, content, (w) => {
  const weapon = profile(w, id, mainWeapon(w, id))
  const stats: [string, number][] = [
    ['Hit points', w.stat(id, 'hp').total], ['Attack', w.stat(id, 'attack', { tags: weapon.tags, weapon: weapon.ref, ability: weapon.ability, strength: weapon.strength }).total], ['Armor class', w.stat(id, 'ac').total],
    ['Fortitude', w.stat(id, 'save.fort').total], ['Reflex', w.stat(id, 'save.ref').total], ['Will', w.stat(id, 'save.will').total], ['Initiative', w.stat(id, 'initiative').total],
  ]
  return { stats, features: new Map(w.actives(id).filter((a) => a.owner === id && a.instance.source === 'build').map((a) => [a.feature.id, { name: a.feature.name, text: a.feature.text ?? '', pick: typeof a.instance.state['choice'] === 'string' ? `${a.feature.id}:${a.instance.state['choice']}` : a.feature.id }])), slots: spellbooks(w, id).flatMap((b) => b.slots.map((n, level): [string, number] => [`${content.has(b.id) ? content.progression(b.id).name : b.id} spells, level ${level}`, n]).slice(1)) }
})
/** What is another number, and what is new. */
function compare(old: ReturnType<typeof readNumbers> | null, fresh: ReturnType<typeof readNumbers>): Pick<LevelSheet, 'numbers' | 'gains'> {
  const before = new Map(old && [...old.stats, ...old.slots])
  return {
    numbers: [...fresh.stats, ...fresh.slots].map(([name, n]) => ({ name, before: before.get(name) ?? 0, after: n })).filter((n) => n.before !== n.after),
    gains: [...fresh.features].filter(([key]) => !old?.features.has(key)).map(([, f]) => f),
  }
}
/** The level at which there is something to choose for a companion the next time. Null: never again. */
export function nextChoice(state: GameState, content: Content, pet: string): number | null {
  const [entry] = state.creatures[pet]!.progressions
  return entry ? outlook(content, entry.id).find((it) => it.is === 'choice' && it.plays && it.level > entry.level)?.level ?? null : null
}
/** The companions of somebody that go up with them, or come with the new level. */
export function companionsAlong(state: GameState, after: GameState, content: Content, master: string): Along[] {
  const levelOf = (at: GameState, id: string) => at.creatures[id]?.progressions[0]?.level ?? 0
  return Object.values(after.creatures).filter((it) => it.link?.to === master && it.link.by !== undefined && !it.dead && levelOf(after, it.id) > levelOf(state, it.id)).map(({ id, name }) => ({
    id, name, from: levelOf(state, id), level: levelOf(after, id), next: nextChoice(after, content, id),
    open: look(after, content, (w) => isOpen(lastingPicks(openPicks(w, id)))),
    ...compare(state.creatures[id] ? readNumbers(state, content, id) : null, readNumbers(after, content, id)),
  }))
}
/** The same in words, for the news after a level: "Rex goes along to level 4: hit points 26, attack +5. New: Evasion." */
export function alongWords({ name, from, level, numbers, gains, open }: Along): string {
  const most = numbers.slice(0, 3).map((it) => `${it.name.toLowerCase()} ${it.name === 'Hit points' || it.name === 'Armor class' ? '' : it.after < 0 ? '−' : '+'}${Math.abs(it.after)}`)
  return `${name} ${from === 0 ? 'comes along, at' : 'goes along to'} level ${level}${most.length > 0 ? `: ${most.join(', ')}` : ''}.${from > 0 && gains.length > 0 ? ` New: ${gains.map((it) => it.name).join(', ')}.` : ''}${open ? ` There is something to choose for ${name}.` : ''}`
}
/** `slots`: also asks for spells to prepare. With a new level it does, because the level brings the slots. Between levels they are a matter of the page of the spells. */
export function levelSheet(state: GameState, content: Content, id: string, up: LevelUp, { slots = up.into !== undefined }: { slots?: boolean } = {}): LevelSheet {
  const { progress, problem, had } = look(state, content, (w) => ({ progress: progressOf(w, id), problem: levelProblem(w, id, up), had: Object.fromEntries(content.ofKind('skill').map((s) => [s.id, skillRanks(w, id, s.id)])) }))
  const creature = state.creatures[id]!
  const after = levelPreview(state, content, id, up)
  const [old, fresh] = [readNumbers(state, content, id), readNumbers(after, content, id)]
  const own = new Map(creature.progressions.map((p) => [p.id, p.level]))
  const classes = progress.ready < 1 ? [] : heroClasses(content).map((c): ClassOption => ({
    id: c.id, name: c.name, level: (own.get(c.id) ?? 0) + 1, text: c.text ?? '', archetypes: own.has(c.id) ? [] : content.ofKind('archetype').filter((a) => a.of === c.id).map((a) => ({ id: a.id, name: a.name, text: a.text ?? '' })),
  })).sort((a, b) => Number(own.has(b.id)) - Number(own.has(a.id)) || (a.name < b.name ? -1 : 1))
  return look(after, content, (w) => {
    const open = slots ? openPicks(w, id) : lastingPicks(openPicks(w, id))
    const mine = Object.keys(creature.favored ?? {})
    const favorite = mine.find((it) => it === up.into) ?? mine[0]
    const level = progress.level + (up.into ? 1 : 0)
    const shelves: Shelf[] = [...open.choices.map(({ progression, choice }): Shelf => ({ progression, choice })), ...Object.entries(up.choices ?? {}).flatMap(([progression, picks]) => Object.keys(picks).filter((choice) => !open.choices.some((c) => c.progression === progression && c.choice === choice)).map((choice): Shelf => ({ progression, choice })))]
    // In the order of the class, whatever is filled already: a power comes after the blood it runs in.
    const order = w.creature(id).progressions.flatMap((entry) => Object.keys(assembleProgression(w, id, entry).choices).map((choice) => `${entry.id} ${choice}`))
    const placeOf = (shelf: Shelf) => (shelf === 'feat' ? order.length : order.indexOf(`${shelf.progression} ${shelf.choice}`))
    shelves.sort((a, b) => placeOf(a) - placeOf(b))
    if (open.feats > 0 || up.feats?.length) shelves.push('feat')
    const room = (shelf: Shelf) => picksOf(up, shelf).length + (shelf === 'feat' ? open.feats : open.choices.find((c) => c.progression === shelf.progression && c.choice === shelf.choice)?.count ?? 0)
    const ranks = Object.values(up.skills ?? {}).reduce((sum, n) => sum + n, 0)
    const nameOfBook = (book: string) => (content.has(book) ? content.progression(book).name : book)
    /** What somebody writes into their book with this level. */
    const written: SpellGroup[] = spellbooks(w, id).filter((b) => b.casting.written).flatMap((book): SpellGroup[] => {
      const mine = up.spells?.[book.id]?.known ?? []
      const room = mine.length + (open.spells.find((s) => s.book === book.id && s.upTo)?.count ?? 0)
      if (room === 0) return []
      const has = readableIn(w, id, book)
      const rows = listOf(w, book).filter((s) => s.level > 0 && (mine.includes(s.spell) || !has.includes(s.spell))).sort((a, b) => b.level - a.level)
        .map(({ spell, level: at }): Row => ({ id: spell, name: `${content.action(spell).name}${highestSlot(book) > 1 ? ` (level ${at})` : ''}`, text: content.action(spell).text ?? '', had: 0, now: mine.includes(spell) ? 1 : 0, most: 1 }))
      return [{ book: book.id, name: nameOfBook(book.id), kind: 'known', level: highestSlot(book), upTo: true, holder: book.casting.written!.in, room, rows }]
    })
    const spells: SpellGroup[] = spellbooks(w, id).flatMap((book) => (book.knows ?? book.slots).flatMap((_, slot): SpellGroup[] => {
      const kind = book.knows ? 'known' : 'prepared'
      if (slot === 0) return []
      if (kind === 'prepared' && !slots) return []
      const plan = up.spells?.[book.id]
      const mine = kind === 'known' ? (plan?.known ?? []).filter((s) => spellLevelIn(w, book, s) === slot) : (plan?.prepared ?? []).filter((p) => p.level === slot).map((p) => p.spell)
      const left = open.spells.find((s) => s.book === book.id && s.kind === kind && s.level === slot && !s.upTo)?.count ?? 0
      // One spell for the whole book: what is given up on another level leaves none here.
      const given = plan?.dropped?.[0] ?? null
      const may = kind === 'known' ? swappable(w, book, up.into, creature.spellbooks[book.id]?.known ?? []).filter((s) => spellLevelIn(w, book, s) === slot) : []
      if (mine.length + left === 0 && may.length === 0) return []
      const books = w.creature(id).spellbooks[book.id]
      const offered = kind === 'known' ? null : new Set(preparable(w, id, book).map((s) => s.spell))
      const fit = fitOf(w, id, book)
      const laid = books?.prepared ?? []
      /** So many more of it fit into the slots of this level. */
      const moreOf = (spell: string): number => { let n = 0; while (n < left && excess(fit, [...laid, ...Array.from({ length: n + 1 }, () => ({ spell, level: slot }))], slot).by === 0) n++; return n }
      const rows = content.ofKind('action').flatMap((a) => {
        const at = a.spell ? spellLevelIn(w, book, a.id) : null
        if (at === null || offered?.has(a.id) === false || (kind === 'known' ? at !== slot : at > slot)) return []
        const now = mine.filter((s) => s === a.id).length
        const all = kind === 'known' ? Math.max((books?.known ?? []).filter((s) => s === a.id).length, book.extra.some((e) => e.spell === a.id) ? 1 : 0) : (books?.prepared ?? []).filter((p) => p.spell === a.id && p.level === slot).length
        return [{ at, row: { id: a.id, name: a.name, text: a.text ?? '', had: all - now, now, most: kind === 'known' ? Math.max(0, 1 - (all - now)) : now + moreOf(a.id) } }]
      }).sort((a, b) => b.at - a.at || (a.row.name < b.row.name ? -1 : 1)).map((r) => r.row)
      return [{ book: book.id, name: nameOfBook(book.id), kind, level: slot, room: mine.length + left, rows, ...(may.length > 0 ? { swap: { spells: may.map((s) => ({ id: s, name: content.action(s).name })), given: given !== null && may.includes(given) ? given : null, room: left } } : {}) }]
    }))
    return {
      progress, classes, open, problem, favored: open.favored > 0 || up.favored ? { name: favorite ? content.progression(favorite).name : 'their class', picked: up.favored ?? null } : null, spells: [...written, ...spells],
      raises: { room: (up.raise?.length ?? 0) + open.raises, rows: ABILITIES.filter((a) => creature.scores[a] !== null).map((a) => { const now = up.raise?.filter((r) => r === a).length ?? 0; return { id: a, name: a.toUpperCase(), text: '', had: look(state, content, (o) => o.stat(id, `score.${a}`).total), now, most: now + open.raises } }) },
      picks: shelves.map((shelf) => ({ shelf, room: room(shelf), picked: picksOf(up, shelf), options: featureOptions(w, id, shelf) })),
      skills: { room: ranks + open.skills, rows: ranks + open.skills === 0 ? [] : content.ofKind('skill').map((s): Row => ({ id: s.id, name: s.name, text: s.text ?? '', had: had[s.id]!, now: up.skills?.[s.id] ?? 0, most: Math.max(0, level - had[s.id]!), own: isClassSkill(w, id, s.id) })).sort((a, b) => Number(b.had > 0) - Number(a.had > 0) || Number(b.own) - Number(a.own) || (a.name < b.name ? -1 : 1)) },
      ...compare(old, fresh), along: up.into ? companionsAlong(state, after, content, id) : [],
    }
  })
}
/** Goes on with the skills they are best at: the open points go there. It never begins a new one: what finds no place among those they have stays open. */
export function skillsAsBefore(state: GameState, content: Content, id: string, up: LevelUp): LevelUp {
  const { skills, open } = levelSheet(state, content, id, up)
  const now = new Map(skills.rows.map((r) => [r.id, r.now]))
  let next = up
  for (let left = open.skills; left > 0; left--) {
    const [best] = skills.rows.filter((r) => r.had > 0 && now.get(r.id)! < r.most).sort((a, b) => b.had + now.get(b.id)! - a.had - now.get(a.id)! || Number(b.own) - Number(a.own))
    if (!best) break
    now.set(best.id, now.get(best.id)! + 1)
    next = addRank(next, best.id, 1)
  }
  return next
}
/** What is left to choose, in words. */
export function openWords({ raises, feats, skills, favored, choices, spells }: OpenPicks): string[] {
  const many = (n: number, one: string, more = `${one}s`) => (n > 0 ? [`${n} ${n === 1 ? one : more}`] : [])
  return [...many(raises, 'ability point'), ...choices.flatMap((c) => many(c.count, c.choice.replaceAll('-', ' '))), ...many(feats, 'feat'), ...many(skills, 'skill point'), ...many(favored, 'bonus for the favored class', 'bonuses for the favored class'), ...many(spells.reduce((sum, s) => sum + s.count, 0), 'spell')]
}
