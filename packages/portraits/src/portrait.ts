// What a portrait is: one picture, the square over the face, and more pictures of the same face.
import { z } from 'zod'

/** Pictures are 5 by 7, and at most this large. */
export const SIZE = { width: 800, height: 1120 }

/** Pictures are named after their bytes, so the same one is kept only once. */
export const PictureIdSchema = z.string().regex(/^[0-9a-f]{32}$/)
export const FrameSchema = z.strictObject({
  /** Left and top as shares of the picture, the side as a share of its width. */
  x: z.number().min(0).max(1), y: z.number().min(0).max(1), side: z.number().min(0.1).max(1),
})
export type Frame = z.infer<typeof FrameSchema>
export const PortraitSchema = z.strictObject({
  picture: PictureIdSchema,
  frame: FrameSchema,
  /** The same face in another state, by the id of a look. */
  looks: z.record(z.string(), PictureIdSchema).optional(),
  /** The look the player has chosen. */
  wearing: z.string().optional(),
  /** What the face looks like, in the words of the player. */
  words: z.string().max(2000).optional(),
})
export type Portrait = z.infer<typeof PortraitSchema>

const ColorSchema = z.string().regex(/^#[0-9a-f]{6}$/i)
/** What lies behind a face: one color, or one that turns into another, `down` from top to bottom, `up` the other way, or `out` from the middle. */
export const BackSchema = z.strictObject({ color: ColorSchema, to: ColorSchema.optional(), way: z.enum(['down', 'up', 'out']).optional() })
export type Back = z.infer<typeof BackSchema>
/** How far a head turns, in degrees. */
export const TURN = { least: -75, most: 75, step: 5, usual: 20 } as const
/** How high the camera is, in degrees: from below somebody looks mighty, from above harmless. */
export const TILT = { least: -30, most: 30, step: 2, usual: 0 } as const
/** How close one comes. */
export const ZOOM = { least: 0.7, most: 1.6, step: 0.05, usual: 1 } as const
/** Where the lamp stands, in degrees: around the face like the hand of a clock, with 0 above, and from beside the camera to behind the head. */
export const AROUND = { least: -180, most: 180, step: 5, usual: 35 } as const
export const BEHIND = { least: 0, most: 170, step: 5, usual: 45 } as const
export const LIGHT = '#ffeeda'
const LightSchema = z.strictObject({ around: z.number().min(AROUND.least).max(AROUND.most).optional(), behind: z.number().min(BEHIND.least).max(BEHIND.most).optional(), color: ColorSchema.optional() })
/** Nobody painted or brought a picture: the game takes one of the figure, and a new one when the figure changes. These are only the wishes for it, so all of them can be missing. */
export const DefaultPortraitSchema = z.strictObject({
  /** The id of an expression that figures know. One they do not know is a calm face. */
  expression: z.string().max(40).optional(),
  /** Degrees. 0 looks straight at you, more than 0 to the right of the picture. */
  turn: z.number().min(TURN.least).max(TURN.most).optional(),
  /** Degrees. Less than 0: the camera looks up at the face from below. */
  tilt: z.number().min(TILT.least).max(TILT.most).optional(),
  /** 2 would be twice as close as usual. */
  zoom: z.number().min(ZOOM.least).max(ZOOM.most).optional(),
  back: BackSchema.optional(),
  light: LightSchema.optional(),
})
export type DefaultPortrait = z.infer<typeof DefaultPortraitSchema>
/** What a creature can have. */
export const LikenessSchema = z.union([PortraitSchema, DefaultPortraitSchema])
export type Likeness = z.infer<typeof LikenessSchema>
export const isPainted = (likeness: Likeness | null | undefined): likeness is Portrait => Boolean(likeness && 'picture' in likeness)
/** Without what is as usual anyway. Null: nothing is left, so nobody has to write it down. */
export function wishesOf({ expression, turn, tilt, zoom, back, light = {} }: DefaultPortrait): DefaultPortrait | null {
  const own = <T,>(wishes: Record<string, [now: T | undefined, usual: T | undefined]>) => Object.fromEntries(Object.entries(wishes).flatMap(([key, [now, usual]]) => (now === undefined || now === usual ? [] : [[key, now]])))
  const lamp = own<number | string>({ around: [light.around, AROUND.usual], behind: [light.behind, BEHIND.usual], color: [light.color, LIGHT] })
  const wishes = own<unknown>({ expression: [expression, 'calm'], turn: [turn, TURN.usual], tilt: [tilt, TILT.usual], zoom: [zoom, ZOOM.usual], back: [back, undefined], light: [Object.keys(lamp).length > 0 ? lamp : undefined, undefined] })
  return Object.keys(wishes).length > 0 ? wishes : null
}

/** Pictures inside a file, by id. Only kinds of files that can't carry a program: no SVG. */
export type Pictures = Record<string, string>
const LARGEST = 3_000_000
const DATA = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/
export const isPicture = (text: unknown): text is string => typeof text === 'string' && text.length <= LARGEST && DATA.test(text)
/** Keeps what is a picture under a proper name and drops the rest. */
export const readPictures = (raw: unknown): Pictures =>
  typeof raw !== 'object' || raw === null ? {} : Object.fromEntries(Object.entries(raw).filter(([id, text]) => PictureIdSchema.safeParse(id).success && isPicture(text)))
export const picturesOf = (portrait: Likeness): string[] => !isPainted(portrait) ? [] : [...new Set([portrait.picture, ...Object.values(portrait.looks ?? {})])]
/** The pictures of some portraits, to be written into a file with them. */
export const packed = (portraits: Iterable<Likeness>, find: (id: string) => string | undefined): Pictures =>
  Object.fromEntries([...portraits].flatMap(picturesOf).flatMap((id) => { const picture = find(id); return picture ? [[id, picture]] : [] }))

export async function pictureId(picture: string): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Portraits need a page with a secure address (https, or this computer).')
  const bytes = Uint8Array.from(atob(picture.slice(picture.indexOf(',') + 1)), (c) => c.charCodeAt(0))
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return [...sum.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Where painters are asked to put the face, with the chest below it: there lies the name on the card of the party. */
export const USUAL_FRAME: Frame = { x: 0.11, y: 0.03, side: 0.78 }
/** Keeps the square inside the picture. */
export function fit({ x, y, side }: Frame): Frame {
  const size = Math.min(1, Math.max(0.2, side))
  const keep = (value: number, most: number) => Math.min(Math.max(0, value), Math.max(0, most))
  return { x: keep(x, 1 - size), y: keep(y, 1 - (size * SIZE.width) / SIZE.height), side: size }
}
/** Larger or smaller around its middle. */
export function resize(frame: Frame, side: number): Frame {
  const by = (Math.min(1, Math.max(0.2, side)) - frame.side) / 2
  return fit({ x: frame.x - by, y: frame.y - (by * SIZE.width) / SIZE.height, side })
}
/** The part of a picture of any shape that becomes the portrait. `along` moves it over the side that is too long: 0 is left or top, 1 is right or bottom. */
export function cut(width: number, height: number, along = 0.5): { x: number; y: number; width: number; height: number } {
  const ratio = SIZE.width / SIZE.height
  if (width / height > ratio) return { x: (width - height * ratio) * along, y: 0, width: height * ratio, height }
  return { x: 0, y: (height - width / ratio) * along, width, height: width / ratio }
}
