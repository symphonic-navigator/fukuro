// What a mouth does while somebody speaks, counted from the finished recording. Nobody keeps anything beside the recording: neither marks nor times.
// If the text is known too, its sounds are laid along the recording, so that the lips meet at an M and not only when it gets quiet. Without it the ear alone has to do.
import type { Sides, Expression, Drawn, MoveName } from './expression.ts'

/** A mouth at a moment. All of it is 0 while it rests. */
export interface Mouth {
  /** How far the jaw is down, 0 to 1. */
  open: number
  /** Lips forward and round (-1), or drawn apart (1). */
  wide: number
  /** Lips on each other, 0 to 1. */
  shut: number
  /** The lower lip at the upper teeth, 0 to 1. */
  bite: number
}
const PARTS = ['open', 'wide', 'shut', 'bite'] as const
export const RESTING: Mouth = { open: 0, wide: 0, shut: 0, bite: 0 }
/** The mouth all along a recording: four numbers for each moment, in the order of `Mouth`. */
export interface Speech { /** Seconds from one moment to the next. */ step: number; mouths: Float32Array; /** Which sound was found where, in seconds. Empty when there was no text. */ sounds: readonly { sound: Sound; word: number; from: number; to: number }[] }

// ---- the sounds of a text ----

/** What the ear expects: how loud it is, how much of it hisses, whether the voice hums through closed lips, and the two tones that make a vowel, compared with what is usual for this voice. */
interface Kind { mouth: Mouth; /** Seconds it usually takes. */ long: number; loud: number; hiss: number; hum?: number; low?: number; high?: number }
const mouth = (open: number, wide = 0, shut = 0, bite = 0): Mouth => ({ open, wide, shut, bite })
const KINDS = {
  /** Nobody speaks. */
  pause: { mouth: mouth(0), long: 0.1, loud: 0, hiss: 0 },
  a: { mouth: mouth(1, 0.1), long: 0.1, loud: 0.95, hiss: 0, low: 1.1, high: 0 },
  e: { mouth: mouth(0.64, 0.45), long: 0.075, loud: 0.85, hiss: 0, low: 0.1, high: 0.5 },
  i: { mouth: mouth(0.4, 0.75), long: 0.075, loud: 0.75, hiss: 0.1, low: -0.8, high: 1.1 },
  o: { mouth: mouth(0.7, -0.65), long: 0.1, loud: 0.9, hiss: 0, low: 0.3, high: -0.9 },
  u: { mouth: mouth(0.34, -1), long: 0.075, loud: 0.75, hiss: 0, low: -0.6, high: -0.9 },
  w: { mouth: mouth(0.14, -1), long: 0.055, loud: 0.65, hiss: 0, low: -0.6, high: -1.2 },
  m: { mouth: mouth(0, 0, 1), long: 0.07, loud: 0.55, hiss: 0, hum: 1 },
  b: { mouth: mouth(0, 0, 1), long: 0.065, loud: 0.25, hiss: 0.1 },
  f: { mouth: mouth(0.08, 0.1, 0, 1), long: 0.08, loud: 0.35, hiss: 0.6 },
  s: { mouth: mouth(0.12, 0.4), long: 0.095, loud: 0.4, hiss: 1 },
  /** As in "ship" and "much". */
  sh: { mouth: mouth(0.2, -0.55), long: 0.1, loud: 0.45, hiss: 0.85 },
  t: { mouth: mouth(0.26, 0.15), long: 0.055, loud: 0.35, hiss: 0.3 },
  k: { mouth: mouth(0.3, 0), long: 0.06, loud: 0.35, hiss: 0.2 },
  n: { mouth: mouth(0.26, 0.1), long: 0.055, loud: 0.6, hiss: 0, hum: 0.5 },
  l: { mouth: mouth(0.34, 0.1), long: 0.055, loud: 0.7, hiss: 0 },
  r: { mouth: mouth(0.28, -0.4), long: 0.055, loud: 0.7, hiss: 0 },
  h: { mouth: mouth(0.36, 0), long: 0.045, loud: 0.4, hiss: 0.25 },
} as const satisfies Record<string, Kind>
export type Sound = keyof typeof KINDS
const VOWELS: ReadonlySet<Sound> = new Set(['a', 'e', 'i', 'o', 'u'])

