// The folder "interface" of a game: a folder for each look of its own, and beside them "symbols" and "items" with pictures for every look.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { layNames, type Cover } from '@fukuro/rules'
import { LayoutSchema, layLayouts, LineFileSchema, type Layout, type Line } from '@fukuro/game'
import { GLYPHS } from '@fukuro/ui/glyphs'
import { ITEM_ART } from '@fukuro/ui/item-art'
import { COLORS_OF_A_LOOK, EVERYWHERE, FONTS_OF_A_LOOK, FRAMES, pictureNames, SKIN_NAMES, type SkinName } from '@fukuro/ui/skins'
import { parse } from 'yaml'
import { z } from 'zod'
import { dirsOf, placesOf, type Where } from './layers.ts'

const PICTURE = /\.(webp|png|jpg|svg)$/
const FONT = /\.(woff2?|ttf|otf)$/
/** Folders with pictures for every look. No look can be called like this. */
const SHARED = ['symbols', 'items'] as const
const each = <Key extends string, Value extends z.ZodType>(keys: readonly Key[], value: Value) => z.strictObject(Object.fromEntries(keys.map((key) => [key, value.optional()])) as Record<Key, z.ZodOptional<Value>>)
// It is written into styles: no value may end its declaration.
const style = z.string().regex(/^[^;{}<>]+$/, 'a value as in styles, without ; { } < >')
const LookSchema = z.strictObject({
  name: z.string().min(1),
  doc: z.string().optional(),
  'based-on': z.enum(SKIN_NAMES).default('driftwood'),
  colors: each(COLORS_OF_A_LOOK, style).optional(),
  fonts: each(FONTS_OF_A_LOOK, style).optional(),
  slice: each(['big', 'small', 'plank', 'chosen'], z.number().int().positive()).optional(),
})
type Paths = Record<string, string>
export interface LookFolder {
  name: string
  doc?: string | undefined
  basedOn: SkinName
  colors?: Record<string, string> | undefined
  /** Families, or the path of a file. */
  fonts: Record<string, { family: string } | { file: string }>
  slice?: Record<string, number> | undefined
  frames: Paths
  symbols: Paths
  items: Paths
}
export interface InterfaceFolder { /** Who covers whom. */ covers?: Cover[]; looks: Record<string, LookFolder>; symbols: Paths; items: Paths; /** Lines that the game adds to pages. */ lines: Line[]; /** Where the pieces stand that are always on the screen. */ layout: Layout; problems: string[] }

const foldersIn = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((it) => it.isDirectory() && !it.name.startsWith('.')).map((it) => it.name).sort() : [])
/** The looks of a game, whether they can be read or not. */
export const lookNames = (where: Where): string[] => [...new Set(dirsOf(where).flatMap(foldersIn))].filter((name) => !(SHARED as readonly string[]).includes(name)).sort()
const among = (names: readonly string[]): string => ` There are: ${names.join(', ')}.`

