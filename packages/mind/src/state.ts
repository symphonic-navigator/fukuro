// What somebody who thinks keeps in mind. Plain data: it is saved with the fight.
import type { AnyCommand, Point } from '@fukuro/rules'

export const HEALTH = ['unhurt', 'hurt', 'bleeding', 'staggering', 'down'] as const
export type Health = (typeof HEALTH)[number]
/** What somebody knows about an enemy. Nothing here was read off a sheet: it was seen, heard, or told. */
export interface Known {
  /** Where it was last. Null: not there any more, and nobody knows where. */
  at: Point | null
  round: number
  by: 'sight' | 'sound' | 'word'
  health: Health
  /** Hit points it has been seen to lose. */
  lost: number
  /** What hits, and what does not: its armor lies between these. */
  ac: [number, number]
  /** Damage it has done, and in how many rounds. */
  dealt: number
  blows: number
  /** Seen casting, seen healing. */
  casts: boolean
  heals: boolean
}
/** One line of the table "what works on whom". `about` is a kind of damage, a tag, or the id of a spell. */
export interface Lesson { about: string; worked: number; failed: number; round: number }
export interface Reason { why: string; about?: string; points: number }
export interface Intention {
  /** `key` is the deed with its target. */
  what: { kind: string; key: string; label: string; target?: string; thing?: string }
  from: Point
  points: number
  because: Reason[]
  /** The round it was made in. */
  since: number
}
export interface MindState {
  known: Record<string, Known>
  learned: Record<string, Lesson[]>
  intention: Intention | null
  /** What has happened since the intention was made that is worth a second thought. */
  occasions: string[]
  /** Its share of hit points when the intention was made. */
  health: number
  mood: 'fights' | 'flees' | 'cornered'
  begged: boolean
  /** Its own dice. They are never those of the fight. */
  seed: number
  /** How often a script has given it an order in this round. */
  orders?: { round: number; times: number } | undefined
}
/** A spot in the scene that is good for something, as somebody who may use it sees it. */
export interface PlaceSeen {
  key: string
  /** What it is good for, as ids of meanings. */
  means: string[]
  /** Its squares, and how many fit there. */
  squares: string[]
  room: number
}
/** Somebody has a task at a place and does not leave it: neither for a better one nor for fear. */
export interface Post { squares: string[]; /** How far they go from it, in feet. */ reach: number }
/** What a script says about somebody's turn: a deed that is worth more or less, or an order. Data, nothing else. */
export interface Orders {
  /** Points for deeds: by their kind ("cast"), the id of a spell or action, the target, the thing or the place. */
  points?: Readonly<Record<string, number>>
  /** Exactly this, if the rules allow it. */
  command?: AnyCommand
}
/** What a group has agreed on. One mind holds it; if that one falls, it is gone. */
export interface GroupMind { leader: string | null; target: string | null; since: number; /** The round in which the leader fell. */ broken: number | null }
export interface Minds { by: Record<string, MindState>; groups: Record<string, GroupMind>; seed: number }

/** Something somebody says or shows, that others at the table can hear and see. */
export interface Said { who: string; what: 'lesson' | 'target' | 'leader-fell' | 'flees' | 'cornered' | 'changes-mind' | 'order-refused'; about?: string; target?: string }
export interface Thought {
  command: AnyCommand
  intention: Intention | null
  /** The intention that was dropped for this one. */
  dropped: Intention | null
  /** What it looked at closely, the best first. */
  considered: { label: string; points: number; from: Point; because: Reason[] }[]
  minds: Minds
  said: Said[]
}
export const newMind = (seed: number): MindState => ({ known: {}, learned: {}, intention: null, occasions: [], health: 1, mood: 'fights', begged: false, seed })
export const newMinds = (seed = 1): Minds => ({ by: {}, groups: {}, seed })

/** The next number from 0 to 1 of a mind's own dice. */
export function draw(mind: { seed: number }): number {
  mind.seed = (mind.seed + 0x6d2b79f5) | 0
  let t = mind.seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export function hash(text: string, seed: number): number {
  let h = seed | 0
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return h
}
