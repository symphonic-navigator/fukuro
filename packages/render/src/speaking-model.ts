import type { Mouth } from '@fukuro/body'
import type { Mesh, Object3D } from 'three/webgpu'

/** How strong each target is for a mouth. The names are the usual ones of faces that are made to speak. */
export function strengths({ open, wide, shut, bite }: Mouth): Record<string, number> {
  const [round, apart, free] = [Math.max(0, -wide), Math.max(0, wide), 1 - shut]
  // Round lips come forward around a small hole, so they show few teeth. For F and V the jaw stays up.
  const lips = open * (1 - 0.65 * round) * free
  return {
    jawOpen: open * 0.72 * (1 - 0.7 * bite) * (1 - 0.3 * round) * free,
    mouthUpperUp: lips * 0.5 + bite * 0.3 * free,
    mouthLowerDown: lips * 0.2 * (1 - bite) + apart * 0.08 * free,
    mouthPucker: round * 0.9,
    mouthStretch: apart * 0.6,
    mouthPress: shut,
    mouthRollLower: bite,
  }
}

/**
 * A mouth for a model from a file: use it as the `speak` of its figure. It moves the targets the model has, on all of its meshes.
 * A target may be split into a left and a right one, as in `mouthStretchLeft` or `mouthStretch_L`. `null`: the model has no
 * `jawOpen`, so it cannot speak. How a head gets such targets: docs/cookbook/let-lips-move.md
 */
export function speakWith(model: Object3D): ((mouth: Mouth, much: number) => void) | null {
  const known = Object.keys(strengths({ open: 0, wide: 0, shut: 0, bite: 0 }))
  const moving: { to: number[]; at: number; name: string }[] = []
  model.traverse((it) => {
    const { morphTargetDictionary: names, morphTargetInfluences: to } = it as Mesh
    if (!names || !to) return
    for (const [own, at] of Object.entries(names)) {
      const name = own.replace(/(?:_?(?:Left|Right)|_[LR])$/, '')
      if (known.includes(name)) moving.push({ to, at, name })
    }
  })
  if (!moving.some(({ name }) => name === 'jawOpen')) return null
  return (mouth, much) => {
    const strong = strengths(mouth)
    for (const { to, at, name } of moving) to[at] = strong[name]! * much
  }
}
