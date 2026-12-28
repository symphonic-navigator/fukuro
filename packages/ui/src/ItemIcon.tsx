/** @jsxImportSource react */
import { useId, type CSSProperties } from 'react'
import { GlyphLines, sized } from './Glyph.tsx'
import type { GlyphName } from './glyphs.ts'
import { usePicture } from './pictures.ts'
import { AURAS, ITEM_ART, MATERIALS, type Art, type AuraName, type ItemArtName, type Matter, type Piece } from './item-art.ts'

interface Read { how: 'surface' | 'line' | 'scratch'; width: number; matter: Matter; side: '' | '+' | '-'; d: string }
/** Takes a piece apart. Says no when it is not written as a piece should be. */
export function readPiece(piece: string): Read | null {
  const m = /^(?:([~'])([\d.]+) )?([a-z]+)([+-]?) (M.+)$/.exec(piece)
  if (!m || !(m[3]! in MATERIALS)) return null
  return { how: m[1] === '~' ? 'line' : m[1] === "'" ? 'scratch' : 'surface', width: Number(m[2] ?? 0), matter: m[3] as Matter, side: m[4] as Read['side'], d: m[5]! }
}

/** The picture of a thing, with its magic on it. */
export function ItemIcon({ art, aura, sign, worn = false, size = '100%', title }: { art: ItemArtName; aura?: AuraName | null | undefined; /** The sign of the spell that lies in it. */ sign?: GlyphName | null | undefined; /** Broken: it has cracks. */ worn?: boolean; size?: number | string; title?: string }) {
  const id = useId()
  const own = usePicture('items', art)
  // A game may have a picture under a name of its own. Until it is there, nothing shows.
  const { pieces, across, scale = 0.97, sign: spot }: Art = !own && Object.hasOwn(ITEM_ART, art) ? ITEM_ART[art] : { pieces: [] }
  const magic = aura ? AURAS[aura] : null
  const used = new Set([...pieces.flatMap((p) => (typeof p === 'string' ? [p] : p.pieces)), ...(magic?.pieces ?? [])].flatMap((p) => { const read = readPiece(p); return read && read.how !== 'scratch' ? [`${read.matter}${read.side}`] : [] }))
  const paint = (name: string) => `${id}${name.replace('+', 'l').replace('-', 'd')}`
  const draw = (piece: Piece, key: string): React.ReactNode => {
    if (typeof piece !== 'string') return <g key={key} clipPath={`url(#${id}${key})`}>{piece.pieces.map((p, i) => draw(p, `${key}-${i}`))}</g>
    const { how, width, matter, side, d } = readPiece(piece)!
    const [light, middle, shade, edge] = MATERIALS[matter]
    if (how === 'scratch') return <path key={key} d={d} fill="none" stroke={side === '+' ? light : side === '-' ? shade : middle} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
    if (how === 'line') return <g key={key} fill="none" strokeLinecap="round" strokeLinejoin="round"><path d={d} stroke={edge} strokeWidth={width + 2.2} /><path d={d} stroke={middle} strokeWidth={width} /><path d={d} stroke={light} strokeWidth={width * 0.35} opacity={0.75} /></g>
    return <path key={key} d={d} fill={`url(#${paint(matter + side)})`} stroke={edge} strokeWidth={1.3} strokeLinejoin="round" />
  }
  return (
    <svg viewBox="0 0 64 64" style={{ width: sized(size), height: sized(size) }} className="ui-item" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        {[...used].map((name) => {
          const [light, middle, shade] = MATERIALS[name.replace(/[+-]$/, '') as Matter]
          const [a, b] = name.endsWith('+') ? [light, middle] : name.endsWith('-') ? [middle, shade] : [light, shade]
          return <linearGradient key={name} id={paint(name)} x1="0" y1="0" x2="0.85" y2="1"><stop offset="0" stopColor={a} />{!/[+-]$/.test(name) && <stop offset=".42" stopColor={middle} />}<stop offset="1" stopColor={b} /></linearGradient>
        })}
        {pieces.map((p, i) => (typeof p === 'string' ? null : <clipPath key={i} id={`${id}p${i}`}><path d={p.inside} /></clipPath>))}
        {magic && <radialGradient id={`${id}glow`}><stop offset="0" stopColor={magic.color} stopOpacity=".75" /><stop offset=".55" stopColor={magic.color} stopOpacity=".28" /><stop offset="1" stopColor={magic.color} stopOpacity="0" /></radialGradient>}
      </defs>
      {magic && <circle cx="32" cy="32" r="33" fill={`url(#${id}glow)`} />}
      <g transform={across ? `translate(32 32) scale(${scale}) rotate(45) translate(-32 -32)` : undefined}>{pieces.map((p, i) => draw(p, `p${i}`))}</g>
      {own && <image href={own.src} width={64} height={64} />}
      {sign && spot && <g transform={`translate(${spot[0]} ${spot[1]}) scale(${spot[2] / 32})`} style={{ color: spot[3], '--ui-hollow': 'transparent' } as CSSProperties}><GlyphLines name={sign} /></g>}
      {magic?.pieces.map((p, i) => draw(p, `m${i}`))}
      {worn && <path d="M52 8L42 20L46 25L34 34L38 40L24 50" fill="none" stroke="#120b0b" strokeWidth="2.4" strokeLinejoin="round" />}
    </svg>
  )
}
