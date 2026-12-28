// Scenes as YAML files. A hero may be written out, or named as a ready-made one with a level: "fighter 3".
import { SceneSchema, type Scene } from '@fukuro/crpg'
import { packed, readPictures, type Pictures } from '@fukuro/portraits'
import { heroAt, readyHeroes, type Content } from '@fukuro/rules'
import { parse, stringify } from 'yaml'

export type ReadScene = { ok: true; scene: Scene; pictures: Pictures } | { ok: false; problem: string }
export function readScene(text: string, content: Content): ReadScene {
  let raw: any
  try {
    raw = parse(text)
  } catch (error) {
    return { ok: false, problem: `This is not valid YAML: ${(error as Error).message.split('\n')[0]}` }
  }
  for (const entry of Array.isArray(raw?.creatures) ? raw.creatures : []) {
    if (typeof entry?.hero !== 'string') continue
    const [kind, level = '1'] = entry.hero.trim().split(/\s+/)
    const ready = readyHeroes(content)
    const found = ready.get(kind)
    if (!found) return { ok: false, problem: `There is no ready-made hero "${kind}". ${ready.size > 0 ? `There are: ${[...ready.keys()].join(', ')}.` : 'This game has none: write the hero out, or add one with "pnpm new hero".'}` }
    entry.hero = heroAt(found, Number(level) || 1)
  }
  // The pictures of the portraits lie at the end of the file and are not a part of the scene.
  const pictures = readPictures(raw?.pictures)
  if (typeof raw === 'object' && raw !== null) delete raw.pictures
  const result = SceneSchema.safeParse(raw)
  if (!result.success) {
    const [issue] = result.error.issues
    return { ok: false, problem: `${issue!.path.join('.') || 'scene'}: ${issue!.message}` }
  }
  const scene = result.data
  const keys = scene.creatures.map((c) => c.key)
  const twice = keys.find((key, i) => keys.indexOf(key) !== i)
  if (twice) return { ok: false, problem: `Two creatures have the key "${twice}".` }
  const unknown = scene.creatures.flatMap((c) => [
    ...(c.monster ? [c.monster] : []), ...[...(c.equipment ?? []), ...(c.loot ?? [])].map((e) => e.item), ...(c.hero ? [c.hero.ancestry, ...c.hero.classes.flatMap((p) => [p.id, ...(p.archetypes ?? [])]), ...(c.hero.feats ?? []).map((f) => f.split(':')[0]!), ...(c.hero.equipment ?? []).map((e) => e.item)] : []),
  ]).concat(scene.items.map((i) => i.item), scene.objects.flatMap((o) => (o.kind === 'chest' ? o.items.map((i) => i.item) : []))).find((id) => !content.has(id))
  if (unknown) return { ok: false, problem: `The scene uses ${unknown}, which does not exist here.` }
  return { ok: true, scene, pictures }
}
export const portraitsIn = (scene: Scene) => scene.creatures.flatMap((c) => (c.portrait ? [c.portrait] : []))
/** With `find`, the pictures of the portraits are written along. */
export function writeScene(scene: Scene, find: (id: string) => string | undefined = () => undefined): string {
  const text = stringify(scene, { lineWidth: 140, aliasDuplicateObjects: false })
  const pictures = packed(portraitsIn(scene), find)
  // Not with `stringify`: it would look through megabytes for places to break the line.
  return Object.keys(pictures).length === 0 ? text : `${text}pictures:\n${Object.entries(pictures).map(([id, picture]) => `  "${id}": ${picture}\n`).join('')}`
}
/** The name of a scene, without reading the rest of it. Portraits can make a file large. */
export function nameIn(text: string): string {
  const line = /^name:.*$/m.exec(text)?.[0]
  try { return line ? String((parse(line) as { name: unknown }).name ?? '') : '' } catch { return '' }
}
export const fileName = (name: string): string => name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^the-|^-|-$/g, '') || 'scene'
