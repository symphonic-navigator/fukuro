import type { Sequence } from '@fukuro/crpg'

export const sequences: Record<string, Sequence> = {
  'gate-falls': {
    doc: 'The gate falls shut, and somebody stands in front of it.',
    params: { slowly: 'flag' },
    // What changes, in this order. Everybody gets all of it, whether they watch or not.
    effects: [
      { do: 'set-object', with: { object: 'gate', to: 'closed' } },
      { do: 'arrive', with: { character: 'character.warden' } },
    ],
    // What there is to see.
    async show(stage) {
      await stage.look({ on: 'gate', rotation: 30, tilt: 25, zoom: 12 }, stage.with['slowly'] ? 3 : 1.5)
      stage.next() // The gate.
      await stage.wait(0.6)
      stage.next() // The warden.
      await stage.look({ on: 'character.warden', zoom: 5 }, 2)
      await stage.wait(1)
    },
  },
}
