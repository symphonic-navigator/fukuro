// A house in a storm: the wind presses against it, now and then a gust makes the lamps duck and the door rattle.
import { defineShow } from '@fukuro/game'

export const DRAFTY_HOUSE = defineShow({
  name: 'drafty-house',
  doc: 'Wind around a house. Now and then a gust makes the lamps duck and something rattle.',
  live: true,
  params: {
    wind: { kind: 'text', doc: 'The sound of the wind', default: 'wind-in-trees' },
    rattle: { kind: 'text', doc: 'What a gust makes rattle, as a sound', default: 'beam-creak' },
    at: { kind: 'text', doc: 'Where it rattles: the key of an object. Empty: all around', default: '' },
    least: { kind: 'number', doc: 'Seconds from one gust to the next at least', default: 12 },
    most: { kind: 'number', doc: 'And at most', default: 40 },
  },
  async run(stage) {
    let before = ''
    for (;;) {
      // Read anew each time, so that whoever turns a parameter hears it after the next gust.
      const { wind, rattle, at, least, most } = stage.with
      if (before && before !== wind) stage.bed(before, null)
      before = String(wind)
      stage.bed(before, { loud: 0.25, muffle: 900 })
      await stage.wait(Number(least), Number(most))
      // The storm outside may answer the gust. It says no if it has only just struck.
      if (Math.random() < 0.3) stage.strike({ distance: 0.4, strength: 0.6 })
      stage.bed(String(wind), { loud: 0.7, muffle: 1600 })
      stage.dim(0.55, 0.4)
      await stage.wait(0.5, 1)
      stage.play(String(rattle), { loud: 0.7, ...(at ? { at: String(at) } : {}) })
      await stage.wait(1, 2.5)
      stage.dim(1, 1.5)
    }
  },
})
