// Scripts that choose music, on top of those that are always there. A scene names them: { script: market-day, params: { … } }.
import { defineMusicScript } from '@fukuro/crpg'

export const scripts = [
  defineMusicScript({
    name: 'market-day', doc: 'Another music on every market day, while the sun is up.',
    params: {
      market: { kind: 'music', doc: 'On a market day' },
      usual: { kind: 'music', doc: 'At any other time' },
      every: { kind: 'number', doc: 'From one market day to the next', from: 1, to: 30, unit: 'days', default: 7 },
    },
    run({ day, hour, params }) {
      const market = day % Number(params['every']) === 0 && hour >= 6 && hour < 20
      return String(params[market ? 'market' : 'usual'])
    },
  }),
]