/** Words that are written quite unlike they are spoken, and are in every other sentence. */
const WORDS: Readonly<Record<string, string>> = {
  the: 't e', a: 'e', i: 'a i', of: 'o f', to: 't u', do: 't u', you: 'i u', your: 'i o r', who: 'h u', was: 'w o s', are: 'a r', have: 'h a f', one: 'w a n', once: 'w a n s', come: 'k a m', some: 's a m', said: 's e t', what: 'w o t', were: 'w e r', there: 't e r', they: 't e i', their: 't e r', eye: 'a i', eyes: 'a i s', be: 'b i', he: 'h i', she: 'sh i', me: 'm i', we: 'w i', go: 'k o u', no: 'n o u', so: 's o u', give: 'k i f', live: 'l i f', love: 'l a f', door: 't o r', does: 't a s', nothing: 'n a t i n', water: 'w o t e r', people: 'b i b l', know: 'n o u', knows: 'n o u s', now: 'n a u', how: 'h a u', down: 't a u n', my: 'm a i', by: 'b a i', why: 'w a i', try: 't r a i',
}
/** Letters → sounds, the longest first. What a language writes with one letter it mostly also says with one mouth, so other languages than English get along with this too. `$` is the end of the word. */
const LETTERS: readonly (readonly [letters: string, sounds: string])[] = [
  ['tion', 'sh e n'], ['ough', 'o'], ['augh', 'o'], ['eigh', 'e i'],
  ['igh', 'a i'], ['tch', 'sh'], ['sch', 'sh'], ['our', 'o r'], ['mb$', 'm'], ['ing', 'i n'], ['es$', 's'], ['ed$', 't'],
  ['ee', 'i'], ['ea', 'i'], ['ie', 'i'], ['oo', 'u'], ['ou', 'a u'], ['ow', 'o u'], ['oa', 'o u'], ['ai', 'e i'], ['ay', 'e i'], ['ei', 'e i'], ['ey', 'i'], ['oi', 'o i'], ['oy', 'o i'], ['au', 'o'], ['aw', 'o'], ['ew', 'i u'], ['ue', 'u'],
  ['th', 't'], ['sh', 'sh'], ['ch', 'sh'], ['ph', 'f'], ['wh', 'w'], ['wr', 'r'], ['kn', 'n'], ['qu', 'k w'], ['ck', 'k'], ['gh', ''], ['ng', 'n'], ['ce', 's e'], ['ci', 's i'], ['cy', 's i'], ['ge', 'sh e'],
  ['a', 'a'], ['e', 'e'], ['i', 'i'], ['o', 'o'], ['u', 'a'], ['y', 'i'], ['ä', 'e'], ['ö', 'u'], ['ü', 'u'],
  ['b', 'b'], ['p', 'b'], ['m', 'm'], ['f', 'f'], ['v', 'f'], ['w', 'w'], ['s', 's'], ['z', 's'], ['ß', 's'], ['c', 'k'], ['k', 'k'], ['g', 'k'], ['q', 'k'], ['x', 'k s'], ['j', 'sh'], ['t', 't'], ['d', 't'], ['n', 'n'], ['l', 'l'], ['r', 'r'], ['h', 'h'],
]
/** A vowel, one consonant and a silent e: the vowel says its own name. */
const NAMED: Readonly<Record<string, string>> = { a: 'e i', i: 'a i', o: 'o u', u: 'u', e: 'i', y: 'a i' }
function soundsOf(word: string): Sound[] {
  const plain = word.replaceAll("'", '')
  if (Object.hasOwn(WORDS, plain)) return WORDS[plain]!.split(' ') as Sound[]
  const found: Sound[] = []
  for (let at = 0; at < plain.length;) {
    const rest = plain.slice(at)
    const silent = /^([aeiouy])[bcdfghjklmnprstvz]e(s|d)?$/.exec(rest)
    if (silent) {
      const [last] = soundsOf(rest[1]!)
      found.push(...NAMED[silent[1]!]!.split(' ') as Sound[], ...(last ? [last] : []), ...(silent[2] === 's' ? ['s' as const] : silent[2] === 'd' ? ['t' as const] : []))
      break
    }
    if (rest === 'e' && found.some((it) => VOWELS.has(it))) break
    const rule = LETTERS.find(([letters]) => (letters.endsWith('$') ? rest === letters.slice(0, -1) && found.some((it) => VOWELS.has(it)) : rest.startsWith(letters)))
    if (!rule) { at++; continue }
    for (const sound of rule[1].split(' ') as (Sound | '')[]) if (sound !== '' && sound !== found.at(-1)) found.push(sound)
    at += rule[0].replace('$', '').length
  }
  return found
}
interface Told { sound: Sound; word: number; /** Something that may be so short that nobody hears it. */ perhaps?: true; /** The text says that one breathes here. */ breath?: true }
/** The sounds of a text, with the places between them where somebody may pause. */
export function soundsIn(text: string): Told[] {
  const told: Told[] = [{ sound: 'pause', word: -1, perhaps: true }]
  let word = 0
  for (const [, letters, stop] of text.toLowerCase().replaceAll('’', "'").matchAll(/([\p{L}][\p{L}']*)|([.,;:!?…–—-]+)/gu)) {
    if (stop) { told[told.length - 1]!.breath = true; continue }
    const sounds = soundsOf(letters!)
    if (sounds.length === 0) continue
    told.push(...sounds.map((sound) => ({ sound, word })), { sound: 'pause', word: -1, perhaps: true })
    word++
  }
  return told
}

// ---- the ear ----

/** What is heard every hundredth of a second. */
interface Heard { count: number; loud: Float32Array; hiss: Float32Array; hum: Float32Array; low: Float32Array; high: Float32Array }
const STEP = 0.01
/** Turns a window of sound into how strong each pitch is in it. In place; `im` begins empty. `cosines` and `sines` are half a turn, in as many steps as half the window has. */
function pitches(re: Float32Array, im: Float32Array, cosines: Float32Array, sines: Float32Array): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { const held = re[i]!; re[i] = re[j]!; re[j] = held }
  }
  for (let half = 1; half < n; half *= 2) for (let k = 0; k < half; k++) {
    const [c, s] = [cosines[(k * n) / half / 2]!, sines[(k * n) / half / 2]!]
    for (let a = k; a < n; a += half * 2) {
      const b = a + half
      const x = re[b]! * c - im[b]! * s
      const y = re[b]! * s + im[b]! * c
      re[b] = re[a]! - x; im[b] = im[a]! - y
      re[a] = re[a]! + x; im[a] = im[a]! + y
    }
  }
}
const share = (sorted: ArrayLike<number>, at: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * at))] ?? 0
function hear(all: Float32Array, full: number): Heard {
  // Nothing above 8000 hertz counts, so a third of the samples is enough for most recordings.
  const thin = Math.max(1, Math.floor(full / 16000))
  const rate = full / thin
  const samples = thin === 1 ? all : Float32Array.from({ length: Math.floor(all.length / thin) }, (_, i) => { let sum = 0; for (let k = 0; k < thin; k++) sum += all[i * thin + k]!; return sum / thin })
  const size = 2 ** Math.round(Math.log2(rate * 0.02))
  const count = Math.max(1, Math.ceil(samples.length / rate / STEP))
  const many = () => new Float32Array(count)
  const heard: Heard = { count, loud: many(), hiss: many(), hum: many(), low: many(), high: many() }
  const [re, im] = [new Float32Array(size), new Float32Array(size)]
  const window = Float32Array.from(re, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size))
  const [cosines, sines] = [Math.cos, (at: number) => -Math.sin(at)].map((wave) => Float32Array.from({ length: size / 2 }, (_, k) => wave((2 * Math.PI * k) / size))) as [Float32Array, Float32Array]
  const level = many()
  const top = Math.min(size / 2, Math.round((8000 * size) / rate))
  const bin = (hertz: number) => Math.round((hertz * size) / rate)
  const [hum, lowest, middle, higher, hissing] = [bin(350), bin(220), bin(1000), bin(2800), bin(3800)]
  for (let i = 0; i < count; i++) {
    const from = Math.round(i * STEP * rate - size / 2)
    for (let k = 0; k < size; k++) re[k] = (samples[from + k] ?? 0) * window[k]!
    im.fill(0)
    pitches(re, im, cosines, sines)
    let [all, below, hiss, lows, lowAt, highs, highAt] = [0, 0, 0, 0, 0, 0, 0]
    for (let k = 2; k < top; k++) {
      const strong = re[k]! ** 2 + im[k]! ** 2
      all += strong
      if (k < hum) below += strong
      if (k >= hissing) hiss += strong
      if (k >= lowest && k < middle) { lows += strong; lowAt += strong * k }
      // The higher tone is much weaker, so its amplitude counts and not its strength.
      if (k >= middle && k < higher) { const soft = Math.sqrt(strong); highs += soft; highAt += soft * k }
    }
    level[i] = 10 * Math.log10(all / size + 1e-9)
    heard.hiss[i] = Math.min(1, (hiss / (all + 1e-9)) * 2)
    heard.hum[i] = below / (all + 1e-9)
    heard.low[i] = lows > 0 ? lowAt / lows : 0
    heard.high[i] = highs > 0 ? highAt / highs : 0
  }
  // Every voice and every recording has its own measure.
  const loudest = share(Float32Array.from(level).sort(), 0.95)
  for (let i = 0; i < count; i++) heard.loud[i] = Math.min(1, Math.max(0, (level[i]! - loudest + 36) / 34))
  const voiced = [...level.keys()].filter((i) => heard.loud[i]! > 0.6 && heard.hiss[i]! < 0.4)
  for (const tone of [heard.low, heard.high, heard.hum]) {
    const middle = voiced.reduce((sum, i) => sum + tone[i]!, 0) / Math.max(1, voiced.length)
    const spread = Math.sqrt(voiced.reduce((sum, i) => sum + (tone[i]! - middle) ** 2, 0) / Math.max(1, voiced.length)) || 1
    for (let i = 0; i < count; i++) tone[i] = Math.min(2.5, Math.max(-2.5, (tone[i]! - middle) / spread))
  }
  return heard
}
/** How badly a sound fits to a moment. */
function misfit({ loud, hiss, hum, low, high }: Heard, i: number, sound: Sound): number {
  const kind: Kind = KINDS[sound]
  // A sigh or a clearing of the throat is in no text, so a pause may be a little loud.
  if (sound === 'pause') return Math.min((loud[i]! / 0.22) ** 2, 2)
  let bad = ((loud[i]! - kind.loud) / 0.3) ** 2 + ((hiss[i]! - kind.hiss) / 0.35) ** 2
  if (kind.low !== undefined) bad += ((low[i]! - kind.low) / 1.4) ** 2
  if (kind.high !== undefined) bad += ((high[i]! - kind.high) / 1.4) ** 2
  if (kind.hum !== undefined) bad += ((hum[i]! - kind.hum) / 1.2) ** 2
  return Math.min(bad, 9)
}
/** Lays the sounds along the recording, in their order, so that all of them together fit best. Gives where each begins, and the end of the last. Null: this is not the text that is spoken here. */
function lay(told: readonly Told[], heard: Heard): number[] | null {
  const { count } = heard
  const spoken = heard.loud.reduce((sum, it) => sum + (it > 0.25 ? STEP : 0), 0)
  const usual = told.reduce((sum, { sound }) => sum + (sound === 'pause' ? 0 : KINDS[sound].long), 0)
  const pace = spoken / usual
  if (usual === 0 || pace < 0.4 || pace > 3) return null
  const names = [...new Set(told.map((it) => it.sound))]
  // Sums from the beginning on, so that any stretch is one subtraction.
  const sums = new Map(names.map((sound) => {
    const all = new Float64Array(count + 1)
    for (let i = 0; i < count; i++) all[i + 1] = all[i]! + misfit(heard, i, sound)
    return [sound, all] as const
  }))
  let best = new Float64Array(count + 1).fill(Infinity)
  best[0] = 0
  const came = told.map(() => new Int32Array(count + 1).fill(-1))
  told.forEach(({ sound, breath }, n) => {
    const [sum, next, from] = [sums.get(sound)!, new Float64Array(count + 1).fill(Infinity), came[n]!]
    if (sound === 'pause') {
      // A pause is as long as it is quiet. One where the text has none costs something.
      let [least, at] = [Infinity, -1]
      for (let i = 0; i <= count; i++) {
        if (best[i]! - sum[i]! < least) { least = best[i]! - sum[i]!; at = i }
        const [paused, none] = [least + sum[i]! + (breath || n === 0 ? 1 : 25), best[i]! + (breath ? 6 : 0)]
        ;[next[i], from[i]] = none <= paused ? [none, i] : [paused, at]
      }
    } else {
      const long = Math.max(2, (KINDS[sound].long * pace) / STEP)
      const most = Math.ceil(long * 5)
      const odd = Float64Array.from({ length: most + 1 }, (_, d) => 6 * Math.log(d / long) ** 2)
      for (let i = 2; i <= count; i++) {
        let [least, at] = [Infinity, -1]
        for (let d = 2; d <= most && d <= i; d++) {
          const cost = best[i - d]! - sum[i - d]! + odd[d]!
          if (cost < least) { least = cost; at = i - d }
        }
        next[i] = least + sum[i]!
        from[i] = at
      }
    }
    best = next
  })
  if (best[count] === Infinity) return null
  const marks = [count]
  for (let n = told.length - 1; n >= 0; n--) marks.unshift(came[n]![marks[0]!]!)
  return marks
}

