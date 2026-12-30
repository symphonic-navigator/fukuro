// Steam all around the picture. The more of the crew are down, the hotter it gets.
import { defineScript } from '@fukuro/game/scripts'

export const pressure = defineScript({
  name: 'pressure', at: 'combat', doc: 'The edge of the picture glows as soon as one of the crew is hurt badly.',
  params: {
    below: { kind: 'share', doc: 'Hurt badly means that less life than this is left', default: 0.5 },
    glow: { kind: 'color', doc: 'The color of hot iron', default: '#ff7a1a' },
  },
  run({ phase, game, params }) {
    if (phase === 'won' && game.state('state.gate-open') === true) return { sub: 'And the gate is open' }
    if (phase !== 'fight') return null
    return game.people.some((p) => p.mine && p.health < params.below) ? { edge: params.glow, strength: 0.9 } : null
  },
})
