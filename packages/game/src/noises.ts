// Sounds that are worked out on the spot, for when there are no recordings.
type Audio = { context: AudioContext; out: AudioNode }

let noise: { context: AudioContext; buffer: AudioBuffer } | null = null
function hiss(context: AudioContext): AudioBuffer {
  if (noise?.context === context) return noise.buffer
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  noise = { context, buffer }
  return buffer
}
/** Gas that catches fire. */
export function whoosh({ context, out }: Audio, seconds: number, loud: number): void {
  const [source, filter, gain, now] = [context.createBufferSource(), context.createBiquadFilter(), context.createGain(), context.currentTime]
  source.buffer = hiss(context)
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(300, now)
  filter.frequency.exponentialRampToValueAtTime(2400, now + 0.07)
  filter.frequency.exponentialRampToValueAtTime(180, now + seconds)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(loud, now + 0.04)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds)
  source.connect(filter).connect(gain).connect(out)
  source.start(now, Math.random())
  source.stop(now + seconds)
}
/** One stroke of a very large drum. */
export function boom({ context, out }: Audio, loud: number): void {
  const [wave, gain, now] = [context.createOscillator(), context.createGain(), context.currentTime]
  wave.frequency.setValueAtTime(130, now)
  wave.frequency.exponentialRampToValueAtTime(42, now + 0.12)
  gain.gain.setValueAtTime(loud, now)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32)
  wave.connect(gain).connect(out)
  wave.start(now)
  wave.stop(now + 0.35)
}