// ---- the mouth ----

/** Lips do not jump. Each moment is a mix of what is around it, and they are a little ahead of what one hears. */
const SOFT = 0.028
const AHEAD = 0.03
function soften(mouths: Float32Array, count: number): Float32Array {
  const reach = Math.ceil((SOFT * 2.5) / STEP)
  const weights = Array.from({ length: reach * 2 + 1 }, (_, i) => Math.exp(-0.5 * (((i - reach) * STEP) / SOFT) ** 2))
  const all = weights.reduce((a, b) => a + b, 0)
  const soft = new Float32Array(mouths.length)
  const early = Math.round(AHEAD / STEP)
  for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) {
    let sum = 0
    weights.forEach((weight, w) => { sum += weight * (mouths[Math.min(count - 1, Math.max(0, i + early + w - reach)) * 4 + k] ?? 0) })
    soft[i * 4 + k] = sum / all
  }
  // Lips that meet do meet, however short it is.
  for (let i = 0; i < count; i++) {
    const met = Math.min(1, soft[i * 4 + 2]! * 1.7)
    soft[i * 4 + 2] = met
    soft[i * 4] = soft[i * 4]! * (1 - met)
    soft[i * 4 + 3] = Math.min(1, soft[i * 4 + 3]! * 1.5) * (1 - met)
  }
  return soft
}
/** Listens to a recording from its beginning to its end. `text` is what is said in it. */
export function listen(samples: Float32Array, rate: number, text?: string): Speech {
  const heard = hear(samples, rate)
  const { count, loud, hiss, low, high, hum } = heard
  const mouths = new Float32Array(count * 4)
  const told = text === undefined ? [] : soundsIn(text)
  const marks = told.length > 1 ? lay(told, heard) : null
  const put = (i: number, { open, wide, shut, bite }: Mouth) => mouths.set([open, wide, shut, bite], i * 4)
  if (marks) told.forEach(({ sound }, n) => {
    const kind = KINDS[sound].mouth
    // Whoever shouts opens the mouth further than whoever whispers.
    for (let i = marks[n]!; i < marks[n + 1]!; i++) put(i, { ...kind, open: kind.open * (VOWELS.has(sound) ? 0.5 + 0.5 * loud[i]! : 1) })
  })
  else for (let i = 0; i < count; i++) {
    const voice = Math.max(0, loud[i]! - 0.25) / 0.75
    const vowel = voice * (1 - hiss[i]!)
    const closed = hum[i]! > 1.2 && loud[i]! < 0.75 && loud[i]! > 0.3 ? 1 : 0
    put(i, { open: closed ? 0 : Math.max(0, Math.min(1, vowel * (0.5 + 0.28 * low[i]!) + 0.12 * hiss[i]! * voice)), wide: Math.max(-1, Math.min(1, high[i]! * 0.55)) * Math.min(1, voice * 2), shut: closed, bite: 0 })
  }
  return { step: STEP, mouths: soften(mouths, count), sounds: marks ? told.flatMap(({ sound, word }, n) => (marks[n + 1]! > marks[n]! ? [{ sound, word, from: marks[n]! * STEP, to: marks[n + 1]! * STEP }] : [])) : [] }
}
/** The mouth some seconds after the beginning. Before it and after the end it rests. */
export function mouthAt({ step, mouths }: Speech, seconds: number): Mouth {
  const at = seconds / step
  const i = Math.floor(at)
  const get = (n: number, k: number) => (n < 0 ? 0 : mouths[n * 4 + k] ?? 0)
  return Object.fromEntries(PARTS.map((part, k) => [part, get(i, k) + (get(i + 1, k) - get(i, k)) * (at - i)])) as unknown as Mouth
}

