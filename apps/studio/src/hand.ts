// What somebody is about to put down: which way it stands, how large it is, its color, and how it is strewn. Chance belongs to the one who builds: what lies in the scene is written down thing by thing.
import type { PropView } from '@fukuro/render'
import type { Scene } from '@fukuro/crpg'

export interface Hand {
  /** In degrees. */
  turn: number
  scale: number
  tint?: string
  /** Anywhere, and not only in the middle of a square. */
  free: boolean
  /** Every one is turned another way and is a little larger or smaller. */
  mixed: boolean
  /** Dragging strews them: how far apart at least, and how far around the pointer, in squares. Null: every click puts one down. */
  strew: { gap: number; around: number } | null
}
export const EMPTY_HAND: Hand = { turn: 0, scale: 1, free: false, mixed: false, strew: null }
export type Chance = () => number
type At = [number, number]
export type PlacedProp = Scene['props'][number]

const round = (value: number, step: number) => Number((Math.round(value / step) * step).toFixed(3))
/** One of several kinds, as it will stand there. */
export interface Ready { asset: string; turn: number; scale: number; tint?: string }
export function readyFrom(assets: readonly string[], { turn, scale, tint, mixed }: Hand, chance: Chance): Ready {
  const asset = assets.length === 1 ? assets[0]! : assets[Math.min(assets.length - 1, Math.floor(chance() * assets.length))]!
  return { asset, turn: mixed ? round(chance() * 355, 5) : turn, scale: mixed ? Math.max(0.2, Math.min(5, round(scale * (0.8 + chance() * 0.4), 0.05))) : scale, ...(tint ? { tint } : {}) }
}
/** Where it goes when the pointer is here. */
export const placeFor = ([x, y]: At, { free }: Pick<Hand, 'free'>): At => (free ? [round(x, 0.05), round(y, 0.05)] : [Math.floor(x) + 0.5, Math.floor(y) + 0.5])
export const propOf = ({ asset, turn, scale, tint }: Ready, at: At, height: number): PlacedProp & PropView => ({ asset, at, ...(height === 0 ? {} : { height }), turn, scale, ...(tint ? { tint } : {}) })

/** Strews along a way: as many as find room, never closer together than `gap`. `taken`: what stands there already. */
export function strewn(from: At, to: At, { hand, assets, size, height, taken, chance }: { hand: Hand; assets: readonly string[]; size: readonly number[]; height: number; taken: readonly At[]; chance: Chance }): PlacedProp[] {
  const { gap, around } = hand.strew!
  const made: PlacedProp[] = []
  const far = Math.hypot(to[0] - from[0], to[1] - from[1])
  const steps = Math.max(1, Math.ceil(far / Math.max(0.25, gap / 2, around / 2)))
  // So often it is tried. More often finds hardly any more room.
  const tries = around === 0 ? 1 : Math.min(60, Math.ceil(6 * (around / gap) ** 2) + 2)
  for (let step = 1; step <= steps; step++) {
    const [x, y] = [from[0] + ((to[0] - from[0]) * step) / steps, from[1] + ((to[1] - from[1]) * step) / steps]
    for (let i = 0; i < tries; i++) {
      const [angle, out] = around === 0 ? [0, 0] : [chance() * 2 * Math.PI, Math.sqrt(chance()) * around]
      const at = placeFor([x + Math.cos(angle) * out, y + Math.sin(angle) * out], hand)
      if (at[0] < 0 || at[1] < 0 || at[0] > size[0]! || at[1] > size[1]!) continue
      if ([...taken, ...made.map((it) => it.at)].some((it) => Math.hypot(it[0]! - at[0], it[1]! - at[1]) < gap - 1e-6)) continue
      made.push(propOf(readyFrom(assets, hand, chance), at, height))
    }
  }
  return made
}
/** The thing here, seen from above: a house is taken by any of its corners, and what stands in front of it comes first. -1: none. */
export function propAt(props: readonly PlacedProp[], footprintOf: (asset: string) => { x: number; y: number }, x: number, y: number, among: (prop: PlacedProp) => boolean = () => true): number {
  let [found, least] = [-1, Infinity]
  props.forEach((prop, index) => {
    if (!among(prop)) return
    const [dx, dy] = [x - prop.at[0], y - prop.at[1]]
    const { x: wide, y: deep } = footprintOf(prop.asset)
    const angle = (prop.turn * Math.PI) / 180
    const inside = Math.abs(dx * Math.cos(angle) + dy * Math.sin(angle)) < wide * prop.scale && Math.abs(dy * Math.cos(angle) - dx * Math.sin(angle)) < deep * prop.scale
    if (!inside && Math.hypot(dx, dy) >= 0.5) return
    const size = Math.max(0.5, wide * prop.scale) * Math.max(0.5, deep * prop.scale)
    if (size < least) [found, least] = [index, size]
  })
  return found
}
/** How far apart things like these stand without growing into each other, to begin with. */
export function gapFor(assets: readonly { group: string; height?: number; footprint?: { blocks: string; x: number; y: number } }[]): number {
  const gaps = assets.map(({ group, height = 1, footprint }) => (group === 'tree' ? height * 0.6 : !footprint || footprint.blocks === 'none' ? 0.75 : Math.hypot(footprint.x, footprint.y) * 2 + 0.25))
  return Math.min(8, Math.ceil(Math.max(0.25, ...gaps) * 4) / 4)
}
