// Plays recordings. Decoded by the browser itself, without the network.
import { fileBytes } from '@fukuro/assets-heroes'
import { listen, mouthAt, type Mouth, type Speech } from '@fukuro/body'
import { NO_LEVELS, OPEN_AIR, type Ducking, type Jukebox, type Levels, type Room } from '@fukuro/crpg'
import { BOUNCES } from '@fukuro/ui'
import { echoOf, frontOf } from './game/place-sound.ts'
import { goRound, type Bed } from './game/sounds.ts'
import { giveUpOn, soundBook, takeBytes, trackBytes } from './recordings.ts'

/** Everything but the music. Its buffer is the one that browsers take for playback: with the smallest one the sound has holes as soon as the machine stands still for 25 ms. */
let context: AudioContext | null = null
const main = (): AudioContext => context ??= new AudioContext({ latencyHint: 'playback' })
/** The music has an output of its own. Nobody hears that it comes a little later, so it may keep enough in store to survive a tenth of a second. */
let forMusic: AudioContext | null = null
const STORE = 0.1
let resting = false
const known = new Map<string, Promise<AudioBuffer>>()
/** The browser stays silent until somebody has clicked. */
async function awake(): Promise<AudioContext> {
  const own = main()
  if (own.state !== 'running' && !resting) await own.resume()
  if (waiting.size > 0) void readAhead(own)
  return own
}
async function awakeForMusic(): Promise<AudioContext> {
  const own = forMusic ??= new AudioContext({ latencyHint: STORE })
  if (own.state !== 'running' && !resting) await own.resume()
  return own
}
/** Asks the browser for sound. True once it plays, and false if it still wants a click or a key first. No sound at all counts as playing: nobody need wait for it. */
export async function wakeSound(within = 500): Promise<boolean> {
  if (typeof AudioContext === 'undefined') return true
  try {
    const all = [main(), forMusic ??= new AudioContext({ latencyHint: STORE })]
    // Where it is not allowed yet the promise stays open.
    await Promise.race([Promise.all(all.map((own) => own.resume())), new Promise((resolve) => setTimeout(resolve, within))])
    return all.every((own) => own.state === 'running')
  } catch {
    return true
  }
}
/** Holds every sound where it is, or lets all of them go on. Phones also stop the sound by themselves when the page is hidden. */
export function restSound(on: boolean): void {
  resting = on
  for (const own of [context, forMusic]) if (own) void (on ? own.suspend() : own.resume()).catch(() => {})
}
/** What the browser counts about its own output. Not every browser does, and holes that arise behind it, in the sound system, are missing. */
interface Output { underrunEvents: number; underrunDuration: number; averageLatency: number }
/** How often and how long the output had nothing to play because the machine was too late, and how far it lies behind. Null: nobody counts. */
export function soundOutput(): { gaps: number; seconds: number; behind: number } | null {
  const all = [context, forMusic].flatMap((it) => (it as { playbackStats?: Output } | null)?.playbackStats ?? [])
  const sum = (of: (it: Output) => number) => all.reduce((before, it) => before + of(it), 0)
  return all.length > 0 ? { gaps: sum((it) => it.underrunEvents), seconds: sum((it) => it.underrunDuration), behind: Math.max(...all.map((it) => it.averageLatency)) } : null
}
function decoded(own: AudioContext, name: string): Promise<AudioBuffer> {
  let buffer = known.get(name)
  if (!buffer) known.set(name, buffer = fileBytes(name).then((bytes) => own.decodeAudioData(bytes)))
  return buffer
}

// ---- the mixer ----

