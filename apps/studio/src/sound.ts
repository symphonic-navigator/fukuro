// Plays recordings. Decoded by the browser itself, without the network.
import { fileBytes, musicFile } from '@fukuro/assets-heroes'
import { BOUNCES } from '@fukuro/ui'

let context: AudioContext | null = null
const known = new Map<string, Promise<AudioBuffer>>()
/** The browser stays silent until somebody has clicked. */
async function awake(): Promise<AudioContext> {
  context ??= new AudioContext()
  if (context.state === 'suspended') await context.resume()
  return context
}
function decoded(own: AudioContext, name: string): Promise<AudioBuffer> {
  let buffer = known.get(name)
  if (!buffer) known.set(name, buffer = fileBytes(name).then((bytes) => own.decodeAudioData(bytes)))
  return buffer
}

let hushed: (() => void) | null = null
/** One voice at a time; a new line cuts off the old one. Without sound the game goes on in silence. Gives back how to stop it. */
export function playFile(name: string, volume: number, done?: () => void): () => void {
  hushed?.()
  let [source, over]: [AudioBufferSourceNode | null, boolean] = [null, false]
  const stop = () => {
    over = true
    source?.stop()
    if (hushed === stop) hushed = null
  }
  hushed = stop
  void (async () => {
    const own = await awake()
    const buffer = await decoded(own, name)
    if (over) return
    const gain = own.createGain()
    gain.gain.value = volume
    source = own.createBufferSource()
    source.buffer = buffer
    source.connect(gain).connect(own.destination)
    source.onended = () => {
      if (over) return
      over = true
      if (hushed === stop) hushed = null
      done?.()
    }
    source.start()
  })().catch((reason: unknown) => {
    console.warn('No sound:', reason)
    if (!over) done?.()
  })
  return stop
}

/** Seconds in which one music goes over into another, and the end of a piece into its beginning. */
const FADE = 1.4
const LOOP = 2.5
interface Track { gain: GainNode; level: number; again: ReturnType<typeof setTimeout> | null; playing: AudioBufferSourceNode[]; gone: ReturnType<typeof setTimeout> | null }
const tracks = new Map<string, Track>()
/** Plays exactly this music, by name with its loudness. What is not named fades out, and what sounds already goes on. */
export function playMusic(mix: Record<string, number>): void {
  const wanted = Object.entries(mix).filter(([name]) => musicFile(name) !== null)
  if (wanted.length === 0 && tracks.size === 0) return
  void awake().then((own) => {
    for (const [name, track] of tracks) if (!wanted.some(([other]) => other === name)) fade(own, name, track, 0)
    for (const [name, level] of wanted) {
      const track = tracks.get(name) ?? begin(own, name)
      if (track.level !== level) fade(own, name, track, level)
    }
  }).catch((reason: unknown) => console.warn('No music:', reason))
}
function fade(own: AudioContext, name: string, track: Track, level: number): void {
  if (track.level === level && (level > 0 || track.gone)) return
  track.level = level
  track.gain.gain.setTargetAtTime(level, own.currentTime, FADE / 4)
  if (track.gone) clearTimeout(track.gone)
  track.gone = level > 0 ? null : setTimeout(() => {
    if (track.again) clearTimeout(track.again)
    for (const source of track.playing) source.stop()
    track.gain.disconnect()
    tracks.delete(name)
  }, FADE * 1600)
}
function begin(own: AudioContext, name: string): Track {
  const gain = own.createGain()
  gain.gain.value = 0
  gain.connect(own.destination)
  const track: Track = { gain, level: 0, again: null, playing: [], gone: null }
  tracks.set(name, track)
  // The end of a piece fades into its beginning.
  const round = (buffer: AudioBuffer, first: boolean) => {
    if (tracks.get(name) !== track) return
    const [source, own1, now] = [own.createBufferSource(), own.createGain(), own.currentTime]
    const loop = Math.min(LOOP, buffer.duration / 4)
    source.buffer = buffer
    own1.gain.setValueAtTime(first ? 1 : 0, now)
    if (!first) own1.gain.linearRampToValueAtTime(1, now + loop)
    own1.gain.setValueAtTime(1, now + buffer.duration - loop)
    own1.gain.linearRampToValueAtTime(0, now + buffer.duration)
    source.connect(own1).connect(gain)
    source.onended = () => { track.playing = track.playing.filter((other) => other !== source) }
    source.start()
    track.playing.push(source)
    track.again = setTimeout(() => round(buffer, false), (buffer.duration - loop) * 1000)
  }
  decoded(own, musicFile(name)!).then((buffer) => round(buffer, true)).catch((reason: unknown) => console.warn('No music:', reason))
  return track
}

