// The card beside the bar takes the largest shape that fits the window. The browser is played by hand here: a card that is so and so high.
import { afterEach, expect, it, vi } from 'vitest'
import { fitCard } from '../src/gui/fit-card.ts'

afterEach(() => vi.unstubAllGlobals())
/** Its foot stands at 500, the window is 1000 wide. Two columns halve it, smaller letters shrink it. `line`: what lies at the top. */
function shape(height: number, line = 0) {
  vi.stubGlobal('innerWidth', 1000)
  vi.stubGlobal('getComputedStyle', () => ({ scrollMarginTop: `${line}px` }))
  let share = 1
  const dataset: Record<string, string> = {}
  const rect = () => ({ top: 500 - (height / (dataset['wide'] === undefined ? 1 : 2)) * share, bottom: 500, left: 100, right: 900 })
  const style = { setProperty: (_: string, to: string) => { share = Number(/([\d.]+)\)$/.exec(to)![1]) }, removeProperty: () => { share = 1 } }
  fitCard({ dataset, style, getBoundingClientRect: rect, children: [{ getBoundingClientRect: rect }] } as unknown as HTMLElement)
  return { wide: dataset['wide'] !== undefined, share, top: rect().top }
}
it('leaves a card alone that has room', () => expect(shape(480)).toMatchObject({ wide: false, share: 1 }))
it('takes two columns before the letters get smaller', () => expect(shape(900)).toMatchObject({ wide: true, share: 1 }))
it('makes the letters smaller only as far as it has to', () => expect(shape(1070)).toMatchObject({ wide: true, share: 0.92 }))
it('stays below what lies at the top of the window', () => {
  expect(shape(480, 60).wide).toBe(true)
  expect(shape(1000, 60).top).toBeGreaterThanOrEqual(60)
})
