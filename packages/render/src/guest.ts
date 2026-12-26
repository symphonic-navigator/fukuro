// A guest on the stage: things, steps and lights that are not part of the scene, and all of them go when the guest goes.
import { Group, PointLight } from 'three/webgpu'
import { disposeAll } from './effects.ts'

/** How many lights guests may add, by quality. */
export const GUEST_LIGHTS = { low: 1, medium: 2, high: 4 } as const
/** Seconds that have to lie between two flashes. */
export const FLASH_GAP = 0.5

/** What the stage has of its guests in this moment. */
export interface Company { house: number; shake: number; flash: { color: string; level: number } }

export class Guest {
  /** Your things. Squares as units, y points up. */
  readonly group = new Group()
  #steps = new Set<(dt: number, now: number) => void>()
  #house = { now: 1, from: 1, to: 1, left: 0, length: 0 }
  #shake = { strength: 0, left: 0, length: 1 }
  #flash = { color: '#ffffff', strength: 0, left: 0, length: 1 }
  #since = Infinity
  #left: () => void
  #lights: (light: PointLight) => boolean
  #gone = false

  constructor(tools: { left: () => void; /** False: there is no room for another light. */ lights: (light: PointLight) => boolean }) {
    this.#left = tools.left
    this.#lights = tools.lights
  }
  /** Before every picture. Gives back how to stop it. */
  every(step: (dt: number, now: number) => void): () => void {
    this.#steps.add(step)
    return () => { this.#steps.delete(step) }
  }
  /** A light. Beyond what the quality allows it shines on nothing, so nobody has to ask. */
  light(color: string, reach: number): PointLight {
    const light = new PointLight(color, 0, reach, 1.6)
    if (!this.#gone && this.#lights(light)) this.group.add(light)
    return light
  }
  /** How bright the lights of the scene are. 1 is as usual. */
  dim(level: number, seconds = 0): void {
    const { now } = this.#house
    this.#house = { now: seconds > 0 ? now : level, from: now, to: level, left: Math.max(0, seconds), length: seconds }
  }
  /** The whole picture lights up once and fades. A second one right after it is left out. */
  flash(color: string, strength: number, seconds: number): void {
    if (this.#since < FLASH_GAP) return
    this.#since = 0
    this.#flash = { color, strength: Math.min(1, Math.max(0, strength)), left: seconds, length: Math.max(0.01, seconds) }
  }
  /** 0 to 1. */
  shake(strength: number, seconds: number): void {
    if (strength < this.#shake.strength * (this.#shake.left / this.#shake.length)) return
    this.#shake = { strength: Math.min(1, strength), left: seconds, length: Math.max(0.01, seconds) }
  }
  /** For the stage. */
  step(dt: number, now: number): void {
    this.#since += dt
    const house = this.#house
    if (house.left > 0) {
      house.left = Math.max(0, house.left - dt)
      house.now = house.to + (house.from - house.to) * (house.left / house.length)
    }
    this.#shake.left = Math.max(0, this.#shake.left - dt)
    this.#flash.left = Math.max(0, this.#flash.left - dt)
    for (const step of [...this.#steps]) step(dt, now)
  }
  get state(): Company {
    const [shake, flash] = [this.#shake, this.#flash]
    return { house: this.#house.now, shake: shake.strength * (shake.left / shake.length), flash: { color: flash.color, level: flash.strength * (flash.left / flash.length) ** 2 } }
  }
  leave(): void {
    if (this.#gone) return
    this.#gone = true
    this.#steps.clear()
    disposeAll(this.group)
    this.#left()
  }
}
/** All guests together. The darkest one decides about the lights of the scene. */
export function together(guests: Iterable<Guest>): Company {
  const all: Company = { house: 1, shake: 0, flash: { color: '#ffffff', level: 0 } }
  let set = false
  for (const { state } of guests) {
    if (state.house !== 1) all.house = set ? Math.min(all.house, state.house) : state.house
    set ||= state.house !== 1
    all.shake = Math.max(all.shake, state.shake)
    if (state.flash.level > all.flash.level) all.flash = state.flash
  }
  return all
}
