import { defineScript } from '@fukuro/game/scripts'

export const nightShift = defineScript({
  name: 'night-shift', at: 'night', doc: 'After dark the machines walk, and never alone.',
  params: { least: { kind: 'number', doc: 'So many at least.', from: 1, to: 6, step: 1, default: 2 } },
  run({ tags, fitting, params }) {
    if (!tags.includes('foundry') || fitting.length === 0) return null
    const { creature, count } = fitting[0]!
    return Array.from({ length: Math.max(count, params.least) }, () => creature)
  },
})
