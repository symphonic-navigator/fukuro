// Plays recordings. Decoded by the browser itself, without the network.
import { fileBytes } from '@fukuro/assets-heroes'
import { BOUNCES } from '@fukuro/ui'

let context: AudioContext | null = null
let speaking: AudioBufferSourceNode | null = null
const known = new Map<string, Promise<AudioBuffer>>()

/** One voice at a time; a new line cuts off the old one. Without sound the game goes on in silence. */
export async function playFile(name: string, volume: number): Promise<void> {
  try {
    context ??= new AudioContext()
    const own = context
    if (own.state === 'suspended') await own.resume()
    let buffer = known.get(name)
    if (!buffer) known.set(name, buffer = fileBytes(name).then((bytes) => own.decodeAudioData(bytes)))
    const [source, gain] = [own.createBufferSource(), own.createGain()]
    source.buffer = await buffer
    gain.gain.value = volume
    source.connect(gain).connect(own.destination)
    speaking?.stop()
    speaking = source
    source.start()
  } catch (reason) {
    console.warn('No sound:', reason)
  }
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
