// Where a camera has to be so that several places are in the picture. Plain numbers, nothing is drawn here.
import type { Limits } from './camera.ts'

/** A place on the table, in squares, and how high something stands there. */
export interface Place { x: number; y: number; height?: number; tall?: number }
/** How far from the middle of the free picture something may be, to each side: 1 is the edge. */
export interface Room { side: number; top: number; bottom: number }
/** What a camera shows: its opening from top to bottom and its turn, both in radians, and how wide the picture is for its height. */
export interface Lens { fov: number; aspect: number; yaw: number }
export interface Framed { at: { x: number; y: number }; zoom: number }

/** Some air at every edge of what no panel covers. */
export const ROOM: Room = { side: 0.9, top: 0.86, bottom: 0.78 }

/** The tilt that belongs to a zoom, if the limits say so. */
export function tiltAt(limits: Limits, zoom: number, now: number): number {
  const { pitch, near, far } = limits
  if (typeof pitch === 'number') return pitch
  if (!pitch || Array.isArray(pitch)) return now
  return pitch.near + ((pitch.far - pitch.near) * (zoom - near)) / Math.max(0.001, far - near)
}

/** Whether a place is in the part of the picture that may be used, with whatever stands on it. */
export function inPicture(place: Place, at: { x: number; y: number }, zoom: number, tilt: number, lens: Lens, room: Room = ROOM, floor = 0): boolean {
  const [dx, dz] = [place.x - at.x, place.y - at.y]
  const [sin, cos] = [Math.sin(lens.yaw), Math.cos(lens.yaw)]
  const right = dx * cos - dz * sin
  const ahead = -dx * sin - dz * cos
  const half = Math.tan(lens.fov / 2)
  const foot = (place.height ?? 0) - floor
  return [foot, foot + (place.tall ?? 0)].every((up) => {
    const depth = zoom + ahead * Math.cos(tilt) - up * Math.sin(tilt)
    if (depth <= 0.5) return false
    const [x, y] = [right / (depth * half * lens.aspect), (ahead * Math.sin(tilt) + up * Math.cos(tilt)) / (depth * half)]
    return Math.abs(x) <= room.side && y <= room.top && y >= -room.bottom
  })
}

/**
 * The calmest way to have all of these places in the picture. The first one stays as near to the middle as it can.
 * First the camera moves over, and only if that is not enough it goes back, never closer than `zoom`.
 * If even the farthest is too close, the middle between them.
 */
export function frameAll(places: readonly [Place, ...Place[]], zoom: number, limits: Limits, tilt: number, lens: Lens, room: Room = ROOM, floor = 0): Framed {
  const [first] = places
  const [xs, ys] = [places.map((p) => p.x), places.map((p) => p.y)]
  const middle = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
  const far = Math.max(zoom, limits.far)
  for (let back = zoom; ; back = Math.min(far, back * 1.05)) {
    const lean = tiltAt(limits, back, tilt)
    for (let i = 0; i <= 10; i++) {
      const at = { x: first.x + ((middle.x - first.x) * i) / 10, y: first.y + ((middle.y - first.y) * i) / 10 }
      if (places.every((place) => inPicture(place, at, back, lean, lens, room, floor))) return { at, zoom: back }
    }
    if (back >= far) return { at: middle, zoom: far }
  }
}

/** How far below the middle of the picture something found lies: 1 is the lower edge. Above it stand the large words that name it, below it the actions. */
export const BELOW_WORDS = 0.42

/** Where to look so that a place lies below the words in the picture, from as far away as now. If it can be done, `beside` is in the picture too. */
export function frameBelow(place: Place, beside: Place | null, zoom: number, tilt: number, lens: Lens, room: Room = ROOM, floor = 0): { at: { x: number; y: number }; both: boolean } {
  const [sin, cos] = [Math.sin(lens.yaw), Math.cos(lens.yaw)]
  const [slope, up] = [BELOW_WORDS * Math.tan(lens.fov / 2), (place.height ?? 0) - floor]
  // How far ahead of the place the camera looks: `inPicture` the other way around.
  const ahead = (slope * (zoom - up * Math.sin(tilt)) + up * Math.cos(tilt)) / (Math.sin(tilt) + slope * Math.cos(tilt))
  const alone = { x: place.x - ahead * sin, y: place.y - ahead * cos }
  const aside = beside ? (beside.x - place.x) * cos - (beside.y - place.y) * sin : 0
  for (let i = 0; beside && i <= 10; i++) {
    const at = { x: alone.x + (aside * i * cos) / 10, y: alone.y - (aside * i * sin) / 10 }
    if ([place, beside].every((it) => inPicture(it, at, zoom, tilt, lens, room, floor))) return { at, both: true }
  }
  return { at: alone, both: false }
}
