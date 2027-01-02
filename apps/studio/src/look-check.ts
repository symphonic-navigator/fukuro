// What definitions say about their looks, against what can be drawn. The rules carry these words along and never read them, so nobody else would see a typo.
// The words themselves: docs/cookbook/say-what-things-look-like.md.
import { SHIELDS } from '@fukuro/assets-base'
import { CLOTHES, CRACK_KINDS, EAR_KINDS, GLOW_KINDS, HERO_ASSETS, IRIS_KINDS, PUPIL_KINDS, SCALE_KINDS, SHEENS, TAIL_KINDS, WING_KINDS } from '@fukuro/assets-heroes'
import { SLIDERS } from '@fukuro/body'
import { GROUND_PAINTS, type Catalog, type GroundPaint } from '@fukuro/render'
import { closest, type Content } from '@fukuro/rules'
import { GLYPHS } from '@fukuro/ui/glyphs'
import { ITEM_ART } from '@fukuro/ui/item-art'
import { HELD } from './game/held.ts'

const isRecord = (it: unknown): it is Record<string, unknown> => typeof it === 'object' && it !== null && !Array.isArray(it)
const WORDS = { feature: ['glow', 'light', 'counts', 'looks', 'choices'], ancestry: ['beards', 'body', 'looks', 'choices', 'eyes', 'skins', 'hairs', 'cracks', 'painted'], item: ['held', 'picture', 'sounds'], slot: ['picture'], 'hero-kind': ['outfit', 'cloth'], ground: ['like', 'color', 'sign', 'signColor', 'steps', 'arrives', 'ends'] } as const
/** What people can have, for all of a people or to choose from. */
const GROWN = { ears: EAR_KINDS, tail: TAIL_KINDS, wings: WING_KINDS, iris: IRIS_KINDS, pupil: PUPIL_KINDS, eyeGlow: GLOW_KINDS, scales: SCALE_KINDS, cracks: CRACK_KINDS, scaleSheen: SHEENS.map((id) => ({ id })) } as const
/** These are colors. */
const DYED = ['wingColor', 'tailColor', 'scaleColor', 'crackColor', 'claws']
/** What a people can leave to each of them. */
const CHOSEN = ['ears', 'tail', 'iris', 'pupil', 'eyeGlow', 'scales', 'cracks']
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
  const ids = (word: string) => (GROWN as Record<string, readonly { id: string }[]>)[word]?.map((one) => one.id) ?? []
  /** What a people or a feature says about somebody's looks. */
  const somebody = (id: string, path: string, { looks, choices }: Record<string, unknown>) => {
    if (isRecord(looks)) for (const [word, one] of Object.entries(looks)) {
      if (word in GROWN) oneOf(id, `${path}.looks.${word}`, one, ids(word), 'there is nothing called')
      else if (!DYED.includes(word)) oneOf(id, `${path}.looks`, word, [...Object.keys(GROWN), ...DYED], 'all of them cannot share')
      else if (!COLOR.test(String(one))) faults.push(`${id}: ${path}.looks.${word}: "${String(one)}" is no color. Write it like "#8fae3a".`)
    }
    if (isRecord(choices)) for (const [word, all] of Object.entries(choices)) { oneOf(id, `${path}.choices`, word, CHOSEN, 'nobody can choose'); if (CHOSEN.includes(word)) for (const one of [all].flat()) oneOf(id, `${path}.choices.${word}`, one, ids(word), 'there is nothing called') }
  }
  for (const it of content.all()) {
    const { id } = it
    const kind = id.slice(0, id.indexOf('.'))
    const { glyph, look } = it as { glyph?: unknown; look?: unknown }
    if (glyph !== undefined) oneOf(id, 'glyph', glyph, Object.keys(GLYPHS), 'nobody has drawn a symbol')
    if (kind === 'hero') { const { looks } = it as { looks?: Record<string, string> }; if (looks?.['figure'] !== undefined) oneOf(id, 'looks.figure', looks['figure'], figures, 'there is no figure') }
    if (kind === 'feature') for (const [word, line] of Object.entries((it as { asks?: Record<string, { look?: unknown }> }).asks ?? {})) if (isRecord(line.look)) {
      for (const key of Object.keys(line.look)) oneOf(id, `asks.${word}.look.${key}`, key, ['looks', 'choices'], 'a line has no word')
      somebody(id, `asks.${word}.look`, line.look)
    }
    if (!isRecord(look)) continue
    if (kind === 'feature') somebody(id, 'look', look)
    const words = (WORDS as Record<string, readonly string[]>)[kind]
    if (words) for (const word of Object.keys(look)) oneOf(id, `look.${word}`, word, words, `a ${kind} has no word`)
    // What figures without sliders can wear or be is up to the figure.
    if (kind === 'creature' && look['asset'] !== undefined) oneOf(id, 'look.asset', look['asset'], figures, 'there is no figure')
    if (kind === 'creature' && look['cries'] !== undefined) {
      const burnt = isRecord(look['cries']) ? look['cries']['burnt'] : undefined
      if (!Array.isArray(burnt) || burnt.length < 1 || burnt.length > 2 || burnt.some((it) => typeof it !== 'string')) faults.push(`${id}: look.cries: write one or two lines, { burnt: ["Hot! Hot!", "Oh."] }.`)
    }
    if (kind !== 'creature' && look['outfit'] !== undefined) oneOf(id, 'look.outfit', look['outfit'], outfits, 'there are no clothes')
    if (kind === 'item' && look['held'] !== undefined) oneOf(id, 'look.held', look['held'], content.item(id).armor?.kind === 'shield' ? SHIELDS : Object.keys(HELD), 'no figure can hold')
    if ((kind === 'item' || kind === 'slot') && look['picture'] !== undefined) oneOf(id, 'look.picture', look['picture'], drawn, 'there is no picture')
    if (kind === 'feature' && look['light'] !== undefined && !COLOR.test(String(look['light']))) faults.push(`${id}: look.light: "${String(look['light'])}" is no color. Write it like "#cfeaff".`)
    if (kind === 'ground') {
      if (look['ends'] !== undefined) oneOf(id, 'look.ends', look['ends'], ['burnt'], 'nobody can end')
      for (const word of ['like', 'sign']) if (look[word] !== undefined) oneOf(id, `look.${word}`, look[word], [...GROUND_PAINTS, ...paints].map((it) => it.name), 'nobody has painted a ground')
      for (const word of ['color', 'signColor']) if (look[word] !== undefined && !COLOR.test(String(look[word]))) faults.push(`${id}: look.${word}: "${String(look[word])}" is no color. Write it like "#3a2a12".`)
    }
    if (kind === 'ancestry') {
      somebody(id, 'look', look)
      for (const word of ['eyes', 'skins', 'hairs', 'cracks']) if (look[word] !== undefined) for (const one of [look[word]].flat()) if (!COLOR.test(String(one)) && !(word === 'cracks' && one === 'none')) faults.push(`${id}: look.${word}: "${String(one)}" is no color. Write it like "#8fae3a".`)
    }
    if (kind === 'ancestry' && isRecord(look['body'])) for (const slider of Object.keys(look['body'])) oneOf(id, 'look.body', slider, sliders, 'there is no slider')
  }
  return faults
}
