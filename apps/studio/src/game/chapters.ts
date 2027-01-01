// What there is to decide about a hero, chapter by chapter: what is chosen, and how much is left. What a game does not have gets no chapter. A choice of a class
// has one of its own, under its own name, unless it is about feats: those stand together on one page. Recipe: docs/cookbook/let-the-player-make-a-hero.md.
import { ABILITIES, alignmentWord, choiceName, splitChoice, type Ability, type Content } from '@fukuro/rules'
import { ABILITY_SHORT, optionsAfter, picksOf, type PickGroup } from './level.ts'
import type { Making } from './making.ts'
import type { GlyphName } from '@fukuro/ui'
import { FIGURES, POINTS } from './making.ts'

export type ChapterId = 'species' | 'sex' | 'looks' | 'background' | 'stands' | 'name' | 'class' | 'archetype' | 'scores' | 'skills' | 'feats' | 'spells' | 'mythic' | 'learned' | `pick:${string}`
export interface Chapter {
  id: ChapterId; name: string; group: string; glyph: GlyphName
  /** What is chosen, in words. Null: nothing. */
  value: string | null
  /** How much is still open. */
  left: number
  /** Only its place is there. */
  later?: true
}
export const [WHO, WHAT, LATER] = ['Who I am', 'What I can do', 'Later'] as const

/** All feats together, wherever their place comes from. */
export const holdsFeats = ({ shelf, options, picked }: PickGroup, content: Content): boolean => shelf === 'feat' || [...options.map((o) => o.id), ...picked].some((it) => content.feature(splitChoice(it)[0]).kind === 'feat')
/** "Weapon Focus (Club)". */
export function pickName(content: Content, pick: string): string {
  const [feature, what] = splitChoice(pick)
  return `${content.feature(feature).name}${what ? ` (${optionsAfter(content, feature)?.find((it) => it.value === what)?.label ?? what})` : ''}`
}
/** In a chapter that bears the name of the feature the kind is enough: "Favored Enemy: Undead". */
export const nameIn = (content: Content, pick: string, chapter: string): string => { const [feature, what] = splitChoice(pick); return what && content.feature(feature).name === chapter ? optionsAfter(content, feature)?.find((it) => it.value === what)?.label ?? what : pickName(content, pick) }
export const few = (names: string[]): string | null => (names.length === 0 ? null : names.length > 2 ? `${names[0]}, ${names[1]} +${names.length - 2}` : names.join(', '))
/** "Lawful good", or what the leanings of the game call it. */
export function standsWord({ stands }: Pick<Making, 'stands'>, alignment: string): string {
  const words = [...stands].reverse().flatMap((l) => alignmentWord(l, alignment)?.toLowerCase() ?? []).filter((it) => it !== 'neutral')
  const text = words.length > 0 ? words.join(' ') : 'neutral'
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`
}

const known = new WeakMap<object, Chapter[]>()
export function chaptersOf(making: Making): Chapter[] {
  const { choice, content } = making
  const all = known.get(choice)
  if (all) return all
  const { sheet, open, now } = making
  const has = (id: Parameters<Making['has']>[0]) => making.has(id)
  const chapter = (id: ChapterId, name: string, group: string, glyph: GlyphName, value: string | null, left = value === null ? 1 : 0): Chapter => ({ id, name, group, glyph, value, left })
  const free = making.birth.freeScores - making.gifted.length
  const best = ABILITIES.map((a) => [a, making.total(a)] as const).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([a, n]) => `${ABILITY_SHORT[a as Ability]} ${n}`).join(', ')
  // Before species and class are known nobody can say how much there is to pick. Then it is one open thing.
  const count = (n: number) => (making.known ? n : 1)
  const picks = has('class') ? sheet.picks : []
  const feats = sheet.picks.filter((it) => holdsFeats(it, content))
  const names = (group: PickGroup) => (making.known ? picksOf(making.made.picks, group.shelf).map((it) => pickName(content, it)) : [])
  const skills = Object.keys(making.made.picks.skills ?? {}).map((it) => content.skill(it)?.name ?? it)
  const learned = sheet.spells.filter((it) => it.kind === 'known')
  const spells = learned.flatMap((it) => it.rows.filter((row) => row.now > 0).map((row) => content.action(row.id).name))
  const list: Chapter[] = [
    chapter('species', 'Species', WHO, 'paw', has('species') ? making.ancestry.name : null),
    chapter('sex', 'Sex', WHO, 'person', has('sex') ? FIGURES.find((it) => it.id === choice.looks.figure)!.name : null),
    chapter('looks', 'Looks', WHO, 'mirror', has('looks') ? 'Chosen' : null),
    ...(making.backgrounds.length > 0 ? [chapter('background', 'Background', WHO, 'house', choice.background ? content.background(choice.background).name : null)] : []),
    ...(making.stands.length > 0 ? [chapter('stands', 'Stands for', WHO, 'sun', has('stands') ? standsWord(making, choice.alignment) : null)] : []),
    chapter('name', 'Name, portrait', WHO, 'scroll', choice.name.trim() || null),
    chapter('class', 'Class', WHAT, 'star', has('class') ? now.name : null),
    ...(making.archetypes.length > 0 || !has('class') ? [chapter('archetype', 'Archetype', WHAT, 'unravel', !has('archetype') ? null : choice.archetypes.length > 0 ? choice.archetypes.map((it) => content.archetype(it).name).join(', ') : 'As written')] : []),
    ...picks.filter((it) => !holdsFeats(it, content)).map((group) => {
      const { choice: key, progression } = group.shelf as Exclude<PickGroup['shelf'], 'feat'>
      const it = content.progression(progression).choices[key] ?? choice.archetypes.map((a) => content.archetype(a).choices[key]).find((c) => c)
      const name = choiceName(key, it ?? {})
      return chapter(`pick:${key}`, name, WHAT, 'prism', few(making.known ? picksOf(making.made.picks, group.shelf).map((pick) => nameIn(content, pick, name)) : []), count(group.room - group.picked.length))
    }),
    chapter('scores', 'Abilities', WHAT, 'power', making.left < POINTS ? best : null, making.left + free),
    chapter('skills', 'Skills', WHAT, 'search', making.known ? few(skills) : null, count(open.skills + (making.ancestry.favoredClasses > 0 && !has('favored') ? 1 : 0))),
    chapter('feats', 'Feats', WHAT, 'rise', few(feats.flatMap(names)), count(feats.reduce((sum, it) => sum + it.room - it.picked.length, 0))),
    ...(has('class') && learned.length > 0 ? [chapter('spells', 'Spells', WHAT, 'book', making.known ? few(spells) : null, count(open.spells.reduce((sum, it) => sum + it.count, 0)))] : []),
    ...(making.mythic ? [{ ...chapter('mythic', 'Mythic path', LATER, 'flame', null, 0), later: true as const }] : []),
  ]
  // Who learns anew is still who they are, unless the teacher is a very good one.
  const mine = making.again && !making.again.everything ? list.filter((it) => it.group !== WHO) : list
  known.set(choice, mine)
  return mine
}
/** The next one with something open, behind `after` and then from the beginning. */
export function nextIn(all: readonly Chapter[], after: string = ''): Chapter | null {
  const at = all.findIndex((it) => it.id === after) + 1
  return [...all.slice(at), ...all.slice(0, at)].find((it) => it.left > 0) ?? null
}
export const nextOpen = (making: Making, after: ChapterId | 'story' = 'story'): Chapter | null => nextIn(chaptersOf(making), after)
