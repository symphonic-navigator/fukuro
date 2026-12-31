import { describe, expect, it } from 'vitest'
import { expressionOf, listen, mouthAt, RESTING, soundsIn, speakingFace, type Mouth } from '../src/index.ts'

const RATE = 16000
/** A stretch of sound: tones of these strengths, or hissing. Nothing is left to chance. */
type Piece = { seconds: number; tones?: Record<number, number>; hiss?: number }
function recording(pieces: Piece[], rate = RATE): Float32Array {
  let seed = 7
  const noise = () => ((seed = (seed * 48271) % 2147483647) / 2147483647) * 2 - 1
  let [before, t] = [0, 0]
  return Float32Array.from(pieces.flatMap(({ seconds, tones = {}, hiss = 0 }) => Array.from({ length: Math.round(seconds * rate) }, () => {
    t += 1 / rate
    // The difference of two neighbours in noise is what is high in it.
    const now = noise()
    const high = now - before
    before = now
    return Object.entries(tones).reduce((sum, [hertz, much]) => sum + much * Math.sin(2 * Math.PI * Number(hertz) * t), 0) * 0.3 + high * hiss * 0.12
  })))
}
const A = { 150: 0.4, 750: 1, 1300: 0.6 }
const HUM = { 150: 0.35, 250: 0.12 }
const quiet: Piece = { seconds: 0.3 }
const mama = [quiet, { seconds: 0.1, tones: HUM }, { seconds: 0.2, tones: A }, { seconds: 0.1, tones: HUM }, { seconds: 0.2, tones: A }, quiet]
const words = (text: string) => soundsIn(text).map((it) => (it.sound === 'pause' ? '|' : it.sound)).join(' ')

describe('the sounds of a text', () => {
  it.each([
    ['Mama', '| m a m a |'], ['Five beers.', '| f a i f | b i r s |'], ['the water', '| t e | w o t e r |'], ['She knows', '| sh i | n o u s |'], ['bomb', '| b o m |'], ['Über', '| u b e r |'],
  ])('%s', (text, sounds) => expect(words(text)).toBe(sounds))
  it('knows where one breathes, and leaves out what nobody says', () => {
    expect(soundsIn('Come in, sit.').filter((it) => it.sound === 'pause').map((it) => it.breath ?? false)).toEqual([false, false, true, true])
    expect(words('... 12 !')).toBe('|')
  })
})
describe('listening', () => {
  it('lips meet where an M is, and the mouth is open at an A', () => {
    const speech = listen(recording(mama), RATE, 'Mama')
    for (const t of [0.33, 0.62]) expect(mouthAt(speech, t).shut).toBeGreaterThan(0.6)
    for (const t of [0.48, 0.78]) { expect(mouthAt(speech, t).open).toBeGreaterThan(0.5); expect(mouthAt(speech, t).shut).toBeLessThan(0.2) }
  })
  it('puts a hiss where it hisses', () => {
    const { sounds } = listen(recording([quiet, { seconds: 0.15, hiss: 1 }, { seconds: 0.25, tones: A }, quiet]), RATE, 'Sa')
    const s = sounds.find((it) => it.sound === 's')!
    expect(s.from).toBeCloseTo(0.3, 1)
    expect(s.to).toBeCloseTo(0.45, 1)
  })
  it('without a text the ear alone opens and shuts the mouth', () => {
    const speech = listen(recording(mama), RATE)
    expect(speech.sounds).toEqual([])
    expect(mouthAt(speech, 0.1).open).toBeLessThan(0.05)
    expect(mouthAt(speech, 0.48).open).toBeGreaterThan(0.25)
  })
  it('a text that cannot be what is said does not count', () => {
    expect(listen(recording(mama), RATE, 'This is a very long sentence that nobody on earth could ever say in less than a second.').sounds).toEqual([])
  })
  it('it does not matter how fine the recording is', () => {
    const [fine, coarse] = [listen(recording(mama, 48000), 48000, 'Mama'), listen(recording(mama), RATE, 'Mama')]
    fine.sounds.forEach((it, i) => expect(Math.abs(it.from - coarse.sounds[i]!.from)).toBeLessThan(0.05))
  })
  it('silence, nothing at all, and moments outside of the recording rest', () => {
    for (const samples of [new Float32Array(0), new Float32Array(RATE)]) for (const text of [undefined, '', 'Mama']) {
      const speech = listen(samples, RATE, text)
      for (const t of [-1, 0, 0.5, 99]) expect(Object.values(mouthAt(speech, t)).every((n) => Number.isFinite(n))).toBe(true)
      expect(mouthAt(speech, 99)).toEqual(RESTING)
    }
    expect(mouthAt(listen(recording(mama), RATE, 'Mama'), -1)).toEqual(RESTING)
  })
  it('every number stays in its range', () => {
    const speech = listen(recording(mama), RATE, 'Mama')
    for (let t = 0; t < 1.3; t += 0.01) { const { open, wide, shut, bite } = mouthAt(speech, t); for (const n of [open, shut, bite, Math.abs(wide)]) { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(1) } }
  })
})
describe('the face that speaks', () => {
  const face = (mouth: Partial<Mouth>, much = 1, expression = 'calm') => speakingFace({ ...RESTING, ...mouth }, expressionOf(expression), [1.8, 4, 28], 1, much)
  it('is the face as it is while nobody speaks', () => {
    const { moves, open, teeth } = face({ open: 1 }, 0, 'smile')
    expect(Object.values(moves).every((n) => Math.abs(n) === 0)).toBe(true)
    expect([open, teeth]).toEqual([[1.8, 4, 28], 1])
  })
  it('shuts the lips at an M, also out of a smile that shows teeth', () => {
    const { moves, open } = face({ shut: 1 }, 1, 'smile')
    expect(open.slice(0, 2)).toEqual([0, 0])
    expect(moves.lowerLipDown).toBeCloseTo(-0.8, 5)
    expect(moves.lipsPressed).toBeGreaterThan(0)
  })
  it('is round at an O and wide at an E', () => {
    const [o, e] = [face({ open: 0.5, wide: -1 }), face({ open: 0.5, wide: 1 })]
    expect(o.open[2]).toBeLessThan(e.open[2] - 8)
    expect([o.moves.cornersIn > 0, o.moves.cornersOut, e.moves.cornersIn, e.moves.cornersOut > 0]).toEqual([true, 0, 0, true])
  })
})
