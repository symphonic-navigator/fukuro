// A film from the time when they still turned them by hand: brown, grainy, with scratches, and never quite steady.
import { defineLook } from '@fukuro/game'
import { dot, float, floor, hash, mix, screenCoordinate, smoothstep, step, vec2, vec3 } from '@fukuro/game/tsl'

export const OLD_FILM = defineLook({
  name: 'old-film',
  doc: 'Brown and grainy, with scratches, as from an old projector.',
  paint({ at, uv, pixel, time }) {
    const frame = floor(time.mul(16))
    const place = uv.add(vec2(0, hash(frame).sub(0.5).mul(3)).mul(pixel))
    const light = dot(at(place), vec3(0.3, 0.59, 0.11)).mul(hash(frame.add(7)).mul(0.1).add(0.98))
    const grain = hash(screenCoordinate.x.add(screenCoordinate.y.mul(1931)).add(frame.mul(97))).sub(0.5).mul(0.14)
    const scratch = step(0.72, hash(frame.mul(0.25).floor())).mul(smoothstep(1.4, 0.2, uv.x.sub(hash(frame.mul(0.25).floor().add(3))).abs().div(pixel.x))).mul(0.35)
    const edge = smoothstep(0.85, 0.35, uv.sub(0.5).length())
    return mix(vec3(0.09, 0.06, 0.04), vec3(1, 0.9, 0.7), smoothstep(0.02, 0.95, light)).add(grain).add(scratch).mul(mix(float(0.35), float(1), edge)).clamp(0, 1)
  },
})
