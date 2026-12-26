// This story is played with real heroes: their own skills decide, and items lie in their bags.
import { fileURLToPath } from 'node:url'
import { itemsForStory, storyHost, storyItems, storyWorld, joinParty, type StoryWorld } from '@fukuro/crpg'
import { addHero, change, newGame, type HeroSpec } from '@fukuro/rules'
import { hero, rulesContent } from '@fukuro/rules-data'
import { loadDefinitions, loadRules } from '@fukuro/rules-data/node'
import { loadFolder } from '@fukuro/story/node'

/** The rules, and the items of this story. */
export const rules = rulesContent(loadDefinitions(), storyItems(loadFolder(fileURLToPath(new URL('.', import.meta.url))), loadRules()))
export const host = storyHost(rules)
/** The story may give away whatever the rules have. */
export const definitions = itemsForStory(rules)

/** A wizard who has read about lamps and lenses in place of caves. */
const scholar: HeroSpec = { ...hero('wizard', 3), skills: { 'spellcraft': 3, 'knowledge-arcana': 3, 'knowledge-engineering': 3, 'knowledge-history': 3, 'perception': 3 } }

/** A party on the headland. The keeper is in the tower, the smuggler on the beach below. */
export function party(...heroes: HeroSpec[]): StoryWorld {
  const { state, result } = change(newGame({ seed: 1 }), rules, (w) => {
    heroes.forEach((spec) => joinParty(w, addHero(w, spec)))
    const bystander = (kind: string, name: string) => {
      const id = addHero(w, { ...hero(kind, 1), name })
      w.creature(id).side = 'bystanders'
      return id
    }
    return { 'character.keeper': bystander('fighter', 'Keeper'), 'character.smuggler': bystander('rogue', 'Smuggler') }
  })
  return storyWorld(state, { creatures: result, here: ['character.keeper', 'character.smuggler'] })
}
/** Who the validator plays it with. */
export const casts = {
  smooth: party(hero('rogue', 3), hero('cleric', 3)),
  blunt: party(hero('fighter', 1)),
  learned: party(scholar),
}
