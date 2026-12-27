import { describe, expect, it } from 'vitest'
import { fittingScale, ownUnits, scaledMedia } from '../src/scale.ts'

describe('the size of the interface', () => {
  it('asks for more room before a layout for large windows is used', () => {
    expect(scaledMedia('(max-width: 860px) and (max-height: 500px)', 1.5)).toBe('(max-width: 1290px) and (max-height: 750px)')
    expect(scaledMedia('(width >= 40rem)', 2)).toBe('(width >= 80rem)')
  })
  it('leaves alone what is no length', () => {
    expect(scaledMedia('(pointer: coarse) and (min-resolution: 2dppx)', 1.5)).toBe('(pointer: coarse) and (min-resolution: 2dppx)')
  })
  it('measures the window in units that do not grow along', () => {
    expect(ownUnits('width: min(760px, calc(100vw - 16px)); max-height: 88dvh;')).toBe('width: min(760px, calc(calc(100 * var(--ui-vw)) - 16px)); max-height: calc(88 * var(--ui-vh));')
    expect(ownUnits('margin: -2.5vh .5vmin;')).toBe('margin: calc(-2.5 * var(--ui-vh)) calc(.5 * var(--ui-vmin));')
  })
  it('does not touch names, texts and addresses', () => {
    for (const css of ['background: url(data:x/5vh);', 'content: "5vw";', '--a5vh: 1px;']) expect(ownUnits(css)).toBe(css)
  })
  it('never leaves less than a small phone, and never shrinks below what was drawn because of it', () => {
    expect(fittingScale(2, 1500, 800)).toBe(2)
    expect(fittingScale(2, 800, 480)).toBe(1.5)
    expect(fittingScale(1.5, 700, 300)).toBe(1)
    expect(fittingScale(0.8, 700, 300)).toBe(0.8)
  })
})
