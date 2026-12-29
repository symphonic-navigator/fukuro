// The page of grounds: what the book of grounds says, with the look of each.
import type { GroundEntry, Pages } from '@fukuro/game'
import { isGlyph } from '@fukuro/ui'
import type { Studio } from '../studio.ts'

export function groundsPageOf({ desk }: Pick<Studio, 'desk'>): Pages['grounds'] {
  const grounds = desk!.grounds.map(({ look, glyph, ...it }): GroundEntry => {
    const color = (key: string) => (typeof look[key] === 'string' ? look[key] : null)
    return { ...it, glyph: glyph !== null && isGlyph(glyph) ? glyph : 'drop', color: color('color'), sign: color('sign') === null ? null : color('signColor') }
  })
  return { data: { grounds, now: grounds.find((it) => it.id === desk!.chosen)?.id ?? grounds[0]?.id ?? null }, orders: {} }
}
