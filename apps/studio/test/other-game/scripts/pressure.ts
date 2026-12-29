// Steam all around the picture. The more of the crew are down, the hotter it gets.
import { defineScript } from '@fukuro/game/scripts'

export const pressure = defineScript({
  name: 'pressure', at: 'combat', doc: 'The edge of the picture glows as soon as one of the crew is hurt badly.',
  run({ phase, game }) {
    if (phase === 'won' && game.state('state.gate-open') === true) return { sub: 'And the gate is open' }
    if (phase !== 'fight') return null
    return game.people.some((p) => p.mine && p.health < 0.5) ? { edge: '#ff7a1a', strength: 0.9 } : null
  },
})
