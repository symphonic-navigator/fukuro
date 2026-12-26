import { GLYPHS, type GlyphName } from './glyphs.ts'

export function Glyph({ name, size = '1em', color, title }: { name: GlyphName; size?: number | string; color?: string | undefined; title?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} style={{ color }} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} className="ui-glyph">
      {GLYPHS[name].map((line, i) => {
        const [kind, d] = [line[0], line.slice(2)]
        return kind === 'o' ? <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
          : kind === 'h' ? <path key={i} d={d} fill={/Z$/i.test(d) ? 'var(--ui-hollow)' : 'none'} stroke="var(--ui-hollow)" strokeWidth={1.8} strokeLinecap="round" />
            : <path key={i} d={d} fill="currentColor" stroke="currentColor" strokeWidth={0.8} strokeLinejoin="round" />
      })}
    </svg>
  )
}
