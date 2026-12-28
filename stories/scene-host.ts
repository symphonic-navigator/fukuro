// Lets "pnpm story check" play a story with the people of its scene: their skills, their bags.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { groundOf, houseRulesOf, itemsForStory, joined, prepare, sceneWorld, sequenceActions, storyHost, storyItems, type Scene, type Sequence, type StoryWords, type StoryWorld } from '@fukuro/crpg'
import type { Content } from '@fukuro/rules'
import { hero, rulesContent } from '@fukuro/rules-data'
import { definitionsOf } from '@fukuro/rules-data/node'
import { withGameSettings, type Host, type RawDefinition } from '@fukuro/story'
import { loadFolder } from '@fukuro/story/node'
import { gameFolder } from '../apps/studio/game-folder.ts'
import { movementFiles } from '../apps/studio/movements-plugin.ts'
import { readRepertoire } from '../apps/studio/src/movements.ts'
import { readScene } from '../apps/studio/src/scene-file.ts'

export interface SceneHost { rules: Content; host: Host<StoryWorld>; definitions: RawDefinition[]; casts: Record<string, StoryWorld> }
/**
 * `folder`: import.meta.url of the host.ts, in "stories/<name>" of a game. `scene`: a file in "scenes" of the same game, without ".yaml".
 * `sequences`: those of the story, so that it can start them.
 * `parties`: heroes in place of those in the scene, such as ["fighter 1"]. The validator plays the story with each of them.
 */
export function sceneHost(folder: string, scene: string, { parties = {}, words = {}, sequences = {} }: { parties?: Record<string, string[]>; words?: StoryWords; sequences?: Record<string, Sequence> } = {}): SceneHost {
  const game = gameFolder(fileURLToPath(new URL('../..', folder)))
  const told = withGameSettings(loadFolder(fileURLToPath(new URL('.', folder))), game.settings)
  const definitions = definitionsOf(game)
  const rules = rulesContent(definitions, storyItems(told, rulesContent(definitions)))
  const read = (name: string): Scene => {
    const file = readScene(readFileSync(new URL(`../../scenes/${name}.yaml`, folder), 'utf8'), rules)
    if (!file.ok) throw new Error(`scenes/${name}.yaml: ${file.problem}`)
    return file.scene
  }
  const whole = joined(read(scene), read)
  const cast = (heroes: string[] | null): StoryWorld => {
    const others = heroes === null ? whole.creatures : [
      ...heroes.map((text, i) => { const [kind = '', level = '1'] = text.split(' '); return { key: `hero-${i}`, hero: hero(kind, Number(level)), at: [0, 0] as [number, number] } }),
      ...whole.creatures.filter((c) => c.character !== undefined || c.monster !== undefined),
    ]
    const it = { ...whole, creatures: others }
    return sceneWorld({ scene: it, content: rules, ground: groundOf(it, () => ({ blocks: 'none', x: 0, y: 0 })) }, prepare(it, rules))
  }
  const gestures = Object.keys(readRepertoire(movementFiles(fileURLToPath(new URL('../../movements', folder)))).all)
  return { rules, host: storyHost(rules, { ...words, gestures, actions: { ...words.actions, ...sequenceActions(sequences) } }, houseRulesOf(told)), definitions: itemsForStory(rules), casts: { scene: cast(null), ...Object.fromEntries(Object.entries(parties).map(([name, heroes]) => [name, cast(heroes)])) } }
}
