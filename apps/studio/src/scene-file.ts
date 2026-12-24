// Scenes as YAML files. A hero may be written out, or named as a ready-made one with a level: "fighter 3".
import { SceneSchema, type Scene } from '@fukuro/crpg'
import type { Content } from '@fukuro/rules'
import { hero, HEROES } from '@fukuro/rules-data'
import { parse, stringify } from 'yaml'

export type ReadScene = { ok: true; scene: Scene } | { ok: false; problem: string }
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
    if (!HEROES[kind]) return { ok: false, problem: `There is no ready-made hero "${kind}". There are: ${Object.keys(HEROES).join(', ')}.` }
    entry.hero = hero(kind, Number(level) || 1)
  }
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
    ...(c.monster ? [c.monster] : []), ...(c.equipment ?? []).map((e) => e.item), ...(c.hero ? [c.hero.ancestry, ...c.hero.classes.flatMap((p) => [p.id, ...(p.archetypes ?? [])]), ...(c.hero.feats ?? []).map((f) => f.split(':')[0]!), ...(c.hero.equipment ?? []).map((e) => e.item)] : []),
  ]).concat(scene.items.map((i) => i.item)).find((id) => !content.has(id))
  if (unknown) return { ok: false, problem: `The scene uses ${unknown}, which does not exist here.` }
  return { ok: true, scene }
}
export const writeScene = (scene: Scene): string => stringify(scene, { lineWidth: 140, aliasDuplicateObjects: false })
export const fileName = (name: string): string => name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^the-|^-|-$/g, '') || 'scene'
