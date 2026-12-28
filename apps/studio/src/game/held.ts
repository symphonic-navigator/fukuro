// On its own, so that the checks can read it without the interface.
import type { GlyphName } from '@fukuro/ui/glyphs'

/** What figures can hold, and the sign for it. */
export const HELD: Record<string, GlyphName> = {
  greatsword: 'greatsword', falchion: 'sword', dagger: 'dagger', greataxe: 'greataxe', axe: 'axe', sword: 'sword', hammer: 'hammer', club: 'mace', mace: 'mace', flail: 'mace', glaive: 'spear', spear: 'spear', staff: 'staff', crossbow: 'crossbow', bow: 'bow', sling: 'sling', 'fishing-rod': 'staff',
  // A glove, for example: a weapon, and the hand stays free.
  nothing: 'fist',
}