let levels: Levels = NO_LEVELS
/** How loud every group, sound, track and voice is. Counts at once, also for what sounds already. */
export function setLevels(wanted: Levels): void {
  levels = soundBook.levels = wanted
  const to = (gain: GainNode, level: number) => { gain.gain.setTargetAtTime(level, gain.context.currentTime, 0.05) }
  if (voice) to(voice.gain, voice.loud * levelOfVoice(voice.who))
  for (const [name, bed] of beds) to(bed.level, soundBook.level(name))
  for (const channel of channels.values()) for (const piece of channel.playing) to(piece.level, levelOfTrack(piece.track))
}
const levelOfVoice = (who: string): number => (levels.groups['voices'] ?? 1) * (levels.voices[who] ?? 1)
const levelOfTrack = (track: string): number => (levels.groups['music'] ?? 1) * (levels.tracks[track] ?? 1)
export interface Heard { kind: 'sounds' | 'tracks' | 'voices'; name: string; /** It still sounds. */ now: boolean }
const lately = new Map<string, { kind: Heard['kind']; name: string; at: number }>()
const note = (kind: Heard['kind'], name: string) => { const key = `${kind} ${name}`; lately.delete(key); lately.set(key, { kind, name, at: performance.now() }); if (lately.size > 40) lately.delete(lately.keys().next().value!) }
/** What was heard, the newest first, for whoever wants to change its loudness. */
export function heardLately(): Heard[] {
  if (voice) note('voices', voice.who)
  for (const channel of channels.values()) if (channel.level > 0) for (const piece of channel.playing) note('tracks', piece.track)
  for (const [name, bed] of beds) if (bed.loud > 0) note('sounds', name)
  return [...lately.values()].reverse().map(({ kind, name, at }) => ({ kind, name, now: performance.now() - at < 700 }))
}

let voice: { who: string; loud: number; gain: GainNode; /** When it began, by the clock of the sound. */ began: number; speech: Speech } | null = null
/** Recordings that somebody has listened to already. */
const speeches = new WeakMap<AudioBuffer, Speech>()
function speechOf(buffer: AudioBuffer, text: string | undefined): Speech {
  if (!speeches.has(buffer)) speeches.set(buffer, listen(buffer.getChannelData(0), buffer.sampleRate, text))
  return speeches.get(buffer)!
}
/** What the mouth of whoever speaks does right now. Null: nobody speaks. */
export function mouthNow(): Mouth | null {
  if (!voice || !context) return null
  // What is computed now is heard a little later.
  return mouthAt(voice.speech, context.currentTime - voice.began - (context.outputLatency || context.baseLatency || 0))
}
/** Cuts off whoever speaks. */
let hushed: (() => void) | null = null
/** Somebody speaks or shouts, or is about to. */
export const voiceSounds = (): boolean => hushed !== null
/** One voice at a time; a new line cuts off the old one, whose `done` hears of it. Without sound the game goes on in silence. `text`: what is said in it, for the lips. Gives back how to stop it, which calls no `done`. */
export function playFile(name: string, volume: number, done?: (cut?: boolean) => void, who = 'narrator', as: 'voices' | 'calls' = 'voices', text?: string): () => void {
  hushed?.()
  let speaking: typeof voice = null
  let [source, over, free]: [AudioBufferSourceNode | null, boolean, () => void] = [null, false, () => {}]
  const stop = () => {
    over = true
    source?.stop()
    free()
    if (hushed === cut) hushed = null
  }
  const cut = () => {
    stop()
    done?.(true)
  }
  hushed = cut
  void (async () => {
    const own = await awake()
    const buffer = await decoded(own, name)
    if (over) return
    const gain = own.createGain()
    gain.gain.value = volume * levelOfVoice(who)
    const speech = speechOf(buffer, text)
    source = own.createBufferSource()
    source.buffer = buffer
    source.connect(gain).connect(own.destination)
    if (circuit?.[as]) free = stepBack()
    source.onended = () => {
      free()
      if (voice === speaking) voice = null
      if (over) return
      over = true
      if (hushed === cut) hushed = null
      done?.()
    }
    source.start()
    speaking = voice = { who, loud: volume, gain, began: own.currentTime, speech }
  })().catch((reason: unknown) => {
    console.warn('No sound:', reason)
    if (over) return
    over = true
    free()
    if (hushed === cut) hushed = null
    done?.()
  })
  return stop
}

// ---- steps, blows and weather ----

let effects: GainNode | null = null
let effectsLoud = 0
/** How loud steps, blows and weather are together. */
export function volumeOfEffects(volume: number): void {
  if (volume === effectsLoud) return
  effectsLoud = volume
  if (effects && context) effects.gain.setTargetAtTime(volume, context.currentTime, 0.05)
}
function effectsOf(own: AudioContext): GainNode {
  if (effects) return effects
  effects = own.createGain()
  effects.gain.value = effectsLoud
  // Ten blows at once are as loud as three, and do not crackle.
  const limit = own.createDynamicsCompressor()
  Object.assign(limit.threshold, { value: -12 })
  Object.assign(limit.ratio, { value: 6 })
  Object.assign(limit.attack, { value: 0.002 })
  Object.assign(limit.release, { value: 0.15 })
  limit.connect(own.destination)
  behind = limit
  enter(own)
  return effects
}

