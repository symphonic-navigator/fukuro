// What definitions say about their looks, against what can be drawn. The rules carry these words along and never read them, so nobody else would see a typo.
// The words themselves: docs/cookbook/say-what-things-look-like.md.
import { SHIELDS } from '@fukuro/assets-base'
import { CLOTHES, EAR_KINDS, GLOW_KINDS, HERO_ASSETS, IRIS_KINDS, PUPIL_KINDS, TAIL_KINDS, WING_KINDS } from '@fukuro/assets-heroes'
import { SLIDERS } from '@fukuro/body'
import { GROUND_PAINTS, type Catalog, type GroundPaint } from '@fukuro/render'
import { closest, type Content } from '@fukuro/rules'
import { GLYPHS } from '@fukuro/ui/glyphs'
import { ITEM_ART } from '@fukuro/ui/item-art'
import { HELD } from './game/held.ts'

const isRecord = (it: unknown): it is Record<string, unknown> => typeof it === 'object' && it !== null && !Array.isArray(it)
const WORDS = { feature: ['glow', 'light', 'counts'], ancestry: ['beards', 'body', 'looks', 'choices', 'eyes', 'painted'], item: ['held', 'picture', 'sounds'], slot: ['picture'], 'hero-kind': ['outfit', 'cloth'], ground: ['like', 'color', 'sign', 'signColor', 'steps', 'arrives'] } as const
/** What people can have, for all of a people or to choose from. */
const GROWN = { ears: EAR_KINDS, tail: TAIL_KINDS, wings: WING_KINDS, iris: IRIS_KINDS, pupil: PUPIL_KINDS, eyeGlow: GLOW_KINDS } as const
/** What a people can leave to each of them. */
const CHOSEN = ['ears', 'tail', 'iris', 'pupil', 'eyeGlow']
const COLOR = /^#[0-9a-f]{6}$/i
/** `pictures`: names of items the game has drawn itself. `paints`: how its own ground looks. */
export function lookFaults(content: Content, catalog: Catalog, pictures: readonly string[] = [], paints: readonly Pick<GroundPaint, 'name'>[] = []): string[] {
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
    if (kind === 'feature' && look['light'] !== undefined && !COLOR.test(String(look['light']))) faults.push(`${id}: look.light: "${String(look['light'])}" is no color. Write it like "#cfeaff".`)
    if (kind === 'ground') {
      for (const word of ['like', 'sign']) if (look[word] !== undefined) oneOf(id, `look.${word}`, look[word], [...GROUND_PAINTS, ...paints].map((it) => it.name), 'nobody has painted a ground')
      for (const word of ['color', 'signColor']) if (look[word] !== undefined && !COLOR.test(String(look[word]))) faults.push(`${id}: look.${word}: "${String(look[word])}" is no color. Write it like "#3a2a12".`)
    }
    if (kind === 'ancestry') {
      const { looks, choices, eyes } = look
      const ids = (word: string) => (GROWN as Record<string, readonly { id: string }[]>)[word]?.map((one) => one.id) ?? []
      if (isRecord(looks)) for (const [word, one] of Object.entries(looks)) { if (word in GROWN) oneOf(id, `look.looks.${word}`, one, ids(word), 'there is nothing called'); else if (word !== 'wingColor' && word !== 'tailColor') oneOf(id, 'look.looks', word, [...Object.keys(GROWN), 'wingColor', 'tailColor'], 'all of a people cannot share') }
      if (isRecord(choices)) for (const [word, all] of Object.entries(choices)) { oneOf(id, 'look.choices', word, CHOSEN, 'nobody can choose'); if (CHOSEN.includes(word)) for (const one of [all].flat()) oneOf(id, `look.choices.${word}`, one, ids(word), 'there is nothing called') }
      if (eyes !== undefined) for (const one of [eyes].flat()) if (!COLOR.test(String(one))) faults.push(`${id}: look.eyes: "${String(one)}" is no color. Write it like "#8fae3a".`)
    }
    if (kind === 'ancestry' && isRecord(look['body'])) for (const slider of Object.keys(look['body'])) oneOf(id, 'look.body', slider, sliders, 'there is no slider')
  }
  return faults
}
