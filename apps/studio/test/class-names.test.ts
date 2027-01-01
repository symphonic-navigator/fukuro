// A class has one home. Styles are packed in another order than they are written, so the same name for two things looks right in one build and wrong in the other.
import { globSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { expect, test } from 'vitest'

test('no class of the interface is drawn by two files', () => {
  const homes = new Map<string, Set<string>>()
  for (const file of globSync('apps/studio/src/**/*.css')) {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    // Only what stands alone is the thing itself. In a longer selector somebody places or changes it.
    for (const [, name] of css.matchAll(/(?:^|[{};])\s*\.(g-[a-z-]+)\s*\{/g)) homes.set(name!, (homes.get(name!) ?? new Set()).add(basename(file)))
  }
  expect(homes.size).toBeGreaterThan(50)
  expect([...homes].filter(([, files]) => files.size > 1).map(([name, files]) => `${name}: ${[...files].join(', ')}`)).toEqual([])
})
