// Which recording sounds, how loud and how high. Only the arithmetic: `sound.ts` plays it. Recordings may be missing; then nothing sounds.
import { NO_LEVELS, type Levels, type SoundGroup } from '@fukuro/crpg'
import { parse } from 'yaml'
import { z } from 'zod'

const NotesSchema = z.strictObject({
  /** 1 is as recorded. */
  loud: z.number().min(0).max(4).optional(),
  /** 2 is twice as fast and an octave higher. */
  pitch: z.number().min(0.25).max(4).optional(),
  /** So much pitch and loudness differ each time: 0.1 is a tenth, up and down. */
  vary: z.number().min(0).max(0.5).optional(),
  /** Sounds like this one, with what is said here on top. */
  takes: z.string().optional(),
})
export type SoundNotes = z.infer<typeof NotesSchema>
/** Without a word about it, two steps are never quite the same. */
const VARY = 0.06

/** "step-stone-3" is the third take of "step-stone". */
export const nameOfTake = (take: string): string => take.replace(/-\d+$/, '') || take
/** The text of sounds.yaml. What makes no sense is left out and told. */
export function readSounds(text: string): { notes: Record<string, SoundNotes>; problems: string[] } {
  let written: unknown
  try { written = parse(text) ?? {} } catch (error) { return { notes: {}, problems: [(error as Error).message.split('\n')[0]!] } }
  if (typeof written !== 'object' || Array.isArray(written)) return { notes: {}, problems: ['it needs names of sounds, each with what is to be said about it'] }
  const [notes, problems]: [Record<string, SoundNotes>, string[]] = [{}, []]
  for (const [name, said] of Object.entries(written as object)) {
    const read = NotesSchema.safeParse(said ?? {})
    if (read.success) notes[name] = read.data
    else problems.push(...read.error.issues.map((issue) => `${[name, ...issue.path].join('.')}: ${issue.message}`))
  }
  return { notes, problems }
}

const FIRST_WORDS: Readonly<Record<string, SoundGroup>> = {
  step: 'steps', gear: 'steps',
  hit: 'fights', swing: 'fights', block: 'fights', shoot: 'fights', fall: 'fights', break: 'fights', smash: 'fights', trap: 'fights',
  cast: 'magic', magic: 'magic', level: 'magic',
}
/** The first word of a name says what it belongs to, as make-steps-and-blows-heard.md has it. */
export const groupOf = (name: string): SoundGroup => { const word = name.split('-')[0]!; return Object.hasOwn(FIRST_WORDS, word) ? FIRST_WORDS[word]! : 'places' }

export interface Take { take: string; loud: number; pitch: number }
export class SoundBook {
  readonly #takes = new Map<string, string[]>()
  readonly #notes: Readonly<Record<string, SoundNotes>>
  readonly #random: () => number
  /** How loud the mixer has everything. */
  levels: Levels = NO_LEVELS
  #last = new Map<string, string>()
  constructor(takes: readonly string[], notes: Readonly<Record<string, SoundNotes>> = {}, random: () => number = Math.random) {
    for (const take of takes) this.#takes.set(nameOfTake(take), [...(this.#takes.get(nameOfTake(take)) ?? []), take])
    this.#notes = notes
    this.#random = random
  }
  /** Goes from one to the other that it sounds like, as far as there are recordings. */
  #find(name: string): { takes: string[]; loud: number; pitch: number; vary: number } | null {
    let [loud, pitch, vary]: [number, number, number | undefined] = [1, 1, undefined]
    for (let [now, steps]: [string | undefined, number] = [name, 0]; now !== undefined && steps < 8; steps++) {
      const notes: SoundNotes = Object.hasOwn(this.#notes, now) ? this.#notes[now]! : {}
      loud *= notes.loud ?? 1
      pitch *= notes.pitch ?? 1
      vary ??= notes.vary
      const takes = notes.takes === undefined || notes.takes === now ? this.#takes.get(now) : undefined
      if (takes) return { takes, loud, pitch, vary: vary ?? VARY }
      now = notes.takes
    }
    return null
  }
  /** What the mixer says about a sound: about its group, about itself, and about what it borrows its recordings from. */
  level(name: string): number {
    let level = this.levels.groups[groupOf(name)] ?? 1
    for (let [now, steps]: [string | undefined, number] = [name, 0]; now !== undefined && steps < 8; steps++) {
      level *= this.levels.sounds[now] ?? 1
      const notes: SoundNotes = Object.hasOwn(this.#notes, now) ? this.#notes[now]! : {}
      if (notes.takes === now || (notes.takes === undefined && this.#takes.has(now))) break
      now = notes.takes
    }
    return level
  }
  /** Every sound that has recordings of its own. */
  get names(): string[] { return [...this.#takes.keys()] }
  has(name: string): boolean { return this.#find(name) !== null }
  /** The first one of these that somebody has recorded. */
  first(names: readonly string[]): string | null { return names.find((name) => this.has(name)) ?? null }
  takesOf(name: string): readonly string[] { return this.#find(name)?.takes ?? [] }
  /** One of its takes, never the same twice in a row. Null: nobody has recorded it. */
  pick(name: string): Take | null {
    const found = this.#find(name)
    if (!found) return null
    const free = found.takes.length > 1 ? found.takes.filter((it) => it !== this.#last.get(name)) : found.takes
    const take = free[Math.min(free.length - 1, Math.floor(this.#random() * free.length))]!
    this.#last.set(name, take)
    const some = () => 1 + (this.#random() * 2 - 1) * found.vary
    return { take, loud: found.loud * some(), pitch: found.pitch * some() }
  }
}

/** What a bed sounds like now: its loudness, or that and a low-pass in Hz. */
export type Bed = number | { loud: number; /** What is higher does not get through, such as a roof lets through of rain. In Hz. */ muffle?: number | undefined }
/** Makes a recording go round without a seam: its end lies over its beginning. */
export function goRound(channel: Float32Array, overlap: number): Float32Array<ArrayBuffer> {
  const over = Math.max(0, Math.min(overlap, Math.floor(channel.length / 2)))
  const length = channel.length - over
  const round = channel.slice(0, length) as Float32Array<ArrayBuffer>
  // Noise adds up by its power, so both shares are as strong together as one alone.
  for (let i = 0; i < over; i++) {
    const t = ((i + 0.5) / over) * (Math.PI / 2)
    round[i] = channel[i]! * Math.sin(t) + channel[length + i]! * Math.cos(t)
  }
  return round
}
