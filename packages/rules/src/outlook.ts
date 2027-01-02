// All levels of a class at a glance, for somebody who is about to choose it. Nothing here asks a hero, and nothing changes one.
import { featLevel, RAISE_EVERY } from './build.ts'
import type { Content } from './content.ts'
import type { Choice } from './schema.ts'

export interface OutlookStep {
  level: number
  name: string
  text: string
  /** given: it comes by itself. choice: one of several. feat: any feat. raise: an ability score goes up. */
  is: 'given' | 'choice' | 'feat' | 'raise'
  /** How many at once. */
  count: number
  /** The game can play it. */
  plays: boolean
  feature?: string
  choice?: string
  /** The archetype that takes it away. */
  out?: string
  /** The archetype that brings it. */
  by?: string
}
const said = (name: string) => name.charAt(0).toUpperCase() + name.slice(1).replaceAll('-', ' ')
export const choiceName = (key: string, { name }: Pick<Choice, 'name'>): string => name ?? said(key)

/** Every level of a class or path from 1 to `upTo`, with what archetypes change about it. Without a number: as far as this game goes, 20 at most. */
export function outlook(content: Content, id: string, archetypes: readonly string[] = [], upTo = Math.min(20, content.experience['highest-level'] ?? 20)): OutlookStep[] {
  const it = content.progression(id)
  const others = archetypes.map((a) => content.archetype(a)).filter((a) => a.of === id)
  const steps: OutlookStep[] = []
  const add = (step: OutlookStep) => { if (step.level <= upTo) steps.push(step) }
  const mark = (archetype: string | undefined) => (archetype === undefined ? {} : { out: archetype })

  const features = (table: Record<string, string[]>, extra: Partial<OutlookStep>, out: (feature: string) => string | undefined) => {
    for (const [level, list] of Object.entries(table)) for (const feature of list) {
      const { name, text = '' } = content.feature(feature)
      add({ level: Number(level), name, text, is: 'given', count: 1, plays: true, feature, ...extra, ...mark(out(feature)) })
    }
  }
  const choices = (all: Record<string, Choice>, extra: Partial<OutlookStep>, out: (choice: string) => string | undefined) => {
    for (const [key, choice] of Object.entries(all)) for (const level of new Set(choice.at)) {
      add({ level, name: choiceName(key, choice), text: choice.text ?? '', is: 'choice', count: choice.at.filter((n) => n === level).length, plays: true, choice: key, ...extra, ...mark(out(key)) })
    }
  }
  features(it.table, {}, (f) => others.find((a) => a.removes.includes(f))?.name)
  choices(it.choices, {}, (key) => others.find((a) => a.choices[key] || a.without.includes(key))?.name)
  for (const a of others) {
    features(a.adds, { by: a.name }, () => undefined)
    choices(a.choices, { by: a.name }, () => undefined)
    for (const [key, count] of Object.entries(a.extraPicks)) { const choice = it.choices[key]; if (choice) add({ level: choice.at[0] ?? 1, name: choiceName(key, choice), text: choice.text ?? '', is: 'choice', count, plays: true, choice: key, by: a.name }) }
  }
  for (const { by, ahead } of [{ by: undefined, ahead: it.ahead }, ...others.map((a) => ({ by: a, ahead: a.ahead }))]) for (const more of ahead) more.at.forEach((level, i) => {
    const out = by ? undefined : others.find((a) => (more.of !== undefined && (a.removes.includes(more.of) || a.without.includes(more.of) || a.choices[more.of])) || a.ahead.some((other) => other.instead.includes(more.name)))?.name
    add({ level, name: more.name.replaceAll('{n}', String(more.from + i)), text: more.text, is: more.choice ? 'choice' : 'given', count: 1, plays: more.plays, ...(more.of?.startsWith('feature.') ? { feature: more.of } : {}), ...(by ? { by: by.name } : {}), ...mark(out) })
  })

  // The first spells of each level. An archetype can change how somebody casts, or take it away.
  const casting = others.reduce<typeof it.casting | null>((now, a) => (a.casting === null ? null : a.casting && now ? { ...now, ...a.casting } as typeof it.casting : now), it.casting)
  const seen = new Set<number>()
  for (const [level, slots] of Object.entries(casting?.slots ?? {}).sort(([a], [b]) => Number(a) - Number(b))) slots.forEach((count, of) => {
    // Extra spells for a high score come with a zero in the table, but small magic does not: a zero there says that there is none.
    if (seen.has(of) || (of === 0 && count === 0)) return
    seen.add(of)
    add({ level: Number(level), name: of === 0 ? 'Cantrips' : `Spells of level ${of}`, text: of === 0 ? 'Small magic. All of it is always there, and never used up.' : '', is: 'given', count: 1, plays: true })
  })
  for (const level of casting?.swaps?.at ?? []) add({ level, name: 'Another spell', text: 'One known spell can be given up for another of the same level.', is: 'given', count: 1, plays: true })
  if (id.startsWith('class.')) for (let level = 1; level <= upTo; level++) {
    if (featLevel(level)) add({ level, name: 'Feat', text: 'Any feat whose conditions are met.', is: 'feat', count: 1, plays: true })
    if (level % RAISE_EVERY === 0) add({ level, name: 'Ability +1', text: 'One ability of your choice goes up by 1.', is: 'raise', count: 1, plays: true })
  }
  return steps.sort((a, b) => a.level - b.level)
}
