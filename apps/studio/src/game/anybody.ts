// Somebody by chance, out of the same choices that the editor has. For "Surprise me", and for people in a scene whom nobody has described.
import { BEARDS, EYES, IRIS_KINDS, PERSON_HAIR, PUPIL_KINDS } from '@fukuro/assets-heroes'
import { agedBy, anyShape, writeShape, type Start } from '@fukuro/body'

/** What there is to choose from. A color can be any other one, too. */
export const SKINS = ['#f0c9a8', '#e0ab88', '#c98f66', '#a56c47', '#7c4c30', '#553322', '#3b241a']
export const HAIRS = ['#16110f', '#3b2417', '#6b3a1e', '#a5522a', '#c79a4a', '#e2cb94', '#8d8a86', '#e4e2de']
export const CLOTHS = ['#7d2430', '#a4622a', '#b59a55', '#5c6b34', '#2f4f43', '#2f4390', '#5a2f6a', '#3a3533', '#cfc6b4']
export const TRIMS = ['#c9ccd2', '#a9adb3', '#c9a13b', '#8a5a34', '#3a4350', '#26221f', '#7d2430', '#2f4f43', '#e4ddcb']
/** Scales. The first is the color of the blood they come from. */
export const SCALES = ['', '#24262e', '#24549c', '#35703a', '#9c2018', '#dfe8ee', '#c8a04c', '#b8643a', '#c3cbd4', '#5b3a7a', '#2f8f86'] as const
/** The last two of the hair colors. */
const [COLORED, GRAY] = [HAIRS.slice(0, -2), HAIRS.slice(-2)]

export const one = <T>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)]!
/** What nobody gets without wanting it stays out. */
const usual = <T extends object>(all: readonly T[]): T[] => all.filter((it) => !('theirs' in it) && !('foreign' in it))
export interface Anybody { skin: string; hair: string; eyes: string; otherEye: string; iris: string; pupil: string; style: string; beard: string; shape: string }
/** `random` gives numbers from 0 to 1. Without `odd` the eyes are those of ordinary people: one color, a round pupil, nothing that glows. `ages`: only from here to there. */
export function anybody(start: Start, random: () => number, odd = true, ages?: readonly [least: number, most: number]): Anybody {
  const shape = anyShape(start, random, ages)
  const old = agedBy(shape['age']!)
  const ordinary = EYES.slice(0, 5)
  const eyes = one(odd ? EYES : ordinary, random)
  return {
    skin: one(SKINS, random), hair: one(random() < old * 2.2 ? GRAY : COLORED, random), eyes,
    otherEye: odd && random() < 0.1 ? one(EYES, random) : '',
    iris: one(odd ? usual(IRIS_KINDS) : IRIS_KINDS.slice(0, 3), random).id, pupil: odd && random() < 0.08 ? one(usual(PUPIL_KINDS), random).id : 'round',
    // A shaved head is rare.
    style: random() < 0.08 ? 'shaved' : one(PERSON_HAIR.filter((it) => it.id !== 'crown' || (start === 'man' && old > 0.15)), random).id, beard: start === 'man' && random() < 0.5 ? one(BEARDS, random).id : 'none',
    shape: writeShape(shape, start),
  }
}
/** Numbers that look like chance and depend only on the text. */
export function chanceFrom(text: string): () => number {
  let seed = 7
  for (const char of text) seed = (Math.imul(seed, 31) + char.codePointAt(0)!) >>> 0
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0
    let n = Math.imul(seed ^ (seed >>> 15), seed | 1)
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61)
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296
  }
}
