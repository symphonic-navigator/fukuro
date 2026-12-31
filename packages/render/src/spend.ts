// What a picture may cost: what each level of quality spends, and which of it a player can set on their own. No graphics in here.
// Another setting: docs/cookbook/add-a-setting-of-quality.md
import type { Level, Quality } from './pace.ts'

export interface Spend {
  /** With FSR: the share of the window that is really drawn, on each side. */
  upscale: number
  /** Without FSR: pixels drawn per pixel of the styles, at most what the screen has. */
  scale: number
  /** Samples for each pixel, so that edges are smooth. The chip can do four or none. */
  samples: 0 | 4
  /** Colors with half the bytes. Only where places are plain: finer water reads the picture back, and that works with full colors alone. */
  slim: boolean
  /** How many shine at the same time: those near the camera. */
  lamps: number
  lampShadows: number
  /** Points on each side of the picture of shadows. 0: the sun throws none. */
  sunShadow: number
  /** How many pictures a shadow of the sun serves, while somebody in the picture moves and while nobody does. */
  every: readonly [moving: number, still: number]
  /** How often each point looks around for a corner. 0: no soft corners. */
  cornerSamples: number
  bloom: boolean
  /** The face of whoever one talks with moves while they speak: a second picture, small, thirty times a second. Without it: a photo. */
  faces: boolean
  /** What places, grounds and shows are built for: SPEND in their files. */
  art: Quality
}
export const LEVELS: Record<Level, Spend> = {
  frugal: { upscale: 0.5, scale: 0.6, samples: 4, slim: true, lamps: 3, lampShadows: 0, sunShadow: 1024, every: [2, 6], cornerSamples: 6, bloom: false, faces: false, art: 'low' },
  low: { upscale: 0.59, scale: 0.7, samples: 4, slim: true, lamps: 5, lampShadows: 0, sunShadow: 1024, every: [2, 4], cornerSamples: 8, bloom: false, faces: true, art: 'low' },
  medium: { upscale: 0.67, scale: 1, samples: 4, slim: false, lamps: 8, lampShadows: 0, sunShadow: 2048, every: [1, 3], cornerSamples: 16, bloom: false, faces: true, art: 'medium' },
  high: { upscale: 0.77, scale: 1.5, samples: 4, slim: false, lamps: 14, lampShadows: 2, sunShadow: 2048, every: [1, 3], cornerSamples: 16, bloom: true, faces: true, art: 'high' },
}
/** A quality of the player's own: the level it began with, and what is different. */
export interface OwnQuality { from: Level; own: Partial<Spend> }

/** One setting a player can change. The options go from the cheapest to the dearest, and those of the levels are among them. */
export interface SpendLine<K extends keyof Spend = keyof Spend> {
  id: K
  name: string
  group: string
  text: string
  options: readonly { value: Spend[K]; name: string }[]
  /** Whether it makes a difference together with the others. Without it: always. */
  counts?(spend: Spend, fsr: boolean): boolean
}
const line = <K extends keyof Spend>(id: K, group: string, name: string, text: string, options: readonly (readonly [Spend[K], string])[], counts?: SpendLine['counts']): SpendLine<K> =>
  ({ id, name, group, text, options: options.map(([value, words]) => ({ value, name: words })), ...(counts ? { counts } : {}) })