/** One file with everything in it. What is wrong with it is said, and then it counts as empty. */
function fileIn<T>(dir: string, name: string, schema: z.ZodType<T>, empty: T, problems: string[]): T {
  const file = join(dir, name)
  if (!existsSync(file)) return empty
  try {
    const read = schema.safeParse(parse(readFileSync(file, 'utf8')) ?? empty)
    if (read.success) return read.data
    for (const { path: [first, ...path], message } of read.error.issues) problems.push(`interface/${name}: ${first === undefined ? '' : typeof first === 'number' ? `line ${first + 1}: ` : `${String(first)}: `}${path.length > 0 ? `${path.join('.')}: ` : ''}${message}`)
  } catch (error) { problems.push(`interface/${name}: ${(error as Error).message.split('\n')[0]!}`) }
  return empty
}
/** `items`: names of items in the rules, without "item.". Without them nobody asks whether a picture has a thing it belongs to. */
export function interfaceIn(where: Where, items?: ReadonlySet<string>): InterfaceFolder {
  const layers = placesOf(where).map(({ layer, dir }) => ({ layer, own: ofOneFolder(dir, items) }))
  if (layers.length === 1) return layers[0]!.own
  const looks = layNames(layers.map(({ layer, own }) => ({ layer, things: own.looks })), 'interface', SKIN_NAMES)
  // Pictures have the names of what they show, so a mod brings nothing new here.
  const pictures = (kind: 'symbols' | 'items') => Object.assign({}, ...layers.map(({ own }) => own[kind])) as Paths
  // Lines add up. The same name at the same place is the same line.
  const lines = layers.reduce<Line[]>((below, { own }) => [...below.filter((it) => !own.lines.some((o) => o.at === it.at && o.name === it.name)), ...own.lines], [])
  return { looks: looks.things, symbols: pictures('symbols'), items: pictures('items'), lines, layout: layLayouts(layers.map(({ own }) => own.layout)), covers: looks.covers, problems: [...layers.flatMap(({ own }) => own.problems), ...looks.faults] }
}
function ofOneFolder(dir: string, items?: ReadonlySet<string>): InterfaceFolder {
  const problems: string[] = []
  const say = (where: string, text: string) => { problems.push(`interface/${where}: ${text}`) }
  /** Pictures by name. `fits`: null, or what is wrong with a name. */
  const pictures = (where: string, fits: (name: string) => string | null): Paths => {
    const found: Paths = {}
    const folder = join(dir, where)
    if (!existsSync(folder)) return found
    for (const file of readdirSync(folder).filter((it) => !it.startsWith('.')).sort()) {
      const name = basename(file, extname(file))
      const wrong = !PICTURE.test(file) ? 'this is no picture. Those end with .webp, .png, .jpg or .svg.' : found[name] ? `there are two pictures "${name}".` : fits(name)
      if (wrong) say(`${where}/${file}`, wrong)
      else found[name] = join(folder, file)
    }
    return found
  }
  const symbol = (name: string) => (Object.hasOwn(GLYPHS, name) ? null : `no symbol is called "${name}".${among(Object.keys(GLYPHS))}`)
  const drawn = (name: string) => Object.hasOwn(ITEM_ART, name)
  const shared: InterfaceFolder = { looks: {}, problems, lines: fileIn(dir, 'lines.yaml', LineFileSchema, [], problems), layout: fileIn(dir, 'layout.yaml', LayoutSchema, {}, problems), symbols: pictures('symbols', symbol), items: pictures('items', (name) => (!items || items.has(name) || drawn(name) ? null : `there is no item.${name}.`)) }
  for (const id of lookNames(dir)) {
    const file = join(dir, id, 'look.yaml')
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) { say(id, 'only small letters, digits and hyphens.'); continue }
    if (!existsSync(file)) { say(id, 'there is no look.yaml in it.'); continue }
    let written: unknown
    try { written = parse(readFileSync(file, 'utf8')) } catch (error) { say(`${id}/look.yaml`, (error as Error).message.split('\n')[0]!); continue }
    const read = LookSchema.safeParse(written)
    if (!read.success) { for (const issue of read.error.issues) say(`${id}/look.yaml`, `${issue.path.join('.') || 'the file'}: ${issue.message}`); continue }
    const { 'based-on': basedOn, fonts = {}, colors, ...about } = read.data
    const names = pictureNames(basedOn)
    const letters: LookFolder['fonts'] = {}
    for (const [use, font] of Object.entries(fonts) as [string, string][]) {
      if (!FONT.test(font)) letters[use] = { family: font }
      else if (basename(font) === font && existsSync(join(dir, id, font))) letters[use] = { file: join(dir, id, font) }
      else say(`${id}/look.yaml`, `fonts.${use}: there is no file ${font} beside it.`)
    }
    shared.looks[id] = {
      ...about, basedOn, fonts: letters, ...(colors ? { colors: colors as Record<string, string> } : {}),
      frames: pictures(`${id}/frames`, (name) => (names.includes(name) ? null : `no part is called "${name}". Parts are ${[...FRAMES, 'cloth', ...EVERYWHERE].join(', ')}, and names can go on with a side and with -dim or -lit: ${names.slice(0, 4).join(', ')}.`)),
      symbols: pictures(`${id}/symbols`, symbol),
      items: pictures(`${id}/items`, (name) => (drawn(name) || shared.items[name] ? null : `the engine has no picture "${name}". One that belongs to every look goes into interface/items.`)),
    }
  }
  return shared
}
