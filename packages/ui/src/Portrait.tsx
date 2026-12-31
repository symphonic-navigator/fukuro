/** @jsxImportSource react */
// A drawn stand-in for a portrait, from the same words that describe the figure on the table. A picture, if there is one, wins.
import { useId, useRef } from 'react'

export interface Face {
  /** `element`: a face in flames, water, wind or stone, all in the color `skin`. */
  kind?: 'humanoid' | 'beast' | 'spider' | 'element'
  skin?: string; hair?: string; cloth?: string; trim?: string; eyes?: string
  /** Hair down to the shoulders. */
  long?: boolean
  ears?: 'pointed' | 'big'; nose?: 'long'; tusks?: boolean; beard?: string; bones?: boolean; ghost?: boolean
  hat?: 'wizard' | 'hood' | 'helmet'
  horns?: boolean; halo?: string
  fur?: string; snout?: 'long' | 'short'
  /** Light on the face, from above or from below, between 0 and 1: what somebody leans to. */
  glow?: { color: string; from: 'above' | 'below'; strength: number }
  /** What grows on a drawn face. A painted one has pictures of its own for that. */
  grown?: 'halo' | 'horns'
}
/** What lies behind somebody: one color, or one that turns into another, from the top, the bottom or the middle. */
export interface Backdrop { color: string; to?: string | undefined; way?: 'down' | 'up' | 'out' | undefined }
/** A portrait, 5 by 7. `clear`: one sees through it beside the person, and `back` lies there; without one, the usual one. `square`: the picture is as wide as high, and lies in the middle. `frame` is the square over the face: its left and top as shares of the picture, its side as a share of the width. */
export interface Picture { src: string; /** Somebody else draws the person over it. Only what lies behind them is left. */ empty?: boolean; clear?: boolean; square?: boolean; back?: Backdrop | undefined; frame?: { x: number; y: number; side: number } }
const shade = (color: string, by: number) => `color-mix(in oklab, ${color}, ${by < 0 ? 'black' : 'white'} ${Math.abs(by)}%)`

