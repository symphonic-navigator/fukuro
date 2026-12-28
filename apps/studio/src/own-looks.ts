// Makes the looks and pictures of the game known to the interface. Whoever asks for looks imports this first.
import own from 'virtual:interface'
import { layoutCss, type Layout, type Line } from '@fukuro/game'
import { addPicture, addSkin, type LoadFile, type OwnSkin, type PictureKind } from '@fukuro/ui'

type Loads = Record<string, LoadFile>
export interface OwnInterface {
  looks: Record<string, OwnSkin & { symbols: Loads; items: Loads }>
  symbols: Loads
  items: Loads
  /** Symbols of which only the shape counts. */
  tinted: { every: string[]; looks: Record<string, string[]> }
  /** Lines on pages, out of lines.yaml. */
  lines: Line[]
  /** Where the pieces stand that are always on the screen, out of layout.yaml. */
  layout: Layout
  problems: string[]
}
function add(look: string | null, kind: PictureKind, pictures: Loads, tinted: readonly string[] = []): void {
  for (const [name, load] of Object.entries(pictures)) addPicture(look, kind, name, { load, tinted: tinted.includes(name) })
}
add(null, 'symbols', own.symbols, own.tinted.every)
add(null, 'items', own.items)
for (const [id, { symbols, items, ...look }] of Object.entries(own.looks)) {
  addSkin(id, look)
  add(id, 'symbols', symbols, own.tinted.looks[id])
  add(id, 'items', items)
}
export const ownLines: readonly Line[] = own.lines
/** Where the pieces stand in this game, and the same as styles. */
export const ownPlaces: Layout = own.layout
export const ownLayout: string = layoutCss(ownPlaces)
export const lookProblems: readonly string[] = own.problems
