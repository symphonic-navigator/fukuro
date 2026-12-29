// Lets "pnpm story check" play a story with the people of its scene: their skills, their bags.
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { groundOf, houseRulesOf, itemsForStory, joined, prepare, sceneWorld, sequenceActions, storyHost, storyItems, type Scene, type Sequence, type StoryWords, type StoryWorld } from '@fukuro/crpg'
import { readyHero, type Content } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { definitionsOf } from '@fukuro/rules-data/node'
import type { Host, RawDefinition } from '@fukuro/story'
import { gameFolder, placesIn } from '../apps/studio/game-folder.ts'
import { movementFiles } from '../apps/studio/movements-plugin.ts'
import { readScenes } from '../apps/studio/scenes-folder.ts'
import { readScripts } from '../apps/studio/scripts-folder.ts'
import { storyIn } from '../apps/studio/stories-folder.ts'
import { MOODS, readRepertoire } from '../apps/studio/src/movements.ts'
import { readScene } from '../apps/studio/src/scene-file.ts'

export interface SceneHost { rules: Content; host: Host<StoryWorld>; definitions: RawDefinition[]; casts: Record<string, StoryWorld> }
/**
 * `folder`: import.meta.url of the host.ts, in "stories/<name>" of a game. `scene`: a file in "scenes" of the same game, without ".yaml".
 * `sequences`: those of the story, so that it can start them.
 * `parties`: heroes in place of those in the scene, such as ["fighter 1"]. The validator plays the story with each of them.
 */
export function sceneHost(folder: string, scene: string, { parties = {}, words = {}, sequences = {} }: { parties?: Record<string, string[]>; words?: StoryWords; sequences?: Record<string, Sequence> } = {}): SceneHost {
  const place = fileURLToPath(new URL('../..', folder))
  // The story of a mod belongs to the game it lies on.
  const game = existsSync(join(place, 'mod.yaml')) ? gameFolder() : gameFolder(place)
  const told = storyIn(game, basename(fileURLToPath(new URL('.', folder)))).definitions
  const definitions = definitionsOf(game)
  const { pack } = readScripts(placesIn(game, 'scripts'))
  const rules = rulesContent(definitions, storyItems(told, rulesContent(definitions, pack)), pack)
  const scenes = readScenes(placesIn(game, 'scenes'))
  const read = (name: string): Scene => {
    if (scenes[name] === undefined) throw new Error(`There is no scenes/${name}.yaml.`)
    const file = readScene(scenes[name], rules)
    if (!file.ok) throw new Error(`scenes/${name}.yaml: ${file.problem}`)
    return file.scene
  }
  const whole = joined(read(scene), read)
  const cast = (heroes: string[] | null): StoryWorld => {
    const others = heroes === null ? whole.creatures : [
      ...heroes.map((text, i) => { const [kind = '', level = '1'] = text.split(' '); return { key: `hero-${i}`, hero: readyHero(rules, kind, Number(level)), at: [0, 0] as [number, number] } }),
      ...whole.creatures.filter((c) => c.character !== undefined || c.monster !== undefined),
    ]
    const it = { ...whole, creatures: others }
    return sceneWorld({ scene: it, content: rules, ground: groundOf(it, () => ({ blocks: 'none', x: 0, y: 0 })) }, prepare(it, rules))
  }
  const gestures = Object.keys(readRepertoire(movementFiles(placesIn(game, 'movements'))).all)
  return { rules, host: storyHost(rules, { ...words, gestures, moods: MOODS, actions: { ...words.actions, ...sequenceActions(sequences) } }, houseRulesOf(told)), definitions: itemsForStory(rules), casts: { scene: cast(null), ...Object.fromEntries(Object.entries(parties).map(([name, heroes]) => [name, cast(heroes)])) } }
}
