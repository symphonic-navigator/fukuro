// Plays recordings. Decoded by the browser itself, without the network.
import { fileBytes } from '@fukuro/assets-heroes'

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
