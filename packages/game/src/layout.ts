// Where the pieces stand that are always on the screen, and which of them a game does without: what stands in interface/layout.yaml.
// It becomes styles that lie above ours. The pieces themselves know nothing of it.
import { z } from 'zod'

export const PIECE_PLACES = ['top-left', 'top', 'top-right', 'left', 'right', 'bottom-left', 'bottom', 'bottom-right'] as const
export type PiecePlace = (typeof PIECE_PLACES)[number]
interface About {
  doc: string
  /** What it is in the styles. */
  css: readonly string[]
  places: readonly PiecePlace[]
  /** It is made of several things that can stand beside or below each other. */
  flows?: boolean
  /** What is hidden, if that is less than the whole piece. Null: a game can't do without it. */
  hides?: readonly string[] | null
  /** More that a place needs. */
  more?: string
  /** What is different inside of it when it stands in a column, so that six of them fit between top and bottom. */
  column?: Record<string, string>
  /** Only for whoever has a mouse: on a touch screen it is the only way to do these things. */
  mouse?: boolean
}
const pieces = <Name extends string>(them: Record<Name, About>): Record<Name, About> => them
const BOTTOM = ['bottom-left', 'bottom', 'bottom-right'] as const
export const PIECES = pieces({
  party: { doc: 'The faces of the party. In a fight: everybody but the one selected', css: ['.g-party', '.g-mates'], places: PIECE_PLACES, flows: true, more: 'align-items: center; gap: calc(0.6 * var(--u));', column: { '.g-hero.g-hero': 'width: calc(4 * var(--u));', '.g-hero.g-hero[data-on]': 'width: calc(4.7 * var(--u));', '.g-hero-name': 'font-size: calc(1 * var(--u));' } },
  bar: { doc: 'The action bar. In a fight with the name, the health and the actions of the one selected', css: ['.g-deck > .g-belts'], places: BOTTOM, more: 'width: min(calc(56 * var(--unit, 16px)), 96%);' },
  acting: { doc: 'The large picture of the one selected, in a fight', css: ['.g-deck > .g-acting'], places: PIECE_PLACES },
  orders: { doc: 'What the whole party can do. In a fight and in rounds with the button that ends the turn, which always stays', css: ['.g-deck > .g-ends'], places: PIECE_PLACES, hides: ['.g-ends > .g-orders'] },
  ready: { doc: 'The small sign that says whether the party is ready, if the game has preparations. What went wrong is said all the same', css: ['.g-ready-side'], places: [], hides: ['.g-ready-chip'] },
  turns: { doc: 'The order of turns in a fight', css: ['.g-order'], places: PIECE_PLACES, flows: true, more: 'align-items: center;' },
  score: { doc: 'The score, while a turn is written down. It lies in the place of the order of turns', css: ['.g-written'], places: ['top', 'bottom'], hides: null },
  quest: { doc: 'The quest the player follows', css: ['.g-quest'], places: PIECE_PLACES },
  minimap: { doc: 'The small map with its compass, while the party walks around. Players can turn it off for themselves', css: ['.g-minimap'], places: PIECE_PLACES },
  pointer: { doc: 'The needle on the ground and the float above the place where the quest goes on', css: ['.g-pointer'], places: [] },
  news: { doc: 'What has just happened: found, learned, a new quest', css: ['.news'], places: PIECE_PLACES },
  moment: { doc: 'What happens at this moment: a find, large, and plain words above the action bar. Only the find can be moved', css: ['.g-finds'], places: ['top', 'bottom'], hides: ['.g-finds', '.g-calls'] },
  banner: { doc: 'The large words when a fight begins and ends', css: ['.g-banner'], places: ['top', 'bottom'] },
  edge: { doc: 'The color around the edge of the picture during a fight', css: ['.g-edge'], places: [] },
  aim: { doc: 'The card about whom one aims at, with the chance', css: ['.g-aim'], places: PIECE_PLACES },
  hint: { doc: 'The words beside the pointer: what a click would do', css: ['.g-hint'], places: [] },
  keys: { doc: 'The line at the bottom that says what the keys do. The way to the menu always stays', css: ['.g-foot'], places: [], hides: ['.g-foot:not([data-plain]) > .ui-caps > [data-key]', '.g-foot:not([data-plain]) > .ui-caps > [data-control]:not([data-control=start])'], mouse: true },
  messages: { doc: 'Questions, and why something does not work', css: ['.g-messages'], places: PIECE_PLACES, hides: null },
})
export type PieceId = keyof typeof PIECES
export const PIECE_IDS = Object.keys(PIECES) as PieceId[]

const Placed = z.strictObject({
  at: z.string().optional(),
  /** In letters, to the right and down. */
  by: z.tuple([z.number().min(-60).max(60), z.number().min(-60).max(60)]).optional(),
  flow: z.enum(['row', 'column']).optional(),
  size: z.number().min(0.5).max(2).optional(),
  hide: z.boolean().optional(),
})
export interface PieceLayout { at?: PiecePlace | undefined; by?: [number, number] | undefined; flow?: 'row' | 'column' | undefined; size?: number | undefined; hide?: boolean | undefined }
export type Layout = Partial<Record<PieceId, PieceLayout>>

