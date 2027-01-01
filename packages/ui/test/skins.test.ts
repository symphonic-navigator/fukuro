import { existsSync } from 'node:fs'
import { describe, expect, test, vi } from 'vitest'
import { addPicture, fetchPictures, hasPicture, pictureNow } from '../src/pictures.ts'
import { setScenery } from '../src/skin/scenery.ts'
import { addSkin, artOf, DEFAULT_SKIN, EVERYWHERE, FLICKER, FLICKER_LENGTH, flickerAt, pictureNames, picturesFor, seamAt, sidesOf, SKIN_NAMES, skinCalled, skinNames, skinOf, SKINS } from '../src/skin/skins.ts'

test('every look has all of its pictures', () => {
  const missing = [...SKIN_NAMES.flatMap((name) => sidesOf(name)).flatMap(artOf), ...EVERYWHERE].filter((name) => !existsSync(new URL(`../src/skin/art/${name}.webp`, import.meta.url)))
  expect(missing).toEqual([])
})
test('a look nobody knows any more becomes the usual one', () => {
  expect(skinOf('gone')).toBe(DEFAULT_SKIN)
  expect(skinOf(null)).toBe(DEFAULT_SKIN)
  expect(skinOf('toString')).toBe(DEFAULT_SKIN)
  expect(skinOf('wire-and-thorns')).toBe('wire-and-thorns')
})
test('the seam gives each side its share, and never the whole screen', () => {
  expect(seamAt(0)).toBe(0.5)
  expect(seamAt(1)).toBeCloseTo(0.9)
  expect(seamAt(-1)).toBeCloseTo(0.1)
  expect(seamAt(7)).toBeCloseTo(0.9)
})
test('the change begins with the old look in the light and ends with the new one in the light', () => {
  expect(flickerAt(0)).toEqual({ dark: 0, next: false })
  expect(flickerAt(FLICKER_LENGTH)).toEqual({ dark: 0, next: true })
})
test('the screen flashes at most three times in any second', () => {
  // A flash is a pair of opposing changes: dark, and bright again.
  const bright = FLICKER.filter((step, i) => step.dark !== undefined && step.dark < 0.5 && i > 0 && flickerAt(step.at - 1).dark >= 0.5).map((s) => s.at)
  for (const from of bright) expect(bright.filter((at) => at >= from && at < from + 1000).length).toBeLessThanOrEqual(3)
})

describe('a look that a game brings', () => {
  addSkin('ice', { name: 'Ice', basedOn: 'wire-and-thorns', colors: { lamp: '#cfeaff' } })
  test('is one more look, and what it says nothing about is as in the one below it', () => {
    expect(skinNames()).toEqual([...SKIN_NAMES, 'ice'])
    expect(skinOf('ice')).toBe('ice')
    expect(skinCalled('ice').colors).toMatchObject({ lamp: '#cfeaff', night: SKINS['wire-and-thorns'].colors.night })
    // Of its own, so that its pictures never show in ours.
    expect(sidesOf('ice')).toEqual(['ice.wire', 'ice.thorns'])
    expect(sidesOf('wire-and-thorns')).toEqual(['wire', 'thorns'])
  })
  test('one picture can be for everything, for a side, for a light, or for both', () => {
    expect(picturesFor('big', 'wire', 'lit')).toEqual(['big-wire-lit', 'big-wire', 'big-lit', 'big'])
    expect(picturesFor('cloth', 'thorns')).toEqual(['cloth-thorns', 'cloth'])
    expect(pictureNames('wire-and-thorns')).toEqual(expect.arrayContaining(['plank', 'plank-thorns-dim', 'cloth-wire']))
    expect(pictureNames('driftwood')).not.toContain('plank-wire')
    // The frame around whoever is selected has no sides and no light of its own.
    expect(pictureNames('wire-and-thorns').filter((name) => name.startsWith('chosen'))).toEqual(['chosen'])
  })
})
describe('pictures of a game', () => {
  const find = async (address: string) => `found:${address}`
  test('those of a look win over those for every look, and without any there is ours', async () => {
    addPicture(null, 'items', 'moon-key', { load: async () => 'every.png', tinted: false })
    addPicture('ice', 'items', 'moon-key', { load: async () => 'ice.png', tinted: false })
    expect(hasPicture('items', 'moon-key')).toBe(true)
    expect(pictureNow('items', 'moon-key')).toBe(null)
    await fetchPictures('ice', find)
    expect(pictureNow('items', 'moon-key')?.src).toBe('found:every.png')
    setScenery({ skin: 'ice' })
    expect(pictureNow('items', 'moon-key')?.src).toBe('found:ice.png')
    setScenery({ skin: DEFAULT_SKIN })
    expect(pictureNow('symbols', 'moon-key')).toBe(null)
  })
  test('a broken one costs only itself', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {})
    addPicture(null, 'symbols', 'map', { load: async () => { throw new Error('gone') }, tinted: true })
    addPicture(null, 'symbols', 'bag', { load: async () => 'bag.svg', tinted: true })
    await fetchPictures(DEFAULT_SKIN, find)
    expect(pictureNow('symbols', 'map')).toBe(null)
    expect(pictureNow('symbols', 'bag')).toEqual({ src: 'found:bag.svg', tinted: true })
    expect(said).toHaveBeenCalledOnce()
    said.mockRestore()
  })
})