export function Portrait({ face, picture, name, back = '#3a262a' }: { face: Face; picture?: Picture | undefined; name: string; back?: string }) {
  if (picture) return <Painted picture={picture} name={name} glow={face.glow} back={back} />
  const { kind = 'humanoid' } = face
  return (
    <svg className="ui-portrait" viewBox="0 0 64 72" preserveAspectRatio="xMidYMid slice" role="img" aria-label={name}>
      <rect width="64" height="72" fill={back} />
      <circle cx="32" cy="26" r="30" fill={shade(back, 16)} />
      {kind === 'humanoid' ? <Humanoid {...face} /> : kind === 'spider' ? <Spider {...face} /> : kind === 'element' ? <Element {...face} /> : <Beast {...face} />}
      <path d="M0 72V58Q32 68 64 58V72Z" fill="#0005" />
      {face.grown === 'halo' && <ellipse cx="32" cy="8" rx="15" ry="4" fill="none" stroke="#ffe59a" strokeWidth="2.4" />}
      {face.grown === 'horns' && <path d="M19 19Q9 14 13 2 16 11 26 13ZM45 19Q55 14 51 2 48 11 38 13Z" fill="#2a1512" stroke="#ff7a45" strokeWidth=".8" />}
      <Glow glow={face.glow} box={[0, 0, 64, 72]} />
    </svg>
  )
}
function Glow({ glow, box: [x, y, width, height] }: { glow: Face['glow']; box: [number, number, number, number] }) {
  const id = useId()
  if (!glow || glow.strength <= 0) return null
  return (
    <g className="ui-portrait-glow" opacity={Math.min(1, glow.strength)}>
      <radialGradient id={id} cx=".5" cy={glow.from === 'above' ? 0 : 1} r=".85"><stop offset="0" stopColor={glow.color} stopOpacity=".95" /><stop offset=".55" stopColor={glow.color} stopOpacity=".35" /><stop offset="1" stopColor={glow.color} stopOpacity="0" /></radialGradient>
      <rect x={x} y={y} width={width} height={height} fill={`url(#${id})`} />
    </g>
  )
}
/** When the picture changes, for example to a wounded face, the new one fades in over the old one. */
function Painted({ picture: { src, frame, clear, square, back, empty }, name, glow, back: usual }: { picture: Picture; name: string; glow: Face['glow']; back: string }) {
  const last = useRef({ now: src, before: null as string | null })
  if (last.current.now !== src) last.current = { now: src, before: last.current.now }
  const { before } = last.current
  const { x, y, side } = frame ?? { x: 0, y: 0, side: 1 }
  const box = { ...(square ? { y: 1, width: 5, height: 5 } : { width: 5, height: 7 }), preserveAspectRatio: 'xMidYMid slice' }
  return (
    <svg className="ui-portrait" viewBox={`${x * 5} ${y * 7} ${side * 5} ${frame ? side * 5 : 7}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label={name}>
      {clear && <Behind {...(back ?? { color: shade(usual, 22), to: shade(usual, -30), way: 'out' })} />}
      {before && !clear && <image href={before} {...box} />}
      {!empty && <image key={src} href={src} {...box} className={before || clear ? 'ui-portrait-new' : undefined} />}
      <Glow glow={glow} box={[x * 5, y * 7, side * 5, frame ? side * 5 : 7]} />
    </svg>
  )
}
function Behind({ color, to, way = 'down' }: Backdrop) {
  const id = useId()
  const stops = <><stop offset="0" stopColor={color} /><stop offset="1" stopColor={to ?? color} /></>
  return (
    <>
      {to && (way === 'out' ? <radialGradient id={id} cx=".5" cy=".34" r=".72">{stops}</radialGradient> : <linearGradient id={id} x2="0" {...(way === 'up' ? { y1: 1, y2: 0 } : { y2: 1 })}>{stops}</linearGradient>)}
      <rect width="5" height="7" fill={to ? `url(#${id})` : color} />
    </>
  )
}
function Humanoid({ skin = '#d9a07a', hair = '#4a2d1c', long, cloth = '#6a5a44', trim = '#c9a13b', eyes = '#231712', ears, nose, tusks, beard, bones, ghost, hat, horns, halo }: Face) {
  const dark = shade(skin, -28)
  return (
    <g opacity={ghost ? 0.75 : 1}>
      {halo && <ellipse cx="32" cy="6" rx="15" ry="3.5" fill="none" stroke={halo} strokeWidth="2.5" />}
      {hat === 'hood' && <path d="M10 60Q8 8 32 6 56 8 54 60Z" fill={shade(cloth, -25)} />}
      {!hat && !bones && <path d={long ? 'M12 58Q10 9 32 9 54 9 52 58Z' : 'M15 40Q12 10 32 10 52 10 49 40Z'} fill={hair} />}
      <path d={bones ? 'M26 44h12v28H26Z' : 'M24 44h16v14H24Z'} fill={dark} />
      <path d="M4 72Q6 54 24 53L32 61 40 53Q58 54 60 72Z" fill={cloth} />
      <path d="M24 53 32 61 40 53" fill="none" stroke={trim} strokeWidth="2.5" />
      {ears === 'big' && <path d="M18 30 3 22 17 40ZM46 30 61 22 47 40Z" fill={dark} />}
      {ears === 'pointed' && <path d="M18 32 9 20 18 40ZM46 32 55 20 46 40Z" fill={skin} />}
      <path d="M18 26Q18 13 32 13 46 13 46 26 46 40 39 46 32 51 25 46 18 40 18 26Z" fill={skin} />
      <path d="M32 13Q46 13 46 26 46 40 39 46 35 49 32 49Q41 34 32 13Z" fill={dark} opacity=".45" />
      {bones ? <path d="M22 26a4.5 5 0 1 0 9 0 4.5 5 0 1 0-9 0ZM33 26a4.5 5 0 1 0 9 0 4.5 5 0 1 0-9 0ZM32 34l2.5 4h-5Z" fill="#1a1210" /> : <path d="M22 24.500q4-2.5 8 0M34 24.500q4-2.5 8 0" stroke={shade(hair, -20)} strokeWidth="2" fill="none" />}
      <circle cx="26.5" cy="28.5" r="2.1" fill={eyes} /><circle cx="37.5" cy="28.5" r="2.1" fill={eyes} />
      {!bones && <path d={nose === 'long' ? 'M32 28 38 39 31 38Z' : 'M32 29l2.5 6h-4Z'} fill={dark} />}
      <path d={bones ? 'M25 42h14M28 40v5M32 40v5M36 40v5' : 'M28 41q4 2 8 0'} stroke="#4a2018" strokeWidth="1.8" fill="none" />
      {tusks && <path d="M26 42l1-6 2.5 6ZM38 42l-1-6-2.5 6Z" fill="#efe6cf" />}
      {beard && <path d="M18 30Q20 38 26 38 32 35 38 38 44 38 46 30 48 52 32 60 16 52 18 30Z" fill={beard} />}
      {!hat && !bones && <path d="M18 27Q19 15 34 14 46 15 46 27 41 19 32 19 23 19 18 27Z" fill={hair} />}
      {hat === 'hood' && <path d="M17 34Q15 12 32 11 49 12 47 34 44 19 32 18 20 19 17 34Z" fill={cloth} />}
      {hat === 'helmet' && <><path d="M15 30Q14 8 32 7 50 8 49 30L45 32Q44 22 32 21 20 22 19 32Z" fill="#9aa3ad" /><path d="M30 7h4v27h-4Z" fill="#c9d0d6" /></>}
      {hat === 'wizard' && <><path d="M18 20 36-6 47 20Z" fill={cloth} /><path d="M6 22Q32 12 58 22 32 30 6 22Z" fill={shade(cloth, -18)} /><path d="M18 19Q32 14 46 19" stroke={trim} strokeWidth="3" fill="none" /></>}
      {horns && <path d="M20 18Q8 16 7 2 13 10 25 13ZM44 18Q56 16 57 2 51 10 39 13Z" fill="#2b211c" />}
    </g>
  )
}
function Element({ skin = '#ff7a1f', eyes = '#fff6c8' }: Face) {
  return (
    <>
      <path d="M8 72Q2 48 14 36 14 46 20 46 14 24 32 4 50 24 44 46 50 46 50 36 62 48 56 72Z" fill={skin} />
      <path d="M18 72Q16 52 26 42 26 28 32 18 38 28 38 42 48 52 46 72Z" fill={shade(skin, 35)} opacity=".6" />
      <path d="M21 36l9 4-7 3ZM43 36l-9 4 7 3Z" fill={eyes} />
    </>
  )
}
function Beast({ fur = '#7a6248', eyes = '#ffd86a', snout = 'long' }: Face) {
  const dark = shade(fur, -30)
  return (
    <>
      <path d="M6 72Q8 46 32 44 56 46 58 72Z" fill={dark} />
      <path d="M14 28 12 6 27 17ZM50 28 52 6 37 17Z" fill={dark} />
      <path d="M12 28Q14 14 32 14 50 14 52 28 50 38 42 42L38 56Q32 60 26 56L22 42Q14 38 12 28Z" fill={fur} />
      <path d="M26 34h12l-1 20q-5 4-10 0Z" fill={shade(fur, 25)} />
      <path d={snout === 'long' ? 'M27 50h10l-3 5h-4Z' : 'M28 46h8l-2 4h-4Z'} fill="#1a1210" />
      <path d="M19 28l8 3-6 2ZM45 28l-8 3 6 2Z" fill={eyes} />
    </>
  )
}
function Spider({ eyes = '#ff6a4a' }: Face) {
  return (
    <>
      <path d="M24 34 8 16 2 40M24 40 8 40 4 62M40 34 56 16 62 40M40 40 56 40 60 62" fill="none" stroke="#1d1517" strokeWidth="4" strokeLinejoin="round" />
      <circle cx="32" cy="26" r="15" fill="#2c2023" /><circle cx="32" cy="44" r="12" fill="#1d1517" />
      {[[26, 42], [38, 42], [30, 47], [34, 47], [22, 47], [42, 47]].map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r="2" fill={eyes} />)}
    </>
  )
}