// ---- the room ----

/** Seconds in which one room goes over into another. */
const DOOR = 0.6
/** What stands behind all rooms. */
let behind: AudioNode | null = null
let room: Room = OPEN_AIR
let inside: { door: GainNode; leave(): void } | null = null
const echoes = new Map<string, AudioBuffer>()
function echo(own: AudioContext, of: Room): AudioBuffer {
  const key = `${of.seconds} ${of.bright}`
  const known = echoes.get(key)
  if (known) return known
  const [left, right] = echoOf(of, own.sampleRate)
  const buffer = own.createBuffer(2, left.length, own.sampleRate)
  buffer.copyToChannel(left, 0)
  buffer.copyToChannel(right, 1)
  // Somebody who tries out rooms for an hour shall not fill the memory.
  if (echoes.size >= 8) echoes.delete(echoes.keys().next().value!)
  echoes.set(key, buffer)
  return buffer
}
/** An equalizer, and beside the plain sound its echo. Rooms cannot be changed while they sound, or they crackle: another one fades in. */
function build(own: BaseAudioContext, of: Room, out: AudioNode, answer: () => AudioBuffer): { door: GainNode; leave(): void } {
  const door = own.createGain()
  const band = (type: BiquadFilterType, hertz: number, gain: number, q = 0.7) => { const it = own.createBiquadFilter(); it.type = type; it.frequency.value = hertz; it.gain.value = gain; it.Q.value = q; return it }
  const bands = [...(of.low ? [band('lowshelf', 220, of.low)] : []), ...(of.mid ? [band('peaking', 1000, of.mid)] : []), ...(of.high ? [band('highshelf', 3000, of.high)] : [])]
  const last = bands.reduce<AudioNode>((before, it) => before.connect(it), door)
  const ends: AudioNode[] = [last]
  last.connect(out)
  if (of.reverb > 0) {
    const [late, wall, wet] = [own.createDelay(0.3), own.createConvolver(), own.createGain()]
    late.delayTime.value = of.after
    wall.buffer = answer()
    // The browser levels every echo to the power of noise, which is quiet beside a step.
    wet.gain.value = of.reverb * 2
    last.connect(late).connect(wall).connect(wet).connect(out)
    ends.push(wet)
  }
  return { door, leave: () => { for (const it of ends) it.disconnect() } }
}
/** Goes into the room that is wanted. What still echoes in the old one may end there. */
function enter(own: AudioContext): void {
  if (!effects || !behind) return
  const [old, now] = [inside, own.currentTime]
  inside = build(own, room, behind, () => echo(own, room))
  if (old) {
    inside.door.gain.setValueAtTime(0, now)
    inside.door.gain.linearRampToValueAtTime(1, now + DOOR)
    old.door.gain.setValueAtTime(old.door.gain.value, now)
    old.door.gain.linearRampToValueAtTime(0, now + DOOR)
    setTimeout(() => { effects?.disconnect(old.door); old.leave() }, (DOOR + 8.5) * 1000)
  }
  effects.connect(inside.door)
}
/** What kind of room steps, blows and weather sound in. Music, voices and dice stay as they are. */
export function setRoom(wanted: Room): void {
  if (Object.entries(wanted).every(([key, value]) => room[key as keyof Room] === value)) return
  room = { ...wanted }
  if (context) enter(context)
}

// ---- who steps back for whom ----

