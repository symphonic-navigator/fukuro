import { GLYPHS, type GlyphName } from './glyphs.ts'

/** Numbers are sixteenths of a unit of the interface, so that they grow with the letters. */
export const sized = (size: number | string): string => (typeof size === 'number' ? `calc(${size / 16} * var(--u))` : size)

/** Only the lines, 32 by 32, for a picture that has a glyph in it. */
export const GlyphLines = ({ name }: { name: GlyphName }) =>
  GLYPHS[name].map((line, i) => {
    const [kind, d] = [line[0], line.slice(2)]
    return kind === 'o' ? <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      : kind === 'h' ? <path key={i} d={d} fill={/Z$/i.test(d) ? 'var(--ui-hollow)' : 'none'} stroke="var(--ui-hollow)" strokeWidth={1.8} strokeLinecap="round" />
        : <path key={i} d={d} fill="currentColor" stroke="currentColor" strokeWidth={0.8} strokeLinejoin="round" />
  })

export function Glyph({ name, size = '1em', color, title }: { name: GlyphName; size?: number | string; color?: string | undefined; title?: string }) {
  return (
    <svg viewBox="0 0 32 32" style={{ color, width: sized(size), height: sized(size) }} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} className="ui-glyph">
      <GlyphLines name={name} />
    </svg>
  )
}
