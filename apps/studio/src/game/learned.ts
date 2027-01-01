// Everything a hero has learned that is no number: feats, what the class brings, what they were born with, and where each of it comes from. The page Feats shows it,
// and so does the screen on which somebody goes up a level.
import { asksWhatFor, assembleProgression, birthrightOf, choiceCalled, choiceName, comesTo, comesToWords, givenBy, look, splitChoice, type Content, type GameState } from '@fukuro/rules'
import { isGlyph, type GlyphName } from '@fukuro/ui/glyphs'

export interface Learned { id: string; name: string; text: string; glyph: GlyphName; /** Where it comes from, such as "Ranger, level 2: Combat Style". */ from: string; /** What it comes to for them, if it depends on them: "+2 attacks of opportunity per round, from Dexterity bonus +2". */ comesTo?: string }
export interface LearnedGroup { title: string; list: Learned[] }
type Shelf = 'Feats' | 'Class' | 'Species' | 'Background' | 'More'
const SHELVES: readonly Shelf[] = ['Feats', 'Class', 'Species', 'Background', 'More']
const SIGNS: Record<Shelf, GlyphName> = { Feats: 'rise', Class: 'star', Species: 'paw', Background: 'house', More: 'prism' }

export function learnedOf(state: GameState, content: Content, id: string): LearnedGroup[] {
  return look(state, content, (w) => {
    const creature = w.creature(id)
    /** What was picked or given, and where. The first way to it counts. */
    const ways = new Map<string, { shelf: Shelf; from: string }>()
    const way = (pick: string, shelf: Shelf, from: string) => { if (!ways.has(pick)) ways.set(pick, { shelf, from }) }
    for (const pick of creature.feats) way(pick, 'Feats', 'Chosen as a feat')
    for (const entry of creature.progressions) {
      const { name } = content.progression(entry.id)
      const { table, choices } = assembleProgression(w, id, entry)
      for (const [level, features] of Object.entries(table)) if (Number(level) <= entry.level) for (const it of features) way(it, 'Class', `${name}, level ${level}`)
      for (const [key, picks] of Object.entries(entry.choices)) picks.forEach((pick, i) => { const choice = choices[key]; const level = choice?.at[i]; way(pick, 'Class', `${name}${level === undefined ? '' : `, level ${level}`}: ${choiceName(key, choice ?? {})}`) })
      for (const [key, choice] of Object.entries(choices)) if (!entry.choices[key]?.length) for (const pick of choice.usual ?? []) way(pick, 'Class', `${name}: ${choiceName(key, choice)}`)
    }
    if (creature.ancestry) for (const pick of birthrightOf(content, creature)?.features ?? []) way(pick, 'Species', content.ancestry(creature.ancestry).name)
    if (creature.background && content.has(creature.background)) { const { name, features } = content.background(creature.background); for (const pick of features) way(pick, 'Background', name) }

    const found = new Map<string, Learned & { shelf: Shelf }>()
    for (const it of Object.values(state.instances)) {
      if (it.source !== 'build' || it.bearer.kind !== 'creature' || it.bearer.id !== id || !content.has(it.feature)) continue
      const feature = content.feature(it.feature)
      if (!feature.text && feature.kind !== 'feat') continue
      // Something that does nothing but bring a feat, such as a combat style: the feat says all of it.
      if (givenBy(content, it.feature).every((one) => one !== it.feature && content.feature(one).kind === 'feat')) continue
      const what = typeof it.state['choice'] === 'string' ? it.state['choice'] : null
      const pick = what === null ? it.feature : `${it.feature}:${what}`
      if (found.has(pick)) continue
      const root = `feature.${it.id.slice(id.length + 1).split('>')[0]!.split('@')[0]}`
      const { shelf, from } = ways.get(pick) ?? ways.get(root) ?? { shelf: 'More' as const, from: '' }
      const by = root === pick || !content.has(splitChoice(root)[0]) || ways.has(pick) || givenBy(content, root).includes(it.feature) ? from : [from, content.feature(splitChoice(root)[0]).name].filter(Boolean).join(': ')
      const place: Shelf = feature.kind === 'feat' ? 'Feats' : shelf
      const named = what !== null && asksWhatFor(content, it.feature) ? `${feature.name} (${choiceCalled(content, it.feature, what)})` : feature.name
      const worth = comesToWords(comesTo(w, id, pick))
      found.set(pick, { id: pick, name: named, text: feature.text ?? '', glyph: feature.glyph && isGlyph(feature.glyph) ? feature.glyph : SIGNS[place], from: by, ...(worth ? { comesTo: worth } : {}), shelf: place })
    }
    return SHELVES.map((title) => ({ title, list: [...found.values()].filter((it) => it.shelf === title).map(({ shelf: _, ...it }) => it).sort((a, b) => (a.name < b.name ? -1 : 1)) })).filter(({ list }) => list.length > 0)
  })
}
