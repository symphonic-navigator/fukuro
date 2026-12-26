// This story is played with real heroes: their own skills decide, and items lie in their bags.
import { fileURLToPath } from 'node:url'
import { itemsForStory, storyHost, storyItems, storyWorld, joinParty, type StoryWorld } from '@fukuro/crpg'
import { addHero, addMonster, change, newGame } from '@fukuro/rules'
import { hero, rulesContent } from '@fukuro/rules-data'
import { loadDefinitions, loadRules } from '@fukuro/rules-data/node'
import { loadFolder } from '@fukuro/story/node'

/** The rules, and the items of this story. */
export const rules = rulesContent(loadDefinitions(), storyItems(loadFolder(fileURLToPath(new URL('.', import.meta.url))), loadRules()))
export const host = storyHost(rules)
/** The story may give away whatever the rules have. */
export const definitions = itemsForStory(rules)

/** A party of ready-made heroes in front of the gate. */
export function party(level: number, ...kinds: string[]): StoryWorld {
  const { state, result } = change(newGame({ seed: 1 }), rules, (w) => {
    const heroes = kinds.map((kind) => addHero(w, hero(kind, level)))
    heroes.forEach((id) => joinParty(w, id))
    return addMonster(w, 'creature.orc', { name: 'Warden', side: 'bystanders' })
  })
  return storyWorld(state, { creatures: { 'character.warden': result }, here: ['character.warden'] })
}
/** Who the validator plays it with. */
export const casts = { smooth: party(3, 'rogue', 'cleric'), blunt: party(1, 'fighter'), learned: party(3, 'wizard') }
