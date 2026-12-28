// The files of body, clothes and hair: a description as JSON, and behind it numbers and pictures.

const KINDS = { i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, u32: Uint32Array, f32: Float32Array } as const
type Kind = keyof typeof KINDS
type Numbers = Int8Array | Uint8Array | Int16Array | Uint16Array | Uint32Array | Float32Array
/** Where numbers lie behind the description. With `times` they are fractions, written as whole numbers. */
export interface Slice { at: number; count: number; as: Kind; times?: number }
export type Vec = [number, number, number]

/** What both kinds of files have: points that belong together, the corners made of them, and which bones move them. */
export interface Skin {
  /** Points. Corners are more: a point has several where the picture has a seam. */
  points: number
  /** Which point a corner is. */
  point: Slice
  /** Place in the picture, two for each corner, 0 to 65535. */
  uv: Slice
  /** Three corners for each triangle. */
  triangles: Slice
  /** Four bones for each point, and how much each moves it, 255 together. */
  bones: Slice
  weights: Slice
}
export interface BodyInfo extends Skin {
  kind: 'body'
  version: 1
  /** The same points twice: where they are on the woman, and on the man. */
  woman: Slice
  man: Slice
  /** What a slider does when it is at 1: how far some points move. */
  shapes: Record<string, { points: Slice; woman: Slice; man: Slice }>
  /** Bones, parents first (-1: none), and where they are. Each turns around its place, and all of them are unturned in the body as it is in the file. */
  skeleton: { names: string[]; parents: number[]; woman: Vec[]; man: Vec[]; /** The points around a bone that carry it along, the same number for each. */ around: Slice; share: Slice }
  /** Where the fingers close around something, how a thing held there points, and where the edge of a blade looks. As the body stands in the file, on the right. */
  grip: { woman: GripPlace; man: GripPlace }
  /** Usual colors in the pictures, so that other ones can take their place. Linear, 0 to 1. */
  usual: Record<'woman' | 'man', Record<'skin' | 'iris' | 'brow' | 'cloth', Vec>>
  /** Movements for the body in the file. Turns are four numbers for each time, of the bone against its parent. */
  clips: Record<string, { seconds: number; times: Slice; turns: Record<string, Slice>; hips?: Slice }>
  /** Fewer triangles, for each pair of clothes and hair, "clothes+hair". Either can be empty. */
  simple: Record<string, Record<Simple, Slice>>
  pictures: Record<'womanColor' | 'manColor' | 'womanNormal' | 'manNormal' | /** Red: cloth on the woman, green: on the man, blue: eyes. */ 'cloth' | /** Red: brows of the woman, green: of the man, blue: iris. */ 'face', Slice> & Partial<Record</** Around the head. Red and green: which way wrinkles bend the skin, blue: how deep one is in them. */ 'wrinkles' | /** Around the head. Red: freckles, green: spots of age, blue: shaved hair. */ 'marks', Slice>>
}
/** Some pictures are wrapped around the head like a paper around a can: how high it stands on the woman, and how far in front of the bones its middle is. Its left and right edge meet at the back. */
export const HEAD = { bottom: 1.4, top: 1.76, middle: -0.01 } as const
export interface GripPlace { at: Vec; up: Vec; edge: Vec }
/** Fewer triangles: `middle` for people of the size they have while playing, `far` for a crowd. */
export type Simple = 'middle' | 'far'
export interface WornInfo extends Skin {
  kind: 'clothes' | 'hair'
  version: 1
  name: string
  /** Where the points are on the woman of the body file. */
  place: Slice
  /** Points of the body that carry each point along, the same number for each, and how much, 255 together. */
  near: Slice
  share: Slice
  /** One bit for each triangle of the body: 1 if it still shows. */
  shows: Slice
  /** Hair that leaves a part of the head shaved: how dark that is, 0 to 1. */
  shaved?: number
  usual: Vec[]
  /** Triangles that can be seen at all, from outside and in any pose. */
  seen: Slice
  simple: Record<Simple, Slice>
  /** Color, normals, masks (first color, second color, where there is anything at all), and roughness and metal. */
  pictures: { color: Slice; normal: Slice; mask: Slice; metal?: Slice }
}
export type Info = BodyInfo | WornInfo

const MAGIC = 0x59444246 // "FBDY"
export class BodyFile<T extends Info = Info> {
  readonly info: T
  readonly #bytes: ArrayBuffer
  readonly #start: number
  constructor(bytes: ArrayBuffer) {
    const view = new DataView(bytes)
    if (bytes.byteLength < 8 || view.getUint32(0, true) !== MAGIC) throw new Error('this is no file of a body')
    const length = view.getUint32(4, true)
    this.info = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 8, length))) as T
    if (this.info.version !== 1) throw new Error(`this file of a body has version ${String(this.info.version)}, and only 1 is known`)
    this.#bytes = bytes
    this.#start = 8 + length
  }
  /** The numbers as they lie there. */
  raw<A extends Numbers = Numbers>({ at, count, as }: Slice): A { return new KINDS[as](this.#bytes, this.#start + at, count) as A }
  /** The numbers they stand for. */
  numbers(slice: Slice): Float32Array {
    const [raw, times] = [this.raw(slice), slice.times ?? 1]
    return Float32Array.from(raw, (n) => n * times)
  }
  picture(slice: Slice): Uint8Array<ArrayBuffer> { return new Uint8Array(this.#bytes, this.#start + slice.at, slice.count) }
}

/** Collects numbers and pictures and makes a file of them. */
export class FileWriter {
  #parts: Uint8Array[] = []
  #size = 0
  #put(bytes: Uint8Array): number {
    const at = this.#size
    const padded = new Uint8Array(Math.ceil(bytes.byteLength / 4) * 4)
    padded.set(bytes)
    this.#parts.push(padded)
    this.#size += padded.byteLength
    return at
  }
  put(numbers: ArrayLike<number>, as: Kind, times?: number): Slice {
    const data = new KINDS[as](Array.from(numbers, (n) => (times ? Math.round(n / times) : n)))
    return { at: this.#put(new Uint8Array(data.buffer)), count: data.length, as, ...(times ? { times } : {}) }
  }
  picture(bytes: Uint8Array): Slice { return { at: this.#put(bytes), count: bytes.byteLength, as: 'u8' } }
  file(info: Info): Uint8Array<ArrayBuffer> {
    const plain = new TextEncoder().encode(JSON.stringify(info))
    const text = new Uint8Array(Math.ceil(plain.length / 4) * 4).fill(32)
    text.set(plain)
    const all = new Uint8Array(8 + text.length + this.#size)
    new DataView(all.buffer).setUint32(0, MAGIC, true)
    new DataView(all.buffer).setUint32(4, text.length, true)
    all.set(text, 8)
    let at = 8 + text.length
    for (const part of this.#parts) { all.set(part, at); at += part.byteLength }
    return all
  }
}
