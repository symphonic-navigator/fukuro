// Everything that can be put into a scene, as data: for the list on the left, and for the search over everything.
import { prepare, SceneSchema, type SceneCreature, type StoryWorld } from '@fukuro/crpg'
import type { Asset, Catalog, Wish } from '@fukuro/render'
import { bareId, heroAt, heroKinds, look, makeHero, readyHeroes, type Content } from '@fukuro/rules'
import type { Story } from '@fukuro/story'
import type { Tool } from './editor.ts'
import { lookOf } from './game/looks.ts'
import { thingsOf } from './story/names.ts'

export interface Thing {
  /** Stays the same, so that it can be remembered. */
  key: string
  name: string
  group: Group
  about: string
  /** More to find it by. */
  words: string
  /** For filters. */
  tags: string[]
  /** A few letters at the end of the line. */
  extra?: string
  tool: Tool
  /** What its picture shows. */
  wish?: () => Wish | null
}
/** The groups, in the order in which they are shown. The second value: open from the beginning. */
export const GROUPS = {
  Heroes: true, Monsters: true, 'Walls and doors': true, 'Hills and cliffs': false, 'Floors and ways up': false, 'Doors, chests and engines': false, 'Places for enemies': false, Traps: false,
  Lamps: true, Things: true, Buildings: true, Trees: false, Plants: false, 'Areas and secrets': true, 'Of the story': true, 'Ways to other scenes': false,
} as const
export type Group = keyof typeof GROUPS

export const challenge = (cr: number | undefined): string => `CR ${cr === undefined ? '?' : cr >= 1 ? cr : cr === 0.5 ? '½' : cr === 0.25 ? '¼' : `1/${Math.round(1 / cr)}`}`
/** How somebody looks with what they carry. */
export function wishFor(entry: Omit<SceneCreature, 'key' | 'at'>, content: Content): Wish | null {
  const scene = SceneSchema.parse({ name: 'Picture', size: [4, 4], creatures: [{ ...entry, key: 'one', at: [1, 1] }] })
  const { state, ids } = prepare(scene, content, { seed: 1 })
  return { look: look(state, content, (w) => lookOf(w, ids['one']!)) }
}