let circuit: Ducking | null = null
/** Null: nobody steps back. */
export function setDucking(wanted: Ducking | null): void { circuit = wanted }
/** `shows` is the music that shows play. It has to keep time with their sounds, so it lies in the output of those. */
type Bus = 'music' | 'shows' | 'around'
const buses = new Map<Bus, GainNode>()
/** All music goes through one of these, and all beds through another. */
function busOf(own: AudioContext, name: Bus): GainNode {
  let bus = buses.get(name)
  if (!bus) {
    bus = own.createGain()
    bus.connect(name === 'around' ? effectsOf(own) : own.destination)
    // Somebody may be in front already.
    if (inFront > 0 && circuit) bus.gain.value = leftOf(circuit, name)
    buses.set(name, bus)
  }
  return bus
}
let inFront = 0
const leftOf = (said: Ducking, name: Bus): number => (name === 'around' ? said.around : said.music)
/** Something is in front now. Gives back how to say that it is over; the last one to say so lets everything come again. */
function stepBack(): () => void {
  const said = circuit
  if (!said) return () => {}
  // After three of these times a glide has all but arrived.
  if (inFront++ === 0) for (const [name, bus] of buses) bus.gain.setTargetAtTime(leftOf(said, name), bus.context.currentTime, said.down / 3)
  let over = false
  return () => {
    if (over) return
    over = true
    if (--inFront === 0) for (const bus of buses.values()) bus.gain.setTargetAtTime(1, bus.context.currentTime, said.up / 3)
  }
}
const taken = new Map<string, Promise<AudioBuffer>>()
const takeOf = (own: AudioContext, take: string): Promise<AudioBuffer> => {
  let buffer = taken.get(take)
  if (!buffer) taken.set(take, buffer = takeBytes(take).then((bytes) => own.decodeAudioData(bytes)))
  return buffer
}
export interface SoundOptions {
  /** 1 is as `sounds.yaml` says. */
  loud?: number
  /** -1 is left, 1 is right. */
  pan?: number
  /** 2 is twice as fast and an octave higher. */
  pitch?: number
  /** Begins so many seconds from now. The pause in the background holds it. */
  after?: number
  /** What is higher does not get through, in Hz: a wall, or a long way. */
  muffle?: number
}
/** So many at once at most. Nobody can tell more of them apart. */
const MOST = 28
/** Below this loudness nobody steps back for a sound. */
const FAINT = 0.25
/** Whoever comes later than this, because the recording had to be read first, says nothing. */
const LATE = 0.25
let sounding = 0
/** Plays a sound by its name, one of its takes. As many as there are can sound together. Without a recording nothing happens. */
export function playSound(name: string, { loud = 1, pan = 0, pitch = 1, after = 0, muffle }: SoundOptions = {}): void {
  if (effectsLoud <= 0 || resting || sounding >= MOST) return
  const found = soundBook.pick(name)
  if (!found) return
  loud *= soundBook.level(name)
  if (found.loud * loud < 0.004) return
  if (after < 1) note('sounds', name)
  const asked = performance.now()
  void (async () => {
    const own = await awake()
    // The browser has waited for the first click, and all that was to sound until then is over.
    if (performance.now() - asked > LATE * 1000) return
    const due = own.currentTime + after
    const buffer = await takeOf(own, found.take)
    if (own.currentTime > due + LATE || sounding >= MOST) return
    const [source, gain] = [own.createBufferSource(), own.createGain()]
    source.buffer = buffer
    source.playbackRate.value = found.pitch * pitch
    gain.gain.value = found.loud * loud
    let last: AudioNode = source.connect(gain)
    if (muffle !== undefined) last = last.connect(lowPass(own, muffle))
    if (pan !== 0) { const side = own.createStereoPanner(); side.pan.value = Math.max(-1, Math.min(1, pan)); last = last.connect(side) }
    last.connect(effectsOf(own))
    sounding++
    source.onended = () => { sounding--; last.disconnect() }
    const from = Math.max(own.currentTime, due)
    source.start(from)
    // One that is hardly heard is not in front.
    if (circuit?.by.includes(name) && gain.gain.value >= FAINT) {
      // The clock of the sound stands still in the background, so a node of its own counts the time.
      const count = own.createConstantSource()
      const free = stepBack()
      count.onended = free
      count.start(from)
      count.stop(from + frontOf(buffer.getChannelData(0), buffer.sampleRate))
    }
  })().catch((reason: unknown) => console.warn(`The sound "${name}" cannot be played:`, reason))
}
/** Reads recordings before they are needed, so that the first step is not late. */
export function readySounds(names: Iterable<string>): void {
  for (const name of names) for (const take of soundBook.takesOf(name)) if (!taken.has(take)) waiting.add(take)
  if (context?.state === 'running') void readAhead(context)
}
/** Takes that are wanted soon. Before the first click there is nothing that could read them. */
const waiting = new Set<string>()
let reading = false
/** A few at a time, so that they do not stand in the way of the pictures and voices. */
async function readAhead(own: AudioContext): Promise<void> {
  if (reading || effectsLoud <= 0) return
  reading = true
  while (waiting.size > 0) {
    const some = [...waiting].slice(0, 6)
    for (const take of some) waiting.delete(take)
    await Promise.all(some.map((take) => takeOf(own, take).catch(() => {})))
  }
  reading = false
}
const OPEN = 20000
function lowPass(own: AudioContext, hertz: number): BiquadFilterNode {
  const filter = own.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = Math.min(OPEN, hertz)
  return filter
}

