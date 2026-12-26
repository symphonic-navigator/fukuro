// Dice are data: their whole memory is part of the game state, so a saved game rolls on identically.
import { z } from 'zod'

const Seeded = z.object({ kind: z.literal('seeded'), s: z.array(z.number()).length(4) })
/** Remembers recent d20 results and softens streaks of bad luck. */
const Karmic = z.object({ kind: z.literal('karmic'), s: z.array(z.number()).length(4), recent: z.array(z.number()) })
/** For tests: the listed results come first, then the seeded generator takes over. */
const Scripted = z.object({ kind: z.literal('scripted'), s: z.array(z.number()).length(4), next: z.array(z.number()) })
/** For looking ahead, never for playing: every d20 of one side shows `us`, all others show `them`, other dice their middle. */
const Hoped = z.object({ kind: z.literal('hoped'), side: z.string(), us: z.number(), them: z.number() })

export const DiceState = z.discriminatedUnion('kind', [Seeded, Karmic, Scripted, Hoped])
export type DiceState = z.infer<typeof DiceState>

function seedState(seed: number): number[] {
  // splitmix32 spreads one number over the four words of the generator
  let h = seed | 0
  return Array.from({ length: 4 }, () => {
    h = (h + 0x9e3779b9) | 0
    let t = h ^ (h >>> 16)
    t = Math.imul(t, 0x21f0aaad)
    t ^= t >>> 15
    t = Math.imul(t, 0x735a2d97)
    return (t ^ (t >>> 15)) >>> 0
  })
}

export const seededDice = (seed: number): DiceState => ({ kind: 'seeded', s: seedState(seed) })
export const karmicDice = (seed: number): DiceState => ({ kind: 'karmic', s: seedState(seed), recent: [] })
export const scriptedDice = (next: number[], seed = 1): DiceState => ({ kind: 'scripted', s: seedState(seed), next: [...next] })
export const hopedDice = (side: string, us: number, them = 2): DiceState => ({ kind: 'hoped', side, us, them })

/** sfc32, a small public-domain generator with 128 bits of state. */
function nextUint(s: number[]): number {
  const [a, b, c, d] = s as [number, number, number, number]
  const t = (((a + b) | 0) + d) | 0
  s[3] = (d + 1) >>> 0
  s[0] = (b ^ (b >>> 9)) >>> 0
  s[1] = (c + (c << 3)) >>> 0
  s[2] = (((c << 21) | (c >>> 11)) + t) >>> 0
  return t >>> 0
}

function uniform(s: number[], sides: number): number {
  // Reject the uneven tail so that every face is equally likely.
  const limit = Math.floor(0x1_0000_0000 / sides) * sides
  let value = nextUint(s)
  while (value >= limit) value = nextUint(s)
  return (value % sides) + 1
}

const KARMA_WINDOW = 4

/** Rolls one die and advances the dice state in place. `side` is who rolls, where that is known. */
export function rollDie(dice: DiceState, sides: number, side: string | null = null): number {
  if (dice.kind === 'hoped') return sides === 20 && side !== null ? (side === dice.side ? dice.us : dice.them) : Math.ceil((sides + 1) / 2)
  if (dice.kind === 'scripted' && dice.next.length > 0) {
    const value = dice.next.shift()!
    if (value < 1 || value > sides) throw new Error(`scripted dice: ${value} is not possible on a d${sides}`)
    return value
  }
  let value = uniform(dice.s, sides)
  if (dice.kind === 'karmic' && sides === 20) {
    const { recent } = dice
    const average = recent.reduce((sum, n) => sum + n, 0) / (recent.length || 1)
    if (recent.length === KARMA_WINDOW && average < 8) value = Math.max(value, uniform(dice.s, sides))
    recent.push(value)
    if (recent.length > KARMA_WINDOW) recent.shift()
  }
  return value
}
