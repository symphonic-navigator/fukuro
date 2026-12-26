// Lets "pnpm story check" play a story with the people of its scene: their skills, their bags.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { groundOf, itemsForStory, prepare, sceneWorld, storyHost, storyItems, type StoryWords, type StoryWorld } from '@fukuro/crpg'
import type { Content } from '@fukuro/rules'
import { hero, rulesContent } from '@fukuro/rules-data'
import { loadDefinitions, loadRules } from '@fukuro/rules-data/node'
import type { Host, RawDefinition } from '@fukuro/story'
import { loadFolder } from '@fukuro/story/node'
import { readScene } from '../apps/studio/src/scene-file.ts'

export interface SceneHost { rules: Content; host: Host<StoryWorld>; definitions: RawDefinition[]; casts: Record<string, StoryWorld> }
/**
 * `folder`: import.meta.url of the host.ts. `scene`: a file in "scenes", without ".yaml".
 * `parties`: heroes in place of those in the scene, such as ["fighter 1"]. The validator plays the story with each of them.
 */
export function sceneHost(folder: string, scene: string, { parties = {}, words = {} }: { parties?: Record<string, string[]>; words?: StoryWords } = {}): SceneHost {
  const rules = rulesContent(loadDefinitions(), storyItems(loadFolder(fileURLToPath(new URL('.', folder))), loadRules()))
  const read = readScene(readFileSync(new URL(`../scenes/${scene}.yaml`, import.meta.url), 'utf8'), rules)
  if (!read.ok) throw new Error(`scenes/${scene}.yaml: ${read.problem}`)
  const cast = (heroes: string[] | null): StoryWorld => {
    const others = heroes === null ? read.scene.creatures : [
      ...heroes.map((text, i) => { const [kind = '', level = '1'] = text.split(' '); return { key: `hero-${i}`, hero: hero(kind, Number(level)), at: [0, 0] as [number, number] } }),
      ...read.scene.creatures.filter((c) => c.character !== undefined || c.monster !== undefined),
    ]
    const it = { ...read.scene, creatures: others }
    return sceneWorld({ scene: it, content: rules, ground: groundOf(it, () => ({ blocks: 'none', x: 0, y: 0 })) }, prepare(it, rules))
  }
  return { rules, host: storyHost(rules, words), definitions: itemsForStory(rules), casts: { scene: cast(null), ...Object.fromEntries(Object.entries(parties).map(([name, heroes]) => [name, cast(heroes)])) } }
}