const shares = (list: readonly number[]) => list.map((n) => [n, `${Math.round(n * 100)} %`] as const)
const numbers = (list: readonly number[], none?: string) => list.map((n) => [n, n === 0 && none ? none : String(n)] as const)
const isPlain = ({ art }: Spend): boolean => art === 'low'
/** Whether the picture really has half the bytes. */
export const isSlim = (spend: Spend): boolean => spend.slim && isPlain(spend)
export const SPEND_LINES: readonly SpendLine[] = [
  line('upscale', 'Picture', 'Resolution', 'How much of the window is drawn, on each side. FSR enlarges it.', shares([0.4, 0.5, 0.59, 0.67, 0.77, 0.88, 1]), (_, fsr) => fsr),
  line('scale', 'Picture', 'Resolution', 'On each side. More than 100 % only counts on screens with very fine pixels.', shares([0.5, 0.6, 0.7, 0.85, 1, 1.25, 1.5, 2]), (_, fsr) => !fsr),
  line('samples', 'Picture', 'Smooth edges', 'Four samples for each pixel, or stairs along every edge.', [[0, 'No'], [4, 'Yes']]),
  line('slim', 'Picture', 'Depth of colors', 'Less to carry for the graphics chip. Soft changes of color may show steps.', [[true, 'Reduced'], [false, 'Full']], isPlain),
  line('lamps', 'Light', 'Lamps', 'So many shine at the same time, the nearest first.', numbers([1, 3, 5, 8, 11, 14, 20])),
  // No more than two: every shadow is one more texture for every material, and many graphics chips allow only sixteen.
  line('lampShadows', 'Light', 'Lamps with shadows', 'For each of them the scene is drawn again, in six directions.', numbers([0, 1, 2], 'None')),
  line('sunShadow', 'Light', 'Shadows of the sun', 'More points make the edges sharper.', numbers([0, 1024, 2048, 4096], 'None')),
  line('every', 'Light', 'New shadows of the sun', 'How often they are drawn anew.', [[[2, 6], 'Rarely'], [[2, 4], 'Every second picture'], [[1, 3], 'Every picture, fewer at rest'], [[1, 1], 'Every picture']]),
  line('cornerSamples', 'Effects', 'Soft corners', 'It gets darker where things meet. The number says how often each point looks around.', numbers([0, 6, 8, 16], 'None')),
  line('bloom', 'Effects', 'Bloom', 'What shines glows into the picture.', [[false, 'No'], [true, 'Yes']]),
  line('faces', 'People', 'Faces in conversations', 'Whoever you talk with looks at you, and the lips move with the voice.', [[false, 'Still'], [true, 'Moving']]),
  line('art', 'Places', 'Rock, water and grounds', 'How richly places are made, with reflections, mist, flames and guests.', [['low', 'Plain'], ['medium', 'Fine'], ['high', 'Rich']]),
]

export const spendLine = (id: string): SpendLine | null => SPEND_LINES.find((it) => it.id === id) ?? null
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
export const sameSpend = (a: Spend, b: Spend): boolean => SPEND_LINES.every(({ id }) => same(a[id], b[id]))
/** Which option it is. -1: none of them. */
export const optionAt = ({ options }: SpendLine, value: unknown): number => options.findIndex((it) => same(it.value, value))
export const spendOf = (of: Level | OwnQuality): Spend => (typeof of === 'string' ? LEVELS[of] : { ...LEVELS[of.from], ...of.own })
/** One option dearer or cheaper, or null: there is none. What is as the level says is not kept. */
export function turned(of: OwnQuality, id: string, by: 1 | -1): OwnQuality | null {
  const it = spendLine(id)
  const next = it?.options[optionAt(it, spendOf(of)[it.id]) + by]
  return it && next ? withOwn(of, it, next.value) : null
}
/** As the level says again. */
export function undone(of: OwnQuality, id: string): OwnQuality {
  const it = spendLine(id)
  return it ? withOwn(of, it, LEVELS[of.from][it.id]) : of
}
function withOwn({ from, own }: OwnQuality, { id }: SpendLine, value: unknown): OwnQuality {
  const { [id]: _, ...rest } = own
  return { from, own: same(value, LEVELS[from][id]) ? rest : { ...rest, [id]: value } }
}
/** What was kept, without anything that does not exist any more. Null: nothing of it can be used. */
export function ownQualityFrom(kept: unknown): OwnQuality | null {
  const { from, own } = (kept ?? {}) as { from?: unknown; own?: unknown }
  if (typeof from !== 'string' || !Object.hasOwn(LEVELS, from) || typeof own !== 'object' || own === null) return null
  const fits = Object.entries(own).filter(([id, value]) => { const it = spendLine(id); return it && optionAt(it, value) >= 0 && !same(value, LEVELS[from as Level][it.id]) })
  return fits.length > 0 ? { from: from as Level, own: Object.fromEntries(fits) } : null
}
/** For reports and measurements: "custom (high, Lamps 5, Bloom No)". */
export const ownWords = ({ from, own }: OwnQuality): string => `custom (${[from, ...SPEND_LINES.filter(({ id }) => id in own).map((it) => `${it.name}${it.id === 'scale' ? ' without FSR' : ''} ${it.options[optionAt(it, own[it.id])]?.name}`)].join(', ')})`