/** Tones that are worked out on the spot. */
function instrument(own: AudioContext, volume: number) {
  const out = own.createGain()
  out.gain.value = volume * 0.5
  out.connect(own.destination)
  const start = own.currentTime
  const fading = (at: number, loud: number, length: number) => {
    const gain = own.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(loud, at + 0.004)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    gain.connect(out)
    return gain
  }
  const tone = (at: number, pitch: number, loud: number, length: number, type: OscillatorType = 'sine', to = pitch) => {
    const wave = own.createOscillator()
    wave.type = type
    wave.frequency.setValueAtTime(pitch, at)
    wave.frequency.exponentialRampToValueAtTime(to, at + length)
    wave.connect(fading(at, loud, length))
    wave.start(at)
    wave.stop(at + length)
  }
  return { start, fading, tone }
}
let noise: AudioBuffer | null = null
/** A die on wood, worked out here: one knock for each bounce, and an ending for the two numbers that count more than others. */
export function playDie(seconds: number, ending: 'plain' | 'great' | 'awful', volume: number): void {
  try {
    context ??= new AudioContext()
    const own = context
    if (own.state === 'suspended') void own.resume()
    if (!noise) {
      noise = own.createBuffer(1, own.sampleRate / 10, own.sampleRate)
      const data = noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }
    const { start, fading, tone } = instrument(own, volume)
    BOUNCES.forEach((share, i) => {
      const at = start + share * seconds
      const loud = [0.9, 0.55, 0.32, 0.16][i]!
      const knock = own.createBufferSource()
      const wood = own.createBiquadFilter()
      knock.buffer = noise
      wood.type = 'bandpass'
      wood.frequency.value = 1500 + i * 420
      wood.Q.value = 2.2
      knock.connect(wood).connect(fading(at, loud, 0.07))
      knock.start(at)
      tone(at, 210 + i * 45, loud * 0.5, 0.08, 'triangle')
    })
    const end = start + seconds
    if (ending === 'great') [0, 4, 7, 12, 16].forEach((step, i) => tone(end + i * 0.055, 523 * 2 ** (step / 12), 0.28, 1.1 - i * 0.08, 'triangle'))
    if (ending === 'awful') (tone(end, 130, 0.7, 0.7, 'sawtooth', 48), tone(end + 0.02, 137, 0.5, 0.7, 'sawtooth', 51))
  } catch (reason) {
    console.warn('No sound:', reason)
  }
}

/** Five tones that sound well in any combination, so every score is music. */
const SCALE = [0, 3, 5, 7, 10]
const pitch = (voice: number, beat: number) => 220 * 2 ** ((SCALE[(voice * 2 + beat) % 5]! + 12 * Math.floor((voice * 2 + beat) / 5)) / 12)
/** The score sounds: a chord for each beat, fuller where one deed builds on another, a wrong one where it breaks. */
export function playScore({ kind, voices, beat, linked }: { kind: 'beat' | 'break' | 'end'; voices: number[]; beat: number; linked: boolean }, volume: number): void {
  try {
    context ??= new AudioContext()
    const own = context
    if (own.state === 'suspended') void own.resume()
    const { start, tone } = instrument(own, volume)
    for (const [i, voice] of voices.entries()) {
      const at = start + i * 0.04
      const high = pitch(Math.max(0, voice), beat)
      if (kind === 'break') (tone(at, high, 0.3, 0.7, 'triangle', high * 0.7), tone(at, high * 1.06, 0.3, 0.7, 'triangle', high * 0.72))
      else (tone(at, high, 0.24, 0.9, 'triangle'), tone(at, high / 2, 0.2, 1.2), linked && tone(at + 0.09, high * 1.5, 0.14, 1, 'triangle'))
    }
    if (kind === 'end') [0, 3, 7, 12, ...(linked ? [15, 19] : [])].forEach((step, i) => tone(start + 0.1 + i * 0.07, 220 * 2 ** (step / 12), 0.2, 1.6, 'triangle'))
  } catch (reason) {
    console.warn('No sound:', reason)
  }
}
