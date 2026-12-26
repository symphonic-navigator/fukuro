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

/** Pictures inside a file, by id. Only kinds of files that can't carry a program: no SVG. */
export type Pictures = Record<string, string>
const LARGEST = 3_000_000
const DATA = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/
export const isPicture = (text: unknown): text is string => typeof text === 'string' && text.length <= LARGEST && DATA.test(text)
/** Keeps what is a picture under a proper name and drops the rest. */
export const readPictures = (raw: unknown): Pictures =>
  typeof raw !== 'object' || raw === null ? {} : Object.fromEntries(Object.entries(raw).filter(([id, text]) => PictureIdSchema.safeParse(id).success && isPicture(text)))
export const picturesOf = (portrait: Portrait): string[] => [...new Set([portrait.picture, ...Object.values(portrait.looks ?? {})])]
/** The pictures of some portraits, to be written into a file with them. */
export const packed = (portraits: Iterable<Portrait>, find: (id: string) => string | undefined): Pictures =>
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
