// The player's map while it is open: which part of it one looks at, and what is picked on it. Knows nothing about React and nothing about pixels.
import { pinName, type MapSpot, type Pin, type PlayerMap, type QuestGoal } from '@fukuro/crpg'
import type { Location } from '@fukuro/world'

export interface MapMark {
  kind: MapSpot['kind'] | 'goal' | 'pin'
  key: string
  name: string
  /** What there is to do, for a goal. */
  note: string | null
  at: Location
  /** Of a landmark: its symbol. */
  sign: string | null
  /** The quest a goal belongs to. */
  quest: string | null
  main: boolean
  /** Somebody who is there and may have something to say. */
  who: string | null
}
/** So close to a goal on the map, something is the goal itself. */
const SAME = 0.8
/** So close together, two marks of the same name are one thing: the sign of a gate, and the gate. */
const ONE = 3
/** Which of the two stays. What is not in here never makes way. */
const GIVES: Partial<Record<MapMark['kind'], number>> = { object: 1, landmark: 2 }
/** Squares across, when the map opens on something large. */
const WIDE = 72
/** A mark this close to the pointer is picked, in squares while the whole map is in view. */
const DRAWN = 2.4
export const CLOSEST = 8

/** Everything on the map, floor by floor. A goal takes the place of whatever is there. A waypoint of the player never does. */
export function marksOf(map: PlayerMap, goals: readonly QuestGoal[], floorAt: (at: Location) => number, pins: readonly Pin[] = []): MapMark[][] {
  return map.floors.map((floor, i) => {
    const there: MapMark[] = goals.filter((g) => floorAt(g.at) === i).map((g) => ({ kind: 'goal', key: `${g.quest} ${g.objective} ${g.at.x} ${g.at.y}`, name: g.name, note: g.text, at: g.at, sign: null, quest: g.quest, main: g.main, who: g.who }))
    const close = (at: Location) => there.some((g) => Math.hypot(g.at.x - at.x, g.at.y - at.y) < SAME)
    return [...floor.spots.filter((s) => s.kind === 'hero' || !close(s.at)).map((s): MapMark => ({ kind: s.kind, key: s.key, name: s.name, note: null, at: s.at, sign: s.sign ?? null, quest: null, main: false, who: s.kind === 'person' ? s.key : null })), ...there]
      .filter((it, _, all) => !all.some((other) => other.name === it.name && (GIVES[it.kind] ?? Infinity) < (GIVES[other.kind] ?? Infinity) && Math.hypot(other.at.x - it.at.x, other.at.y - it.at.y) < ONE))
      .concat(pins.filter((p) => floorAt(p.at) === i).map((p): MapMark => ({ kind: 'pin', key: p.id, name: pinName(p.id), note: null, at: p.at, sign: null, quest: null, main: false, who: null })))
  })
}

export class Atlas {
  readonly map: PlayerMap
  #marks: MapMark[][]
  readonly #changed: () => void
  floor: number
  /** What is picked. */
  chosen: MapMark | null = null
  /** A place without a name that is picked, if nothing else is. */
  place: { x: number; y: number } | null = null
  /** The middle of what one sees, in squares, and how close it is. At 1 the whole map is in view. */
  view: { x: number; y: number; zoom: number }
  /** The pointer of a controller. It begins where the leader is. */
  pointer: { x: number; y: number }
  /** How many squares fit into the window at zoom 1. Whoever draws it knows. */
  #room: readonly [number, number]
  /** The round of the marks, from where it began. */
  #round: MapMark[] | null = null

