// A short list of ten skills, for games that don't want to manage thirty-five:
// rulesContent(definitions, CONDENSED_SKILLS). Everything that names one of the old skills goes on working.
// It is also an example: copy it and make your own.
import type { ContentPack } from '@fukuro/rules'

const old = (...names: string[]) => names.map((name) => `skill.${name}`)
const knowledge = (...names: string[]) => old(...names.map((name) => `knowledge-${name}`))

export const CONDENSED_SKILLS: ContentPack = {
  name: 'condensed-skills',
  // Not in this game at all. Acrobatics is left out to be defined anew below.
  without: old('appraise', 'craft', 'perform', 'profession', 'acrobatics'),
  definitions: [
    { id: 'skill.athletics', name: 'Athletics', text: 'Climb, swim, and whatever else needs strong arms.', ability: 'str', armor: true, replaces: old('climb', 'swim') },
    { id: 'skill.acrobatics', name: 'Acrobatics', text: 'Balance, tumble, ride, fly, and slip out of tight spots.', ability: 'dex', armor: true, replaces: old('escape-artist', 'fly', 'ride') },
    { id: 'skill.thievery', name: 'Thievery', text: 'Other people\'s locks, traps and pockets.', ability: 'dex', armor: true, untrained: false, replaces: old('disable-device', 'sleight-of-hand') },
    { id: 'skill.persuasion', name: 'Persuasion', text: 'Get what you want by talking: kindly, falsely or loudly.', tags: ['talking'], ability: 'cha', replaces: old('bluff', 'diplomacy', 'disguise', 'intimidate') },
    { id: 'skill.wilderness', name: 'Wilderness', text: 'Tracks, animals, herbs and weather.', ability: 'wis', replaces: [...old('handle-animal', 'heal', 'survival'), ...knowledge('geography', 'nature')] },
    { id: 'skill.sorcery', name: 'Sorcery', text: 'Spells, magic things, and other worlds.', ability: 'int', untrained: 10, replaces: [...old('spellcraft', 'use-magic-device'), ...knowledge('arcana', 'planes')] },
    { id: 'skill.lore', name: 'Lore', text: 'Everything that can be read up on.', ability: 'int', untrained: 10, replaces: [...old('linguistics'), ...knowledge('dungeoneering', 'engineering', 'history', 'local', 'nobility', 'religion')] },
    // Perception, Sense Motive and Stealth stay as they are.
  ].map((data) => ({ data })),
}