/** `level` of the heroes. `own`: whether an asset comes from the game and not from the engine. */
export function thingsToPlace({ content, catalog, story, level, own = () => false, scenes = [] }: { content: Content; catalog: Catalog; story: Story<StoryWorld> | null; level: number; own?: (asset: string) => boolean; /** The other scenes of the game. */ scenes?: readonly { file: string; name: string }[] }): Thing[] {
  const list: Thing[] = []
  const add = (group: Group, key: string, name: string, about: string, tool: Tool, more: Partial<Thing> = {}) => list.push({ key, name, group, about, tool, ...more, tags: more.tags ?? [], words: `${more.words ?? ''} ${(more.tags ?? []).join(' ')} ${group} ${about}`.trim() })
  const asset = (group: Group, a: Asset, about: string, tool: Tool, more: Partial<Thing> = {}) =>
    add(group, `${tool.type}:${a.id}`, a.name, about, tool, { words: a.id, tags: [...(a.tags ?? []), ...(own(a.id) ? ['this game'] : [])], wish: () => ({ asset: a.id }), ...more })

  const ready = readyHeroes(content)
  for (const [kind, it] of ready) {
    const entry = { hero: heroAt(it, level) } as Omit<SceneCreature, 'key' | 'at'>
    add('Heroes', `hero:${kind}`, it.name, it.text ?? '', { type: 'creature', entry }, { extra: content.progression(it.class).name.toLowerCase(), words: kind, wish: () => wishFor(entry, content) })
  }
  // A game without ready-made people has at least its ways to begin.
  const [folk] = content.ofKind('ancestry')
  if (ready.size === 0 && folk) for (const kind of heroKinds(content)) {
    const entry = { hero: makeHero(content, kind, { name: kind.name, ancestry: folk.id }).spec } as Omit<SceneCreature, 'key' | 'at'>
    add('Heroes', `hero-kind:${bareId(kind.id)}`, kind.name, kind.text, { type: 'creature', entry }, { extra: 'level 1', words: kind.id, wish: () => wishFor(entry, content) })
  }
  for (const m of [...content.ofKind('creature')].sort((a, b) => (a.cr ?? 0) - (b.cr ?? 0) || (a.name < b.name ? -1 : 1))) {
    const entry = { monster: m.id } as Omit<SceneCreature, 'key' | 'at'>
    const cr = challenge(m.cr)
    add('Monsters', `monster:${m.id}`, m.name, m.text ?? '', { type: 'creature', entry }, { extra: cr, words: `${cr} ${m.id}`, tags: [m.type, m.size], wish: () => wishFor(entry, content) })
  }
  for (const a of catalog.list('wall', 'door')) asset('Walls and doors', a, 'Drag a line through the scene', { type: 'wall', asset: a.id })
  for (const [shape, name, about] of [
    ['hill', 'Hill', 'Drag a rectangle: a hill with a slope on every side'],
    ['mound', 'Round hill', 'Drag a rectangle: a hill without corners'],
    ['bluff', 'Bluff', 'Drag a rectangle: a slope on the left, cliffs on the other sides. Then turn it'],
  ] as const) add('Hills and cliffs', `hill:${shape}`, name, about, { type: 'hill', shape }, { extra: 'ground', words: 'mountain slope rise height cliff' })
  for (const a of catalog.list('deck')) asset('Floors and ways up', a, 'Drag a rectangle: a floor above the ground, on which one can stand and walk', { type: 'floor', asset: a.id }, { extra: 'floor' })
  for (const a of catalog.list('stairs')) if (!/(ladder|rope)$/.test(a.id)) asset('Floors and ways up', a, 'Drag from the lower end to the upper end', { type: 'stairs', asset: a.id })
  add('Floors and ways up', 'link:ladder', 'Ladder', 'Drag from the lower end to the upper end', { type: 'link', kind: 'ladder' }, { wish: () => ({ asset: 'stairs.ladder' }) })
  add('Floors and ways up', 'link:rope', 'Rope', 'Drag from the lower end to the upper end', { type: 'link', kind: 'rope' }, { wish: () => ({ asset: 'stairs.rope' }) })
  add('Floors and ways up', 'link:jump', 'A jump', 'Drag from here to there: whoever is told to can jump across', { type: 'link', kind: 'jump' })
  for (const a of catalog.list('door')) asset('Doors, chests and engines', a, 'Drag a line. It opens, shuts and can be locked', { type: 'door', asset: a.id }, { extra: 'opens' })
  for (const [kind, id, name, about] of [
    ['trapdoor', 'door.hatch', 'Trapdoor', 'Click into the scene. Whoever stands on it when it opens falls'],
    ['chest', 'prop.chest', 'Chest', 'With what you put into it, or with what the party has at home'],
    ['lever', 'prop.lever', 'Lever', 'Opens or shuts something else, or does something in a fight'],
    ['barrel', 'prop.barrel', 'Barrel to break', 'Whoever breaks it gets what is in it'],
    ['device', 'prop.catapult', 'Catapult', 'Whoever stands beside it can use it in a fight'],
    ['device', 'prop.altar', 'Altar', 'For a ritual that takes several rounds'],
  ] as const) add('Doors, chests and engines', `object:${id}`, name, about, { type: 'object', kind, asset: id }, { extra: 'works', wish: () => ({ asset: id }) })
  for (const m of content.ofKind('meaning')) add('Places for enemies', `place:${m.id}`, m.name, m.text ?? '', { type: 'place', means: m.id.slice('meaning.'.length) }, { extra: 'place' })
  add('Places for enemies', 'camp', 'Camp', 'Where the party rests and changes who comes along', { type: 'camp' })
  for (const [group, kind] of [['Lamps', 'light'], ['Things', 'prop'], ['Trees', 'tree']] as const) for (const a of catalog.list(kind)) {
    const own: Group = kind !== 'prop' ? group : a.tags?.includes('building') ? 'Buildings' : a.tags?.includes('plant') ? 'Plants' : group
    // Without its file a plain block stands there, and whoever builds should know why.
    asset(own, a, 'Drag it into the scene, or click there to place it', { type: 'prop', asset: a.id }, 'missing' in a && a.missing?.() ? { extra: 'no file' } : {})
  }
  add('Areas and secrets', 'rough', 'Rough ground', 'Paint squares that cost double to cross', { type: 'rough' })
  add('Areas and secrets', 'music', 'Music and sound area', 'Drag a rectangle: inside of it other music plays, and everything sounds as in another room', { type: 'music' })
  add('Areas and secrets', 'trigger:box', 'Trigger', 'Drag a rectangle: when the party comes in, somebody says something, or a script runs', { type: 'trigger', with: 'box' })
  add('Areas and secrets', 'trigger:squares', 'Trigger, square by square', 'Paint the squares it is made of', { type: 'trigger', with: 'squares' })
  add('Areas and secrets', 'trigger:outline', 'Trigger with an outline', 'Every click is another corner', { type: 'trigger', with: 'outline' })
  add('Areas and secrets', 'territory:outline', 'Territory with an outline', 'Every click is another corner. How dangerous it is there, and who comes at night', { type: 'territory', with: 'outline' })
  add('Areas and secrets', 'territory:box', 'Territory', 'Drag a rectangle: how dangerous it is there, and who comes at night', { type: 'territory', with: 'box' })
  add('Areas and secrets', 'territory:squares', 'Territory, square by square', 'Paint the squares it is made of', { type: 'territory', with: 'squares' })
  for (const t of content.ofKind('trap')) add('Traps', `trap:${t.id}`, t.name, t.text ?? 'Drag a rectangle, or click on a square, a chest or a door', { type: 'trap', trap: t.id }, { extra: challenge(t.cr), words: `trap ${t.id}` })
  add('Areas and secrets', 'secret', 'Hidden thing', 'A secret door, a treasure: the heroes have to notice it or search for it', { type: 'secret' })
  for (const t of thingsOf(story)) add('Of the story', `spot:${t.value}`, t.label, `A mark that opens ${t.value}`, { type: 'spot', opens: t.value }, { extra: 'mark' })
  for (const { file, name } of scenes) add('Ways to other scenes', `passage:${file}`, name, 'Click where the party leaves this scene, and arrives in that one', { type: 'passage', to: file, name }, { extra: 'a way there', words: `way passage scene travel ${file}` })
  return list
}

/** What is put down with one click, and so can be dragged out of the list. The rest is drawn. */
export const canCarry = ({ tool }: Pick<Thing, 'tool'>): boolean => ['creature', 'prop', 'object', 'spot', 'secret', 'camp', 'passage', 'place', 'trap'].includes(tool.type)
/** Those that have all of these tags. */
export const taggedWith = (things: readonly Thing[], chosen: readonly string[]): Thing[] => things.filter((it) => chosen.every((tag) => it.tags.includes(tag)))
/** The tags to go on with: the chosen ones first, then those that several of the things left have, the most common first. */
export function tagsFor(things: readonly Thing[], chosen: readonly string[]): { tag: string; count: number }[] {
  const count = new Map<string, number>()
  const left = taggedWith(things, chosen)
  for (const it of left) for (const tag of new Set(it.tags)) count.set(tag, (count.get(tag) ?? 0) + 1)
  const more = [...count].filter(([tag, n]) => n > 1 && n < (chosen.length > 0 ? left.length : Infinity) && !chosen.includes(tag)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
  return [...chosen.map((tag) => ({ tag, count: left.length })), ...more.map(([tag, n]) => ({ tag, count: n }))]
}