  constructor(map: PlayerMap, marks: MapMark[][], at: { x: number; y: number }, changed: () => void) {
    this.map = map
    this.#marks = marks
    this.#changed = changed
    this.floor = map.here
    this.#room = map.size
    this.pointer = { x: at.x, y: at.y }
    this.view = { x: at.x, y: at.y, zoom: Math.max(1, Math.max(...map.size) / WIDE) }
    this.pan(0, 0)
  }
  get marks(): MapMark[] { return this.#marks[this.floor]! }
  /** What one can step through: everything but the heroes and the furniture. */
  get stops(): MapMark[] { return this.marks.filter((m) => m.kind !== 'hero' && m.kind !== 'object') }
  /** The marks have changed while the map is open. What was picked stays picked, or the place where it was. `pick`: this one is picked now. */
  renew(marks: MapMark[][], pick: string | null = this.chosen?.key ?? null): void {
    const { chosen, place } = this
    this.#marks = marks
    const found = this.marks.find((m) => m.key === pick && (chosen?.key !== pick || m.kind === chosen.kind)) ?? null
    this.#pick(found, found ? null : chosen ? { x: chosen.at.x, y: chosen.at.y } : place)
  }
  climb(by: 1 | -1): void { this.turnTo(this.floor + by) }
  turnTo(floor: number): void {
    if (floor === this.floor || !this.map.floors[floor]) return
    this.floor = floor
    this.#pick(null)
  }
  choose(mark: MapMark | null): void { this.#pick(mark) }
  /** A place on the land itself. */
  point(x: number, y: number): void { this.#pick(null, { x, y }) }
  #pick(mark: MapMark | null, place: { x: number; y: number } | null = null): void {
    this.#round = null
    this.chosen = mark
    this.place = place
    const at = mark?.at ?? place
    if (at) this.pointer = { x: at.x, y: at.y }
    this.#changed()
  }
  /** Finds a goal of this quest, or a waypoint, on whatever floor. */
  show(quest: string): void {
    const is = (m: MapMark) => m.quest === quest || (m.kind === 'pin' && m.key === quest)
    const floor = [this.floor, ...this.#marks.keys()].find((i) => this.#marks[i]!.some(is))
    if (floor === undefined) return
    this.floor = floor
    const mark = this.marks.find(is)!
    this.#pick(mark)
    this.#pull()
  }
  fit(width: number, height: number): void {
    this.#room = [width, height]
    this.pan(0, 0)
  }
  /** Moves the view by squares, but not past the edge of the map. */
  pan(dx: number, dy: number): void {
    const held = (at: number, size: number, room: number) => { const half = room / this.view.zoom / 2; return half * 2 >= size ? size / 2 : Math.min(size - half, Math.max(half, at)) }
    const [width, height] = this.map.size
    this.view = { ...this.view, x: held(this.view.x + dx, width, this.#room[0]), y: held(this.view.y + dy, height, this.#room[1]) }
  }
  /** Closer above 1. `about` stays where it is on the screen. */
  zoomBy(factor: number, about: { x: number; y: number } = this.view): void {
    const zoom = Math.min(CLOSEST, Math.max(1, this.view.zoom * factor))
    const share = this.view.zoom / zoom
    this.view = { x: about.x + (this.view.x - about.x) * share, y: about.y + (this.view.y - about.y) * share, zoom }
    this.pan(0, 0)
  }
  /** Moves the pointer. It picks the closest mark, or the place itself, and the view comes along. */
  move(dx: number, dy: number): void {
    const [width, height] = this.map.size
    const { x, y } = this.pointer = { x: Math.min(width, Math.max(0, this.pointer.x + dx)), y: Math.min(height, Math.max(0, this.pointer.y + dy)) }
    const near = this.stops.map((mark) => ({ mark, far: Math.hypot(mark.at.x - x, mark.at.y - y) })).filter(({ far }) => far < DRAWN / Math.sqrt(this.view.zoom)).sort((a, b) => a.far - b.far)[0]?.mark ?? null
    this.#round = null
    if (near !== this.chosen || (near === null && this.place === null)) {
      this.chosen = near
      this.place = near ? null : { x, y }
      this.#changed()
    } else if (near === null) this.place = { x, y }
    this.#pull()
  }
  /** Keeps the pointer away from the edge of what one sees. */
  #pull(): void {
    const slack = (at: number, middle: number, room: number) => { const half = (room / this.view.zoom) * 0.32; return at - middle - Math.min(half, Math.max(-half, at - middle)) }
    this.pan(slack(this.pointer.x, this.view.x, this.#room[0]), slack(this.pointer.y, this.view.y, this.#room[1]))
  }
  /** On to the next mark. The first is the one closest to the pointer, and from there outward. */
  step(way: 1 | -1): void {
    const { x, y } = this.pointer
    const round = this.#round ?? this.stops.sort((a, b) => Math.hypot(a.at.x - x, a.at.y - y) - Math.hypot(b.at.x - x, b.at.y - y))
    if (round.length === 0) return
    const now = this.chosen ? round.indexOf(this.chosen) : -1
    const next = round[now < 0 ? (way > 0 ? 0 : round.length - 1) : (now + way + round.length) % round.length]!
    this.#pick(next)
    this.#pull()
    this.#round = round
  }
}
