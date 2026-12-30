// On the way to another scene there is only the dark picture and the name of the place. Once the bars, faces and buttons were drawn above it.
import { globSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const root = new URL('../../../', import.meta.url).pathname
/** What lies above on purpose: what hangs on the pointer, and the flicker of the lamp, which darkens everything. */
const ABOVE = ['.ui-ghost', '.ui-item-ghost', '.g-dark']
const layers = globSync(['apps/studio/src/**/*.css', 'apps/player/frame/*.css', 'packages/{ui,game}/src/**/*.css'], { cwd: root })
  .flatMap((file) => [...readFileSync(root + file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)])
  .flatMap(([, who, what]) => [...what!.matchAll(/(?<![\w-])z-index:\s*(-?\d+)/g)].map(([, z]) => ({ who: who!.trim(), z: Number(z) })))

it('nothing of the interface lies above the dark picture between two scenes', () => {
  const veil = layers.find(({ who }) => who === '.veil')!
  expect(layers.length).toBeGreaterThan(50)
  expect(layers.filter(({ who, z }) => who !== '.veil' && z >= veil.z && !ABOVE.includes(who))).toEqual([])
})
