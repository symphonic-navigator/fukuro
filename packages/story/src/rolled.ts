// What is said right after a roll that anybody of the party may make. It has to be right whoever has rolled, also as a recording.
import type { NodeHome, StoryContent } from './content.ts'
import { varies } from './fill.ts'
import { keyOf, kindOf } from './names.ts'
import { saidBy, type CharacterDef, type Condition, type Definition, type OptionDef, type StepsIn } from './schema.ts'
import { allDefinitions, sitesOf } from './sites.ts'

type Path = readonly PropertyKey[]
/** `who`: whose voice or name it is, "main" for the hero of the player. */
export interface Tied { def: Definition; path: Path; line: string; by: 'voice' | 'name'; who: string }

/** Can the party member who rolls be another one each time? */
export function anybodyRolls(content: StoryContent, { check }: OptionDef): boolean {
  if (!check) return false
  const who = check.who ?? content.settings['who-rolls']
  return who === 'best' || who === 'player' || (who === 'by-skill' && [check.skill].flat().some((s) => !content.vocabulary.kinds?.['talking']?.includes(s)))
}
/** What can be told when somebody rolls with this skill for whoever talks: their own lines go first, then those for everybody. What is made for the skill goes before what serves for everything. */
export function stepsInWith({ settings, vocabulary: { kinds = {} } }: StoryContent, character: CharacterDef | undefined, skill: string): StepsIn {
  for (const lines of [character?.['steps-in'] ?? [], settings['steps-in']]) {
    const made = lines.filter((l) => l.for?.some((it) => it === skill || kinds[it]?.includes(skill)))
    const fitting = made.length > 0 ? made : lines.filter((l) => l.for === undefined)
    if (fitting.length > 0) return fitting
  }
  return []
}
/** Whoever can come along: somebody joins the party, or a condition asks whether they are in it. */
export function companionsOf(content: StoryContent): Set<string> {
  const joins = new Set(Object.entries(content.vocabulary.effects).filter(([, e]) => e.changes === 'party').map(([name]) => name))
  const asked = (c: unknown): string[] => (c === null || typeof c !== 'object' ? [] : Object.entries(c).flatMap(([key, value]) => (key === 'in-party' ? [String(value)] : asked(value))))
  return new Set(allDefinitions(content).flatMap(sitesOf).flatMap((site) => {
    if (site.is === 'condition') return asked(site.value)
    return site.is === 'effect' && 'do' in site.value && 'with' in site.value && joins.has(site.value.do) ? Object.values(site.value.with ?? {}).filter((id) => typeof id === 'string' && kindOf(id) === 'character') as string[] : []
  }))
}
const asksRoller = (when: Condition | undefined): boolean => when !== undefined && JSON.stringify(when).includes('"roller"')
const names = (text: string, name: string): boolean => new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(text)

/** Lines of the hero or of a companion, or that name one of them, in a node to which such a roll leads and in what it lets somebody call out. */
export function tiedLines(content: StoryContent, { node, dialogue, contribution }: NodeHome, companions: ReadonlySet<string>): Tied[] {
  const def = dialogue ?? contribution
  if (!def) return []
  // Whoever is spoken with answers, also if they could come along.
  const other = dialogue?.voice
  const tied = (at: Pick<Tied, 'def' | 'path' | 'line'>, text: string, voice: string | undefined): Tied[] => {
    if (voice === 'main' || voice === 'speaker' || (voice !== undefined && voice !== other && companions.has(voice))) return [{ ...at, by: 'voice', who: voice }]
    const named = varies(text) ? 'main' : [...companions].find((id) => id !== other && names(text, content.nameOf(id)))
    return named === undefined ? [] : [{ ...at, by: 'name', who: named }]
  }
  const path = ['nodes', def.nodes.findIndex((n) => keyOf(n.id) === keyOf(node.id))]
  const barks = node.effects.flatMap((e) => ('say' in e ? [content.find('bark', e.say)] : [])).filter((b) => b !== undefined)
  return [
    ...(node.text === undefined ? [] : tied({ def, path: [...path, 'text'], line: node.id }, node.text, saidBy(node.voice, other))),
    ...node.lines.flatMap((l, i) => (l['whoever-rolled'] || asksRoller(l.when) ? [] : tied({ def, path: [...path, 'lines', i], line: l.id }, l.text, saidBy(l.voice, node.voice, other)))),
    ...barks.flatMap((b) => b.lines.flatMap((l, i) => (l['whoever-rolled'] || asksRoller(l.when) ? [] : tied({ def: b, path: ['lines', i], line: l.id }, l.text, l.voice ?? b.voice)))),
  ]
}