/** Seconds in which a bed changes, and those that its end lies over its beginning. */
const GLIDE = 1
const SEAM = 2
interface Playing { gain: GainNode; /** The mixer. */ level: GainNode; filter: BiquadFilterNode; source: AudioBufferSourceNode | null; loud: number; muffle: number; gone: ReturnType<typeof setTimeout> | null }
const beds = new Map<string, Playing>()
/** Lets exactly these sounds go on and on, such as rain, each as loud as said. What is not named fades out. Loudness and muffle glide over. */
export function playAmbience(wanted: Readonly<Record<string, Bed>>): void {
  const all = Object.entries(wanted).flatMap(([name, bed]) => { const { loud, muffle = OPEN } = typeof bed === 'number' ? { loud: bed } : bed; return loud > 0 && soundBook.has(name) ? [{ name, loud, muffle }] : [] })
  if (all.length === 0 && beds.size === 0) return
  void awake().then((own) => {
    for (const [name, bed] of beds) if (bed.loud > 0 && !all.some((it) => it.name === name)) glide(own, name, bed, 0, bed.muffle)
    for (const { name, loud, muffle } of all) {
      const bed = beds.get(name) ?? lay(own, name, muffle)
      if (bed.loud !== loud || bed.muffle !== muffle) glide(own, name, bed, loud, muffle)
    }
  }).catch((reason: unknown) => console.warn('No ambience:', reason))
}
function glide(own: AudioContext, name: string, bed: Playing, loud: number, muffle: number): void {
  Object.assign(bed, { loud, muffle })
  bed.gain.gain.setTargetAtTime(loud, own.currentTime, GLIDE / 3)
  bed.filter.frequency.setTargetAtTime(Math.min(OPEN, muffle), own.currentTime, GLIDE / 3)
  if (bed.gone) clearTimeout(bed.gone)
  bed.gone = loud > 0 ? null : setTimeout(() => {
    bed.source?.stop()
    bed.level.disconnect()
    beds.delete(name)
  }, GLIDE * 2500)
}
function lay(own: AudioContext, name: string, muffle: number): Playing {
  const bed: Playing = { gain: own.createGain(), level: own.createGain(), filter: lowPass(own, muffle), source: null, loud: 0, muffle, gone: null }
  bed.gain.gain.value = 0
  bed.level.gain.value = soundBook.level(name)
  bed.gain.connect(bed.filter).connect(bed.level).connect(busOf(own, 'around'))
  beds.set(name, bed)
  const found = soundBook.pick(name)!
  // It is long, so it is not kept once it is silent.
  void takeBytes(found.take).then((bytes) => own.decodeAudioData(bytes)).then((buffer) => {
    if (beds.get(name) !== bed) return
    const overlap = Math.round(Math.min(SEAM, buffer.duration / 4) * buffer.sampleRate)
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => goRound(buffer.getChannelData(i), overlap))
    const round = own.createBuffer(channels.length, channels[0]!.length, buffer.sampleRate)
    channels.forEach((channel, i) => round.copyToChannel(channel, i))
    const [source, level] = [own.createBufferSource(), own.createGain()]
    level.gain.value = found.loud
    bed.source = Object.assign(source, { buffer: round, loop: true })
    source.connect(level).connect(bed.gain)
    source.start()
  }).catch((reason: unknown) => { beds.delete(name); console.warn(`The sound "${name}" cannot be played:`, reason) })
  return bed
}

// ---- music ----

