// Default portraits: photos of the figures themselves, for whoever has no painted one. Nothing of them is saved but the wishes; the photo is taken anew when the figure changes.
import { isPerson } from '@fukuro/assets-heroes'
import { AROUND, BEHIND, LIGHT, TILT, TURN, ZOOM, type DefaultPortrait } from '@fukuro/portraits'
import type { FaceShot, Look, Wish } from '@fukuro/render'
import type { Face } from '@fukuro/ui'
import type { Snapshots } from './snapshots.ts'

/** How high photos are: on a page of the book, and when one is kept as a picture. */
export const HIGH = 560
export const HIGHEST = 1120
/** Where the face is on every photo, for the small places. */
export const FACE_FRAME = { x: 0.07, y: 0.045, side: 0.86 }

/** What of a look can be seen on a photo. Weapons, size and movements cannot, so they make no new one. */
const SEEN = ['asset', 'skin', 'hair', 'brows', 'style', 'beard', 'beardStyle', 'eyes', 'otherEye', 'iris', 'pupil', 'eyeGlow', 'scales', 'scaleColor', 'scaleSheen', 'cracks', 'crackColor', 'clothes', 'cloth', 'trim', 'shape', 'wings', 'wingColor', 'ears', 'tail', 'tailColor'] as const
/** What changes nothing on the photo of a figure of its own, or only makes all of it larger. */
const UNSEEN = new Set(['calm', 'voice', 'size'])
const allOf = (look: Look): Look => ({ ...Object.fromEntries(Object.entries(look).filter(([key]) => !UNSEEN.has(key))), asset: look.asset })
/** What has grown shows in the eyes too. */
const GROWN = { halo: { grown: 'halo', eyes: '#ffe08a', otherEye: '#ffe08a', iris: 'plain', eyeGlow: 'glowing' }, horns: { grown: 'horns', eyes: '#ff6a2a', otherEye: '#ff6a2a', iris: 'plain', eyeGlow: 'glowing' } } as const

/** Whoever sits in front of the camera. `own`: the figure is no person of the engine, but its asset says that it has a face. Null for those who have no face to photograph: they are drawn. */
export function sitterOf(look: Look, expression = 'calm', grown?: Face['grown'], own = false): Look | null {
  if (!isPerson(look.asset)) return own ? { ...allOf(look), ...(expression === 'calm' ? {} : { expression }) } : null
  const seen = Object.fromEntries(SEEN.flatMap((key) => (look[key] === undefined || look[key] === null ? [] : [[key, look[key]]])))
  return { ...seen, ...(grown ? GROWN[grown] : {}), ...(expression === 'calm' ? {} : { expression }), asset: look.asset }
}
/** These have drawn faces that say more in a small place than a photo. */
const DRAWN = new Set(['figure.humanoid', 'figure.man', 'figure.woman', 'figure.beast', 'figure.spider', 'figure.elemental', 'figure.light'])
/** The photo of a creature, for a figure of its own that is no person: a snake must not have the face of a man. Large it is all of it, in small places its head. Null for whoever has a face, taken or drawn. */
export function creatureShot(look: Look, own = false, whole = false): Wish | null {
  if (own || isPerson(look.asset) || DRAWN.has(look.asset)) return null
  return { look: allOf(look), pixels: 256, ...(whole ? {} : { head: true }) }
}
/** Where such a photo lies on a portrait: it is square, and nothing of it may be cut off. */
export const CREATURE_FRAME = { x: 0, y: 1 / 7, side: 1 }
/** Horns, a halo and animal ears need room above the head, so the camera steps back. */
export const roomFor = (look: Look, grown?: Face['grown']): number => (grown ? 0.78 : look['ears'] ? 0.9 : 1)
export const shotOf = ({ turn = TURN.usual, tilt = TILT.usual, zoom = ZOOM.usual, light = {} }: DefaultPortrait, room = 1, high = HIGH): FaceShot =>
  ({ turn, tilt, zoom: zoom * room, light: { around: light.around ?? AROUND.usual, behind: light.behind ?? BEHIND.usual, color: light.color ?? LIGHT }, high })

/** Gives a photo at once if it is there. If not, it is taken, and everybody is told. */
export class Faces {
  #snapshots: () => Pick<Snapshots, 'of'>
  #changed: () => void
  /** Some photos are still being taken. */
  get posing(): boolean { return this.#asked.size > this.#ready.size }
  /** Null: there is none. */
  #ready = new Map<string, string | null>()
  #asked = new Set<string>()
  /** The photo that was there last, so that nobody loses their face while the next one is taken. */
  #last = new Map<string, string>()
  constructor(snapshots: () => Pick<Snapshots, 'of'>, changed: () => void) { this.#snapshots = snapshots; this.#changed = changed }

  /** `who`: whose place it is. `next`: what will be wanted soon, such as the wounded face in a fight. */
  find(who: string, wish: Wish, next?: Wish): string | undefined {
    const key = JSON.stringify(wish)
    const ready = this.#ready.get(key)
    if (ready) this.#last.set(who, ready)
    if (ready === undefined) this.#ask(key, wish)
    else if (next) this.#ask(JSON.stringify(next), next)
    return ready === null ? undefined : ready ?? this.#last.get(who)
  }
  #ask(key: string, wish: Wish): void {
    if (this.#asked.has(key)) return
    this.#asked.add(key)
    void this.#snapshots().of(wish, () => true).then((picture) => {
      this.#ready.set(key, picture)
      this.#changed()
    })
  }
}
