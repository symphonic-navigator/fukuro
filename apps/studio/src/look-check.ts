// What definitions say about their looks, against what can be drawn. The rules carry these words along and never read them, so nobody else would see a typo.
// The words themselves: docs/cookbook/say-what-things-look-like.md.
import { SHIELDS } from '@fukuro/assets-base'
import { CLOTHES, HERO_ASSETS } from '@fukuro/assets-heroes'
import { SLIDERS } from '@fukuro/body'
import type { Catalog } from '@fukuro/render'
import { closest, type Content } from '@fukuro/rules'
import { GLYPHS } from '@fukuro/ui/glyphs'
import { ITEM_ART } from '@fukuro/ui/item-art'
import { HELD } from './game/held.ts'

const isRecord = (it: unknown): it is Record<string, unknown> => typeof it === 'object' && it !== null && !Array.isArray(it)
const WORDS = { feature: ['glow'], ancestry: ['beards', 'body'], item: ['held', 'picture'], slot: ['picture'], 'hero-kind': ['outfit', 'cloth'] } as const
/** `pictures`: names of items the game has drawn itself. */
export function lookFaults(content: Content, catalog: Catalog, pictures: readonly string[] = []): string[] {
  const faults: string[] = []
  const figures = new Set([...catalog.assets.values(), ...HERO_ASSETS].filter((it) => it.group === 'figure').map((it) => it.id))
  const drawn = [...Object.keys(ITEM_ART), ...pictures]
  const outfits = CLOTHES.map((it) => it.id as string)
  const sliders = SLIDERS.map((it) => it.key)
  const oneOf = (id: string, path: string, word: unknown, all: Iterable<string>, what: string) => {
    const names = [...all]
    if (names.includes(String(word))) return
    const guess = closest(String(word), names)
    faults.push(`${id}: ${path}: ${what} "${String(word)}"${guess ? `, did you mean "${guess}"?` : `. There are: ${names.join(', ')}.`}`)
  }
  for (const it of content.all()) {
    const { id } = it
    const kind = id.slice(0, id.indexOf('.'))
    const { glyph, look } = it as { glyph?: unknown; look?: unknown }
    if (glyph !== undefined) oneOf(id, 'glyph', glyph, Object.keys(GLYPHS), 'nobody has drawn a symbol')
    if (kind === 'hero') { const { looks } = it as { looks?: Record<string, string> }; if (looks?.['figure'] !== undefined) oneOf(id, 'looks.figure', looks['figure'], figures, 'there is no figure') }
    if (!isRecord(look)) continue
    const words = (WORDS as Record<string, readonly string[]>)[kind]
    if (words) for (const word of Object.keys(look)) oneOf(id, `look.${word}`, word, words, `a ${kind} has no word`)
    // What figures without sliders can wear or be is up to the figure.
    if (kind === 'creature' && look['asset'] !== undefined) oneOf(id, 'look.asset', look['asset'], figures, 'there is no figure')
    if (kind !== 'creature' && look['outfit'] !== undefined) oneOf(id, 'look.outfit', look['outfit'], outfits, 'there are no clothes')
    if (kind === 'item' && look['held'] !== undefined) oneOf(id, 'look.held', look['held'], content.item(id).armor?.kind === 'shield' ? SHIELDS : Object.keys(HELD), 'no figure can hold')
    if ((kind === 'item' || kind === 'slot') && look['picture'] !== undefined) oneOf(id, 'look.picture', look['picture'], drawn, 'there is no picture')
    if (kind === 'ancestry' && isRecord(look['body'])) for (const slider of Object.keys(look['body'])) oneOf(id, 'look.body', slider, sliders, 'there is no slider')
  }
  return faults
}
