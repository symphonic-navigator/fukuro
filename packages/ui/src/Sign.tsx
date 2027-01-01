/** @jsxImportSource react */
// The sign of something a hero can do: a symbol or the picture of a thing, and below it how strong it is among its kind.
import { GlyphLines, sized } from './Glyph.tsx'
import type { GlyphName } from './glyphs.ts'
import { ItemIcon } from './ItemIcon.tsx'
import type { ItemArtName } from './item-art.ts'

export interface SignLook {
  glyph: string
  color: string
  /** 1 for the weakest of its kind. Null or left out: there is only one. */
  rank?: number | null | undefined
  /** The picture of a thing that stands there in place of the symbol, such as a potion. */
  art?: string | null | undefined
}
const [HIGH, GAP, WIDEST] = [8, 4.6, 19]
/** So wide is each letter of a Roman number, and how it is drawn from its left end. */
const LETTERS: Record<string, readonly [number, string]> = { I: [0, `M0 0V${HIGH}`], V: [7, `M0 0L3.5 ${HIGH}L7 0`], X: [7, `M0 0L7 ${HIGH}M7 0L0 ${HIGH}`] }
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
export const romanOf = (rank: number): string => ROMAN[Math.max(1, Math.min(ROMAN.length, Math.round(rank))) - 1]!

/** At the lower left, because at the lower right many places say how many are left. A long number is drawn narrower.
 *  Drawn and not written: strokes as thick as those of the symbols can still be counted where letters are too small to read. */
function Rank({ rank }: { rank: number }) {
  const letters = [...romanOf(rank)].map((it) => LETTERS[it]!)
  const wide = letters.reduce((sum, [w]) => sum + w, 0) + (letters.length - 1) * GAP
  const squeeze = Math.min(1, WIDEST / (wide + 5))
  let at = 0
  const lines = letters.map(([w, d], i) => { const x = at; at += w + GAP; return <path key={i} d={d} transform={`translate(${x} 0)`} /> })
  // A line above and below: without them a single stroke is a handle of what stands over it.
  const bars = [0, HIGH].map((y) => `M-2.6 ${y}H${wide + 2.6}`).join('')
  return (
    <g className="ui-rank" transform={`translate(${1.6 + 3.6 * squeeze} ${28.6 - HIGH}) scale(${squeeze} 1)`} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <g stroke="#0b1012" strokeWidth={6}>{lines}<path d={bars} /></g>
      <g stroke="#fff6dc" strokeWidth={2.8}>{lines}<path d={bars} strokeWidth={1.8} /></g>
    </g>
  )
}
export function Sign({ of: { glyph, color, rank, art }, size = '1em' }: { of: SignLook; size?: number | string }) {
  return (
    <svg viewBox="0 0 32 32" style={{ color, width: sized(size), height: sized(size) }} aria-hidden className="ui-glyph" data-rank={rank ?? undefined}>
      {/* With a number the symbol moves a little up and to the right, but never so far that it or the number touches the frame of its button.
          Bottles leave much room at their sides, so they are drawn a little larger than their field. */}
      {art ? <g transform={rank ? 'translate(2 -3) scale(.98)' : 'translate(-2.200 -2.200) scale(1.14)'}><ItemIcon art={art as ItemArtName} size="32px" /></g>
        : <g transform={rank ? 'translate(5.200 1.800) scale(.74)' : undefined}><GlyphLines name={glyph as GlyphName} /></g>}
      {rank ? <Rank rank={rank} /> : null}
    </svg>
  )
}