const pieceSchema = ({ places, flows, hides }: About) => Placed.superRefine((it, { addIssue }) => {
  const no = (field: string, message: string) => addIssue({ code: 'custom', path: [field], message })
  if (it.at !== undefined && !(places as readonly string[]).includes(it.at)) no('at', places.length === 0 ? 'this can only be hidden, it has no place of its own' : `it can stand at ${places.join(', ')}`)
  if (places.length === 0 && it.size !== undefined) no('size', 'this can only be hidden')
  if (it.by && it.at === undefined) no('by', 'it counts from a place: say one with "at"')
  if (it.flow && !flows) no('flow', 'it is one thing, there is nothing to line up')
  else if (it.flow && it.at === undefined) no('flow', 'it needs a place: say one with "at"')
  if (it.hide && hides === null) no('hide', 'the player could not go on without it')
}) as unknown as z.ZodType<PieceLayout>
export const LayoutSchema = z.strictObject(Object.fromEntries(PIECE_IDS.map((id) => [id, pieceSchema(PIECES[id]).optional()])) as Record<PieceId, z.ZodOptional<z.ZodType<PieceLayout>>>) as unknown as z.ZodType<Layout>

/** Layers on top of each other: whoever lies above says only what they want otherwise. */
export function layLayouts(layers: readonly Layout[]): Layout {
  const all: Layout = {}
  for (const layer of layers) for (const id of PIECE_IDS) if (layer[id]) all[id] = { ...all[id], ...layer[id] }
  return all
}

/** The measure of the window. `--u` may be another one inside of a piece. */
const U = 'var(--unit, 16px)'
/** From an edge of the window, past notches and the line that the Studio keeps at the top. */
const edge = (inset: string, letters: number, by: number) => `calc(var(${inset}, 0px) + ${letters} * ${U}${by === 0 ? '' : ` + ${by} * ${U}`})`
/** A distance, and one to go on from there. */
const from = (start: string, by: number) => (by === 0 ? start : `calc(${start} + ${by} * ${U})`)
const flowOf = (at: PiecePlace, flow?: 'row' | 'column'): 'row' | 'column' => flow ?? (at === 'left' || at === 'right' ? 'column' : 'row')
function placed({ at, by: [x, y] = [0, 0], flow }: PieceLayout, about: About): string {
  const [side, up] = [at!.endsWith('left') ? 'left' : at!.endsWith('right') ? 'right' : 'middle', at!.startsWith('top') ? 'top' : at!.startsWith('bottom') ? 'bottom' : 'middle']
  const styles = [
    'position: fixed !important; margin: 0; translate: none;',
    side === 'left' ? `left: ${edge('--g-left', 1.2, x)}; right: auto;` : side === 'right' ? `left: auto; right: ${edge('--g-right', 1.2, 0 - x)};` : `left: ${from('50%', x)}; right: auto;`,
    // Above the line with the keys. The middle is the one between that line and what the Studio keeps at the top.
    up === 'top' ? `top: ${edge('--g-top', 1.1, y)}; bottom: auto;` : up === 'bottom' ? `top: auto; bottom: ${edge('--g-bottom', 3.3, 0 - y)};` : `top: calc(50% + var(--g-top, 0px) / 2 - 1 * ${U}${y === 0 ? '' : ` + ${y} * ${U}`}); bottom: auto;`,
    side === 'middle' || up === 'middle' ? `transform: ${[side === 'middle' && 'translateX(-50%)', up === 'middle' && 'translateY(-50%)'].filter(Boolean).join(' ')};` : 'transform: none;',
  ]
  if (about.flows) styles.push(`flex-direction: ${flowOf(at!, flow)};`)
  if (about.more) styles.push(about.more)
  return styles.join(' ')
}
/** Small windows keep our places: everything has been tried there, and there is no room to spare. */
const ROOMY = 'html:not([data-room~=narrow]):not([data-room~=low]) .gui '
/** The class said twice counts more than our own rules for single rooms. */
const strong = (css: string): string => css.replace(/(\.[\w-]+)$/, '$1$1')
export function layoutCss(layout: Layout): string {
  const rules: string[] = []
  for (const id of PIECE_IDS) {
    const it = layout[id]
    if (!it) continue
    const about: About = PIECES[id]
    if (it.hide) {
      const rule = `${(about.hides ?? about.css).map((css) => `.gui ${css}`).join(', ')} { display: none !important }`
      rules.push(about.mouse ? `@media (pointer: fine) { ${rule} }` : rule)
    }
    const all = about.css.map((css) => ROOMY + strong(css)).join(', ')
    if (it.at) rules.push(`${all} { ${placed(it, about)} }`)
    if (it.at && about.column && flowOf(it.at, it.flow) === 'column') for (const [inside, styles] of Object.entries(about.column)) rules.push(`${about.css.map((css) => `${ROOMY}${strong(css)} ${inside}`).join(', ')} { ${styles} }`)
    if (it.size) rules.push(`${all} { --u: calc(${U} * ${it.size}) }`)
  }
  return rules.join('\n')
}
