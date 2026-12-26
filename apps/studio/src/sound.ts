// Plays recordings. Decoded by the browser itself, without the network.
import { fileBytes } from '@fukuro/assets-heroes'
import type { Jukebox } from '@fukuro/crpg'
import { BOUNCES } from '@fukuro/ui'
import { giveUpOn, trackBytes } from './recordings.ts'

let context: AudioContext | null = null
let resting = false
const known = new Map<string, Promise<AudioBuffer>>()
/** The browser stays silent until somebody has clicked. */
async function awake(): Promise<AudioContext> {
  context ??= new AudioContext()
  if (context.state !== 'running' && !resting) await context.resume()
  return context
}
/** Holds every sound where it is, or lets all of them go on. Phones also stop the sound by themselves when the page is hidden. */
export function restSound(on: boolean): void {
  resting = on
  if (context) void (on ? context.suspend() : context.resume()).catch(() => {})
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

/** Seconds in which one music goes over into another, and the end of a piece into the beginning of the next. */
const FADE = 1.4
const LOOP = 2.5
/** The next piece is made ready this many seconds before it is needed. */
const AHEAD = 15
interface Channel { gain: GainNode; level: number; again: ReturnType<typeof setTimeout> | null; playing: AudioBufferSourceNode[]; gone: ReturnType<typeof setTimeout> | null; /** What plays, and when its first note was or would have been. */ now: { track: string; since: number } | null }
const channels = new Map<string, Channel>()
/** Where a music was when it went silent. It goes on there. */
const left = new Map<string, { track: string; at: number }>()
export const forgetMusic = (): void => left.clear()
/** Plays exactly this music: tracks and lists by name, with their loudness. What is not named fades out, and what sounds already goes on. */
export function playMusic(mix: Record<string, number>, box: Jukebox): void {
  const wanted = Object.entries(mix).filter(([name]) => box.now(name) !== null)
  if (wanted.length === 0 && channels.size === 0) return
  void awake().then((own) => {
    for (const [name, channel] of channels) if (!wanted.some(([other]) => other === name)) fade(own, name, channel, 0)
    for (const [name, level] of wanted) {
      const channel = channels.get(name) ?? begin(own, name, box)
      if (channel.level !== level) fade(own, name, channel, level)
    }
  }).catch((reason: unknown) => console.warn('No music:', reason))
}
function fade(own: AudioContext, name: string, channel: Channel, level: number): void {
  if (channel.level === level && (level > 0 || channel.gone)) return
  channel.level = level
  channel.gain.gain.setTargetAtTime(level, own.currentTime, FADE / 4)
  if (channel.gone) clearTimeout(channel.gone)
  channel.gone = level > 0 ? null : setTimeout(() => {
    if (channel.again) clearTimeout(channel.again)
    if (channel.now) left.set(name, { track: channel.now.track, at: own.currentTime - channel.now.since })
    for (const source of channel.playing) source.stop()
    channel.gain.disconnect()
    channels.delete(name)
  }, FADE * 1600)
}
function begin(own: AudioContext, name: string, box: Jukebox): Channel {
  const gain = own.createGain()
  gain.gain.value = 0
  gain.connect(own.destination)
  const channel: Channel = { gain, level: 0, again: null, playing: [], gone: null, now: null }
  channels.set(name, channel)
  const over = () => channels.get(name) !== channel
  // Whole songs are large once they are decoded, so nothing is kept that does not play. What cannot be read is passed over.
  const ready = async (choose: () => string | null, had?: { track: string; buffer: AudioBuffer }): Promise<{ track: string; buffer: AudioBuffer } | null> => {
    for (let track = choose(); track !== null; track = choose()) {
      if (track === had?.track) return had
      try {
        return { track, buffer: await own.decodeAudioData(await trackBytes(track)) }
      } catch (reason) {
        giveUpOn(track, reason)
      }
    }
    return null
  }
  const wait = (seconds: number, then: () => void) => { channel.again = setTimeout(then, Math.max(0, seconds) * 1000) }
  const round = (piece: { track: string; buffer: AudioBuffer }, first: boolean, from = 0) => {
    if (over()) return
    const { track, buffer } = piece
    const [source, own1, now] = [own.createBufferSource(), own.createGain(), own.currentTime]
    const loop = Math.min(LOOP, buffer.duration / 4)
    const end = now + buffer.duration - from
    source.buffer = buffer
    own1.gain.setValueAtTime(first ? 1 : 0, now)
    if (!first) own1.gain.linearRampToValueAtTime(1, now + loop)
    own1.gain.setValueAtTime(1, end - loop)
    own1.gain.linearRampToValueAtTime(0, end)
    source.connect(own1).connect(gain)
    source.onended = () => { channel.playing = channel.playing.filter((other) => other !== source) }
    source.start(0, from)
    channel.playing.push(source)
    channel.now = { track, since: now - from }
    wait(end - loop - AHEAD - now, () => {
      const coming = ready(() => box.peek(name), piece)
      wait(end - loop - own.currentTime, () => void coming.then((next) => {
        if (over() || !next) return
        box.next(name)
        round(next, false)
      }))
    })
  }
  void ready(() => box.now(name)).then((piece) => {
    if (!piece) return
    const was = left.get(name)
    const from = was?.track === piece.track && was.at < piece.buffer.duration - 2 * LOOP ? was.at : 0
    round(piece, true, from)
  })
  return channel
}

let forShows: { context: AudioContext; out: GainNode; music: GainNode } | null = null
const loudness = { sound: 0, music: 0 }
/** What shows play goes through here. Null: this browser has no sound. */
export async function soundForShows(): Promise<{ context: AudioContext; out: AudioNode; music: AudioNode } | null> {
  const own = await awake()
  if (!forShows) {
    forShows = { context: own, out: own.createGain(), music: own.createGain() }
    forShows.out.connect(own.destination)
    forShows.music.connect(own.destination)
    volumeOfShows(loudness.sound, loudness.music)
  }
  return forShows
}
export function volumeOfShows(sound: number, music: number): void {
  Object.assign(loudness, { sound, music })
  if (!forShows) return
  forShows.out.gain.value = sound
  forShows.music.gain.value = music
}
/** The loudest music of the scene, and where in it we are. */
export function mainMusic(): { track: string; time: number } | null {
  const [loudest] = [...channels.values()].filter((channel) => channel.level > 0 && channel.now).sort((a, b) => b.level - a.level)
  return loudest?.now && context ? { track: loudest.now.track, time: context.currentTime - loudest.now.since } : null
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
    if (own.state !== 'running' && !resting) void own.resume()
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
    if (own.state !== 'running' && !resting) void own.resume()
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