/** Seconds in which one music goes over into another, and the end of a piece into the beginning of the next. */
const FADE = 1.4
const LOOP = 2.5
/** The next piece is made ready this many seconds before it is needed. */
const AHEAD = 15
interface Channel { gain: GainNode; level: number; again: ReturnType<typeof setTimeout> | null; playing: { source: AudioBufferSourceNode; track: string; /** The mixer. */ level: GainNode }[]; gone: ReturnType<typeof setTimeout> | null; /** What plays, and when its first note was or would have been. */ now: { track: string; since: number } | null }
const channels = new Map<string, Channel>()
/** Where a music was when it went silent. It goes on there. */
const left = new Map<string, { track: string; at: number }>()
export const forgetMusic = (): void => left.clear()
/** Plays exactly this music: tracks and lists by name, with their loudness. What is not named fades out, and what sounds already goes on. */
export function playMusic(mix: Record<string, number>, box: Jukebox): void {
  const wanted = Object.entries(mix).filter(([name]) => box.now(name) !== null)
  if (wanted.length === 0 && channels.size === 0) return
  void awakeForMusic().then((own) => {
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
    for (const { source } of channel.playing) source.stop()
    channel.gain.disconnect()
    channels.delete(name)
  }, FADE * 1600)
}
function begin(own: AudioContext, name: string, box: Jukebox): Channel {
  const gain = own.createGain()
  gain.gain.value = 0
  gain.connect(busOf(own, 'music'))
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
    const [source, own1, level, now] = [own.createBufferSource(), own.createGain(), own.createGain(), own.currentTime]
    level.gain.value = levelOfTrack(track)
    const loop = Math.min(LOOP, buffer.duration / 4)
    const end = now + buffer.duration - from
    source.buffer = buffer
    own1.gain.setValueAtTime(first ? 1 : 0, now)
    if (!first) own1.gain.linearRampToValueAtTime(1, now + loop)
    own1.gain.setValueAtTime(1, end - loop)
    own1.gain.linearRampToValueAtTime(0, end)
    source.connect(own1).connect(level).connect(gain)
    source.onended = () => { level.disconnect(); channel.playing = channel.playing.filter((other) => other.source !== source) }
    source.start(0, from)
    channel.playing.push({ source, track, level })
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
    forShows.music.connect(busOf(own, 'shows'))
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
/** The loudest music of the scene, and where in it we are. What counts is what is heard now, not what lies in store. */
export function mainMusic(): { track: string; time: number } | null {
  const [loudest] = [...channels.values()].filter((channel) => channel.level > 0 && channel.now).sort((a, b) => b.level - a.level)
  return loudest?.now && forMusic ? { track: loudest.now.track, time: Math.max(0, forMusic.currentTime - (forMusic.outputLatency || 0) - loudest.now.since) } : null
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
  volume *= levels.groups['dice'] ?? 1
  if (volume <= 0) return
  try {
    const own = main()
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

/** Two hands, worked out here, for whoever wants to hear a room. */
export function clap(): void {
  void awake().then((own) => {
    const buffer = own.createBuffer(1, Math.round(own.sampleRate * 0.12), own.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (own.sampleRate * 0.009))
    const [source, body, gain] = [own.createBufferSource(), own.createBiquadFilter(), own.createGain()]
    source.buffer = buffer
    body.type = 'bandpass'
    body.frequency.value = 1300
    body.Q.value = 0.8
    gain.gain.value = 1.6
    source.connect(body).connect(gain).connect(effectsOf(own))
    source.onended = () => gain.disconnect()
    source.start()
  }).catch((reason: unknown) => console.warn('No sound:', reason))
}

/** Five tones that sound well in any combination, so every score is music. */
const SCALE = [0, 3, 5, 7, 10]
const pitch = (voice: number, beat: number) => 220 * 2 ** ((SCALE[(voice * 2 + beat) % 5]! + 12 * Math.floor((voice * 2 + beat) / 5)) / 12)
/** The score sounds: a chord for each beat, fuller where one deed builds on another, a wrong one where it breaks. */
export function playScore({ kind, voices, beat, linked }: { kind: 'beat' | 'break' | 'end'; voices: number[]; beat: number; linked: boolean }, volume: number): void {
  try {
    const own = main()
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