// ---- the face ----

/** The muscles a mouth uses to speak. */
export const SPEAKING = ['jawDown', 'upperLipUp', 'lowerLipDown', 'cornersIn', 'cornersOut', 'lipsPressed', 'chinUp'] as const satisfies readonly MoveName[]
export type SpeakingMove = (typeof SPEAKING)[number]
/** What of an expression the lips have to give up while they speak. A smile keeps its corners, and grief too. */
const GIVEN_UP: ReadonlySet<SpeakingMove> = new Set(['jawDown', 'upperLipUp', 'lowerLipDown', 'lipsPressed'])
const middleOf = (much: Sides | undefined) => (much === undefined ? 0 : typeof much === 'number' ? much : (much[0] + much[1]) / 2)
/** How much of each muscle is added to a face with this expression, and what is drawn between the lips instead. `much`: 0 the face as it is, 1 the mouth only speaks. */
export function speakingFace({ open, wide, shut, bite }: Mouth, expression: Pick<Expression, 'moves'> | null, still: Drawn['open'], teeth: number, much = 1): { moves: Record<SpeakingMove, number>; open: [number, number, number]; teeth: number } {
  const [round, apart] = [Math.max(0, -wide), Math.max(0, wide)]
  const goal: Record<SpeakingMove, number> = {
    jawDown: open * 1.35 * (1 - bite * 0.7), upperLipUp: open * 0.6 + bite * 0.35, lowerLipDown: open * 1.05 * (1 - bite) + apart * 0.1, cornersIn: round * 1.15, cornersOut: apart * 0.5, lipsPressed: shut * 0.7, chinUp: bite * 0.7 + shut * 0.25,
  }
  const moves = Object.fromEntries(SPEAKING.map((name) => [name, much * (goal[name] - (GIVEN_UP.has(name) ? middleOf(expression?.moves[name]) : 0))])) as Record<SpeakingMove, number>
  const free = 1 - shut
  const lips: [number, number, number] = [(open * 3.6 + bite * 1.6) * free, (open * 8 * (1 - bite) + bite * 0.5) * free, 24 + apart * 3 - open * 2 - round * 10]
  const mixed = lips.map((n, k) => still[k]! + (n - still[k]!) * much) as [number, number, number]
  return { moves, open: mixed, teeth: teeth + ((1 - round) - teeth) * much }
}
