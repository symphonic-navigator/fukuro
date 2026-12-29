// Dust in ripples, as the draught of the furnaces leaves it.
import { defineGroundPaint } from '@fukuro/game'
import { float, sin, smoothstep } from '@fukuro/game/tsl'

export const SOOT = defineGroundPaint({
  name: 'soot',
  doc: 'Black dust in ripples.',
  paint({ at, cover, tint, noise }) {
    const drift = noise(at.mul(0.2))
    const ripple = smoothstep(-0.4, 1, sin(at.x.add(at.y.mul(0.4)).mul(9).add(drift.z.mul(12))))
    return { color: tint.mul(ripple.mul(0.6).add(0.5)), opacity: cover.mul(0.9), rough: float(1) }
  },
})
