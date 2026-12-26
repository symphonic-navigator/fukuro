// A portrait card: a PNG that shows the portrait and carries the character in a text chunk. Every program can show it, Fukuro can read it.
import { z } from 'zod'
import { PortraitSchema, readPictures, type Pictures, type Portrait } from './portrait.ts'

export interface Card {
  name: string
  portrait: Portrait
  pictures: Pictures
  /** The character, in the form of the game that wrote it. That game checks it. */
  character?: unknown
}
const CardSchema = z.object({ format: z.literal('fukuro-portrait-card'), name: z.string().max(200), portrait: PortraitSchema, pictures: z.unknown(), character: z.unknown().optional() })
const KEYWORD = 'fukuro\0'
const LARGEST = 24_000_000
const HEAD = 33 // The signature and the first chunk, which has to stay the first.

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n >>> 0
})
function checksum(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const b of bytes) c = TABLE[(c ^ b) & 255]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
// The chunk holds only Latin letters, so the text is packed as base64.
function pack(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let letters = ''
  for (let i = 0; i < bytes.length; i += 0x8000) letters += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(letters)
}
const unpack = (text: string): string => new TextDecoder().decode(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)))
const isPng = (bytes: Uint8Array): boolean => bytes.length > HEAD + 12 && new DataView(bytes.buffer, bytes.byteOffset).getUint32(0) === 0x89504e47

export function writeCard(png: Uint8Array, card: Card): Uint8Array<ArrayBuffer> {
  if (!isPng(png)) throw new Error('a card needs a PNG')
  const body = new TextEncoder().encode(`tEXt${KEYWORD}${pack(JSON.stringify({ format: 'fukuro-portrait-card', ...card }))}`)
  const file = new Uint8Array(png.length + body.length + 8)
  const view = new DataView(file.buffer)
  file.set(png.subarray(0, HEAD))
  view.setUint32(HEAD, body.length - 4)
  file.set(body, HEAD + 4)
  view.setUint32(HEAD + 4 + body.length, checksum(body))
  file.set(png.subarray(HEAD), HEAD + 8 + body.length)
  return file
}
/** What a card carries, or null if this is an ordinary picture. */
export function readCard(bytes: Uint8Array): Card | null {
  if (!isPng(bytes)) return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  for (let at = 8; at + 12 <= bytes.length;) {
    const size = view.getUint32(at)
    const kind = String.fromCharCode(...bytes.subarray(at + 4, at + 8))
    if (kind === 'tEXt' && size <= LARGEST && at + 8 + size <= bytes.length) {
      const text = new TextDecoder('latin1').decode(bytes.subarray(at + 8, at + 8 + size))
      if (text.startsWith(KEYWORD)) return parse(text.slice(KEYWORD.length))
    }
    at += size + 12
  }
  return null
}
function parse(text: string): Card | null {
  try {
    const read = CardSchema.safeParse(JSON.parse(unpack(text)))
    if (!read.success) return null
    const { name, portrait, character } = read.data
    const pictures = readPictures(read.data.pictures)
    return pictures[portrait.picture] ? { name, portrait, pictures, ...(character === undefined ? {} : { character }) } : null
  } catch {
    return null
  }
}
