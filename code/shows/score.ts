// Which jets fire on which beat. Only arithmetic, so it can be tested without a stage.

/** The song, measured by ear and ruler: it falls silent, holds its breath, and drops. From there on it goes round in 16 bars. */
export const SONG = { breath: 46.75, drop: 50.01, bpm: 144, bars: 16 }
export const LOOP: [number, number] = [SONG.drop, SONG.drop + (SONG.bars * 4 * 60) / SONG.bpm]
export const JETS = 24
/** Below this share of life every bar is a full salvo. */
export const LOUD = 0.15

export interface Salvo { /** Jets by number. */ jets: number[]; /** Seconds at full height. */ hold: number; strength: number; /** The bowls on the pillars take part. */ all: boolean }
const SHORT = 0.2
const LONG = 0.35
const some = (which: (i: number) => boolean) => Array.from({ length: JETS }, (_, i) => i).filter(which)
/** Beat 0 is the drop. After it, four bars repeat: everything at once, a wave around the hall, left against right, a double wave. */
export function salvoOn(beat: number, life: number): Salvo | null {
  const everything = (hold: number, strength: number): Salvo => ({ jets: some(() => true), hold, strength, all: true })
  if (beat < 0) return null
  if (beat === 0) return everything(0.95, 1.35)
  const [bar, of] = [Math.floor(beat / 4) % 4, beat % 4]
  if (life < LOUD && of === 0) return everything(LONG, 1.15)
  if (bar === 0) return of === 0 ? everything(LONG, 1.1) : null
  if (bar === 1) return { jets: some((i) => Math.floor((i / JETS) * 4) === of), hold: SHORT, strength: 1, all: false }
  if (bar === 2) return of % 2 === 0 ? { jets: some((i) => i % 2 === of / 2), hold: SHORT, strength: 1, all: false } : null
  return { jets: some((i) => Math.floor((i / JETS) * 8) % 4 === of), hold: of === 3 ? LONG : SHORT, strength: 1, all: false }
}
