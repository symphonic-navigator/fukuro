// The page of the quality while it is open. What the player looks at and what the picture is drawn with are two things, as with the levels of
// difficulty. But a line that is turned counts at once, so that one sees what it does and what it costs.
import { LEVELS, turned, undone, type Level, type OwnQuality } from '@fukuro/render'
import type { QualityName } from '../settings.ts'

/** From the dearest to the cheapest. */
export const QUALITIES: readonly { id: Level | 'auto'; name: string; note: string; text: string }[] = [
  { id: 'auto', name: 'Automatic', note: 'Follows your computer', text: 'Begins high. When the picture stutters it gets a little smaller first, and only then goes a level down.' },
  { id: 'high', name: 'High', note: '', text: 'Everything there is: many lamps, shadows of the nearest ones, a glow around what shines.' },
  { id: 'medium', name: 'Medium', note: '', text: 'Nearly the same picture for less than half the work. Lamps throw no shadows.' },
  { id: 'low', name: 'Low', note: '', text: 'For weak graphics chips. Plainer rock, water and grounds, and fewer lamps.' },
  { id: 'frugal', name: 'Frugal', note: 'For tablets', text: 'The least that still looks like the place.' },
]
export const qualityName = (id: QualityName): string => QUALITIES.find((it) => it.id === id)?.name ?? 'Custom'

export interface TuningOptions {
  /** What the picture is drawn with, and the player's own, which is kept while they use another. */
  taken: () => { quality: QualityName; ownQuality: OwnQuality | null }
  /** Where the automatic quality is now. */
  now: () => Level
  set: (part: { quality?: QualityName; ownQuality?: OwnQuality | null }) => void
  changed: () => void
  say: (text: string) => void
  done: () => void
}
export class Tuning {
  /** Which one is looked at. */
  at: QualityName
  #o: TuningOptions
  constructor(options: TuningOptions) {
    this.#o = options
    this.at = options.taken().quality
  }
  get own(): OwnQuality | null { return this.#o.taken().ownQuality }
  /** The picture is drawn with exactly this. */
  get current(): boolean { return this.at === this.#o.taken().quality }
  /** What the lines show: a level, with what the player has changed in it. */
  get shown(): OwnQuality {
    if (this.at === 'own') return this.own ?? { from: this.#o.now(), own: {} }
    return { from: this.at === 'auto' ? this.#o.now() : this.at, own: {} }
  }
  has(id: string): id is QualityName { return id === 'auto' || Object.hasOwn(LEVELS, id) || (id === 'own' && this.own !== null) }
  look(id: string): void {
    if (!this.has(id)) return this.#o.say('Change anything in a level, and it is your own.')
    if (id === this.at) return
    this.at = id
    this.#o.changed()
  }
  /** The light of the keys or a controller is on a level: it is looked at. On anything else nothing happens. */
  lightOn(about: string): void { if (this.has(about)) this.look(about) }
  turn(id: string, by: 1 | -1): void {
    const next = turned(this.shown, id, by)
    if (next) this.#put(next)
  }
  undo(id: string): void { if (this.at === 'own') this.#put(undone(this.shown, id)) }
  undoAll(): void { if (this.at === 'own') this.#put({ from: this.shown.from, own: {} }) }
  #put(next: OwnQuality): void {
    // With everything back as it was there is no quality of one's own any more.
    const own = Object.keys(next.own).length > 0
    this.at = own ? 'own' : next.from
    this.#o.set({ quality: this.at, ownQuality: own ? next : null })
  }
  /** Uses what is looked at. The page stays open: whoever compares wants the next one. */
  take(): void { if (!this.current) this.#o.set({ quality: this.at }) }
  leave(): void { this.#o.done() }
}
