// What a hero can use up on themselves, just like that: potions, and whatever else has something in it and needs no aim. A new thing of that kind comes in by itself.
import type { Ability } from '@fukuro/crpg'
import type { Commander } from './commander.ts'

/** One for each sort of thing, by name. */
export const drinksOf = (commander: Pick<Commander, 'kitOf'>, who: string): Ability[] => commander.kitOf(who).filter((it) => it.shortcut.kind === 'potion').sort((a, b) => a.name.localeCompare(b.name))
