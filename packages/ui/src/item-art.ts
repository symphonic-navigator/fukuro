// Pictures of things one can own, on a field of 64 by 64. Each is a list of pieces, from back to front.
// A piece says what it is made of and where: "steel M10 10…Z" is a surface. After the material, + is the side in the light and - the side in the shade.
// "~2.5 wood M10 10L20 20" is a line of that width with an outline, "'1 steel- M…" is a scratch: a thin line without one.
// Things that are long are drawn upright, tip up, between y = -9 and 73, and laid across the field at the end.

/** Light, middle, shade and outline. */
export const MATERIALS = {
  steel: ['#f4f8fc', '#b3c0cd', '#6b7a8b', '#1d232c'], iron: ['#a9b2ba', '#6c757f', '#3d444d', '#14171c'], rust: ['#d59a66', '#94603f', '#573524', '#1f120c'],
  gold: ['#fff0b4', '#e0ab42', '#8d5b1a', '#2e1a06'], silver: ['#ffffff', '#cdd3e4', '#7f86a6', '#23253a'], wood: ['#cf9a63', '#94623a', '#54331b', '#1d1009'], dark: ['#7c5a44', '#4c3428', '#2a1b15', '#0f0907'],
  leather: ['#c98d59', '#8b5732', '#4a2a17', '#1b0e07'], black: ['#6b6672', '#3d3944', '#201d26', '#0b0a0e'], hide: ['#c4a577', '#8d6c47', '#54391f', '#1e130a'], fur: ['#d8c6a5', '#9c805a', '#5a432b', '#20160c'],
  linen: ['#f3e7cc', '#cdb98f', '#8f7850', '#2d2413'], red: ['#ff9a80', '#c8402f', '#701a1c', '#26080a'], blue: ['#a5cdff', '#3f73c9', '#1f3a78', '#0a1430'], green: ['#bdf0a0', '#4f9b52', '#235233', '#0a1f12'],
  violet: ['#dcb8ff', '#8350c4', '#432470', '#170a2c'], teal: ['#b4fff0', '#37a99a', '#175a58', '#062423'], amber: ['#ffe7a0', '#f0992c', '#99470f', '#331302'], white: ['#ffffff', '#e4ecf5', '#a4b4c8', '#2b3645'],
  pink: ['#ffd4e4', '#e8668f', '#8c2450', '#300a1c'], stone: ['#cfcbc2', '#928c81', '#55504a', '#1c1a18'], glass: ['#ffffffb0', '#c8e4f055', '#7fa6bb66', '#22313a'], bark: ['#c2a26a', '#7d6a35', '#3e3a1a', '#16150a'],
} as const satisfies Record<string, readonly [string, string, string, string]>
export type Matter = keyof typeof MATERIALS
/** Pieces, and whether they lie across the field. `inside`: small things drawn only within an outline, such as rings of mail. */
export interface Art { across?: boolean; /** Smaller, for things that reach far to the side. */ scale?: number; /** Where the sign of the spell goes that lies in it: x, y, size and color. */ sign?: [number, number, number, string]; pieces: Piece[] }
export type Piece = string | { inside: string; pieces: string[] }

const n = (x: number) => String(Math.round(x * 100) / 100)
const disc = (x: number, y: number, r: number, ry = r) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(ry)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(ry)} 0 1 0 ${n(-2 * r)} 0Z`
const box = (x: number, y: number, w: number, h: number) => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`
/** A straight blade with a ridge. */
const blade = (top: number, bottom: number, w: number, tip = w * 2.2, m: Matter = 'steel'): string[] => [
  `${m}+ M32 ${top}L${n(32 - w)} ${n(top + tip)}L${n(32 - w)} ${bottom}H32Z`, `${m}- M32 ${top}L${n(32 + w)} ${n(top + tip)}L${n(32 + w)} ${bottom}H32Z`,
]
const grip = (from: number, to: number, w = 2.2, m: Matter = 'leather'): string[] => {
  const turns = Math.floor((to - from) / 3.4)
  return [`${m} ${box(32 - w, from, w * 2, to - from)}`, ...Array.from({ length: turns }, (_, i) => `'1 ${m}- M${n(32 - w)} ${n(from + 3.6 + i * 3.4)}L${n(32 + w)} ${n(from + 1.4 + i * 3.4)}`)]
}
const guard = (y: number, w: number, m: Matter = 'gold'): string[] => [`${m} M${32 - w} ${y - 0.5}L${32 - w + 2} ${y - 2.5}H${32 + w - 2}L${32 + w} ${y - 0.5}L${32 + w - 2} ${y + 2.5}H${32 - w + 2}Z`]
const knob = (y: number, r = 3.2, m: Matter = 'gold'): string[] => [`${m} ${disc(32, y, r)}`]
const haft = (from: number, to: number, w = 1.9, m: Matter = 'wood'): string[] => [`${m} ${box(32 - w, from, w * 2, to - from)}`, `'0.8 ${m}+ M${n(32 - w * 0.35)} ${from + 2}V${to - 2}`]
const bound = (y: number, w = 2.7, h = 3, m: Matter = 'iron') => `${m} ${box(32 - w, y, w * 2, h)}`
/** An axe head, its edge to the left (-1) or right (1) of the haft. */
const axe = (side: 1 | -1, y: number, reach: number, high: number): string[] => {
  const x = (d: number) => n(32 + side * d)
  return [
    `steel M${x(1)} ${n(y - 4)}Q${x(reach * 0.55)} ${n(y - 5)} ${x(reach * 0.8)} ${n(y - high)}Q${x(reach * 1.18)} ${n(y)} ${x(reach * 0.8)} ${n(y + high)}Q${x(reach * 0.55)} ${n(y + 5)} ${x(1)} ${n(y + 4)}Z`,
    `steel+ M${x(reach * 0.8)} ${n(y - high)}Q${x(reach * 1.18)} ${n(y)} ${x(reach * 0.8)} ${n(y + high)}Q${x(reach * 0.93)} ${n(y)} ${x(reach * 0.8)} ${n(y - high)}Z`,
  ]
}
/** An open sack, and what is heaped up in it. */
const sack = (m: Matter, cloth: Matter, crumbs: string): string[] => [
  `${m} M14 26Q20 10 32 9Q44 10 50 26Z`, `${m}- M34 9Q44 10 50 26H38Z`, crumbs,
  `${cloth} M12 24Q32 32 52 24Q60 44 52 58Q32 63 12 58Q4 44 12 24Z`, `${cloth}- M44 27Q48 26 52 24Q60 44 52 58Q46 60 40 60Q50 44 44 27Z`, `${cloth}+ M10 22Q32 32 54 22L55 28Q32 38 9 28Z`, `'1.2 ${cloth}- M20 38Q18 48 21 56M32 40V58`,
]
const point = (top: number, bottom: number, w: number): string[] => [`steel+ M32 ${top}Q${32 - w * 1.3} ${n((top + bottom * 2) / 3)} 30 ${bottom}H32Z`, `steel- M32 ${top}Q${32 + w * 1.3} ${n((top + bottom * 2) / 3)} 34 ${bottom}H32Z`]
const spikes = (x: number, y: number, r: number, count: number, long: number): string[] => Array.from({ length: count }, (_, i) => {
  const a = (i / count) * Math.PI * 2 + 0.2
  const [c, s] = [Math.cos(a), Math.sin(a)]
  return `steel M${n(x + c * (r + long))} ${n(y + s * (r + long))}L${n(x + c * r * 0.8 - s * 2)} ${n(y + s * r * 0.8 + c * 2)}L${n(x + c * r * 0.8 + s * 2)} ${n(y + s * r * 0.8 - c * 2)}Z`
})
const links = (points: [number, number][], m: Matter = 'iron'): string[] => points.map(([x, y]) => `~1.5 ${m} ${disc(x, y, 2.1)}`)

// ---- armor ----

const SHIRT = 'M22 9L27 7Q32 13 37 7L42 9L55 17L51 30L44.5 27L46 50Q32 56 18 50L19.5 27L13 30L9 17Z'
const COAT = 'M22 6L27 4Q32 10 37 4L42 6L57 15L55 33L46.5 31L45 24L48 58Q32 63 16 58L19 24L17.5 31L9 33L7 15Z'
const rows = (from: number, to: number, step: number, line: (y: number, odd: boolean) => string) => Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => line(from + i * step, i % 2 === 1)).join('')
const rings = (d: string, m: Matter): Piece => ({ inside: d, pieces: [`'1.1 ${m}+ ${rows(4, 64, 3.4, (y, odd) => `M${odd ? 3.8 : 6}  ${n(y)}${'q2.2 3.6 4.4 0'.repeat(12)}`)}`] })
const scales = (d: string, m: Matter): Piece => ({ inside: d, pieces: Array.from({ length: 11 }, (_, i) => `${m} ${Array.from({ length: 9 }, (_, k) => `M${n(k * 7 + (i % 2 ? 0 : 3.5) - 2)} ${54 - i * 5}v4.500q3.5 5 7 0v-4.500Z`).join('')}`) })
const STRAPS = ['leather M20 20L26 18V26L20 27Z', 'leather M44 20L38 18V26L44 27Z']
const PLATE = 'M21 13Q26 17 32 17Q38 17 43 13L47 22Q48 32 45 41Q32 47 19 41Q16 32 17 22Z'
const plate = (m: Matter = 'steel'): string[] => [`${m} ${PLATE}`, `${m}- M32 17Q38 17 43 13L47 22Q48 32 45 41Q39 44 32 44Z`, `'1.4 ${m}+ M32 18V43`, `'1 ${m}- M20 24Q26 32 31 30M44 24Q38 32 33 30`]
const shoulder = (side: 1 | -1, big: number, m: Matter = 'steel'): string[] => {
  const x = (d: number) => n(32 + side * d)
  return [`${m}- M${x(11)} 14Q${x(19 + big)} ${14 - big} ${x(22 + big)} ${26 + big}Q${x(18)} ${30 + big} ${x(14)} 27Z`, `${m} M${x(9)} 11Q${x(18 + big)} ${8 - big} ${x(21 + big)} 20Q${x(16)} 24 ${x(12)} 22Z`, `'1 ${m}+ M${x(11)} 13Q${x(17 + big)} ${11 - big} ${x(19 + big)} 18`]
}
const skirt = (m: Matter, bottom = 57): string[] => [`${m} M19 41L15 ${bottom - 2}L25 ${bottom}L27 44Z`, `${m}- M45 41L49 ${bottom - 2}L39 ${bottom}L37 44Z`, `${m} M27 44L25 ${bottom}Q32 ${bottom + 2} 39 ${bottom}L37 44Q32 45 27 44Z`]

// ---- potions ----

/** A bottle and what is in it. */
const bottle = (glass: string, fill: string, m: Matter, neck: [number, number, number], bands: string[] = []): Art => {
  const [y, w, h] = neck
  return { pieces: [`glass ${glass}`, `${m} ${fill}`, `glass ${box(32 - w, y, w * 2, h)}`, ...bands, `wood ${box(32 - w - 0.5, y - 6, w * 2 + 1, 7)}`, `gold ${box(32 - w - 1.5, y, w * 2 + 3, 3)}`] }
}
const ROUND = 'M27 20V26Q14 30 14 43Q14 58 32 58Q50 58 50 43Q50 30 37 26V20Z'
const shine = "'2.6 white+ M20 40Q21 33 27 31"
const bubbles = (m: Matter) => [`${m}+ ${disc(37, 47, 2)}`, `${m}+ ${disc(31, 52, 1.4)}`, `${m}+ ${disc(41, 41, 1.3)}`]
const belly = 'M16.500 41Q24 38 32 41Q40 44 47.500 41Q49 55.500 32 55.500Q15 55.500 16.500 41Z'

// ---- wondrous things ----

const belt = (m: Matter, buckle: string[]): Art => ({ pieces: [`${m}- M10 20Q32 8 54 20L53 28Q32 17 11 28Z`, `${m} M4 27Q8 22 10 20L11 28Q9 30 9 33Q32 50 55 33Q55 30 53 28L54 20Q58 23 60 28L58 42Q32 62 6 42Z`, `'1 ${m}+ M8 38Q32 56 56 38`, `'1 ${m}- M9 34.500Q32 51 55 34.500`, ...buckle] })
const headband = (m: Matter, gem: string[]): Art => ({ pieces: [`${m}- M9 28Q32 12 55 28L54 33Q32 20 10 33Z`, `${m} M6 30Q8 28 9 28L10 33Q32 52 54 33L55 28Q57 28 58 30L56 41Q32 60 8 41Z`, `'1.2 ${m}+ M9 36Q32 54 55 36`, `gold M9 41Q32 60 55 41L54 45Q32 63 10 45Z`, ...gem] })
const gem = (x: number, y: number, r: number, m: Matter): string[] => [
  `${m} M${n(x)} ${n(y - r)}L${n(x + r)} ${n(y)}L${n(x)} ${n(y + r)}L${n(x - r)} ${n(y)}Z`, `${m}+ M${n(x)} ${n(y - r)}L${n(x - r)} ${n(y)}L${n(x - r * 0.2)} ${n(y - r * 0.15)}Z`, `${m}- M${n(x)} ${n(y + r)}L${n(x + r)} ${n(y)}L${n(x + r * 0.2)} ${n(y + r * 0.15)}Z`,
]
const setting = (x: number, y: number, r: number) => `gold M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z`

export const ITEM_ART = {
  // Money in a chest
  coins: { pieces: [`gold- ${disc(22, 50, 13, 6)}`, `gold ${disc(22, 46, 13, 6)}`, `gold- ${disc(43, 48, 13, 6)}`, `gold ${disc(43, 44, 13, 6)}`, `gold- ${disc(31, 40, 13, 6)}`, `gold ${disc(31, 36, 13, 6)}`, `gold- ${disc(33, 31, 13, 6)}`, `gold ${disc(33, 27, 13, 6)}`, `'1.2 gold+ ${disc(33, 27, 8.5, 3.6)}`] },
  // Blades
  dagger: { across: true, pieces: [...blade(8, 38, 4, 12), ...guard(40, 8), ...grip(42.5, 54), ...knob(56)] },
  'short-sword': { across: true, pieces: [...blade(0, 42, 4.6, 9), ...guard(44, 9, 'iron'), ...grip(46.5, 59), ...knob(61, 3.4, 'iron')] },
  longsword: { across: true, pieces: [...blade(-8, 44, 4.2, 9), "'1.2 steel- M32 4V40", ...guard(46, 12), ...grip(48.5, 63), ...knob(66)] },
  'bastard-sword': { across: true, pieces: [...blade(-9, 40, 5, 9), "'1.6 steel- M32 2V32", ...guard(42, 13, 'iron'), 'red M29 38.500H35V45.500H29Z', ...grip(45.5, 65, 2.2, 'black'), ...knob(68, 3.4, 'iron')] },
  greatsword: { across: true, scale: 0.94, pieces: [...blade(-10, 38, 6.4, 10), 'steel M25.600 28L20 33L25.600 38Z', 'steel- M38.400 28L44 33L38.400 38Z', "'1.8 steel- M32 0V28", ...guard(40.5, 14), ...grip(43, 66, 2.4), ...knob(69.5, 3.8)] },
  rapier: { across: true, pieces: [...blade(-10, 46, 1.9, 8), '~1.8 gold M20 48Q24 60 32 62', '~1.8 gold M22 45Q32 53 42 45', `gold ${disc(32, 48, 6, 3.4)}`, ...grip(51, 63, 1.9, 'black'), ...knob(65.5, 2.8)] },
  scimitar: { across: true, pieces: ['steel M29 46Q25 20 42 -6Q45 22 36 46Z', 'steel+ M42 -6Q45 22 36 46H33.500Q41 22 42 -6Z', "'1 steel- M31 40Q29 22 38 4", ...guard(47, 9), ...grip(49.5, 61), 'gold M29 61H35L38 66L32 68L28 65Z'] },
  'old-scimitar': { across: true, pieces: ['rust M29 46Q25 20 42 -6Q45 6 43 14L39 17L42 21Q41 28 39 34L35.500 36L37.500 40L36 46Z', "'1.4 rust- M31 38L34 30L31 24", "'1 rust+ M33 14L37 6", `rust- ${disc(34, 20, 1.6)}`, ...guard(47, 9, 'rust'), ...grip(49.5, 61, 2.2, 'dark'), ...knob(63, 3, 'rust')] },
  falchion: { across: true, pieces: ['steel M28 38Q24 10 34 -9L46 0Q46 22 37 38Z', 'steel+ M34 -9L46 0Q46 22 37 38H34Q42 20 41.500 3Z', "'1.4 steel- M31 34Q28 14 34 0", ...guard(40, 10, 'iron'), ...grip(42.5, 64, 2.3, 'black'), ...knob(67, 3.4, 'iron')] },
  sickle: { across: true, pieces: ['steel M30 36Q8 26 14 6Q18 -6 36 -2Q22 2 22 14Q23 26 35 32Z', 'steel+ M36 -2Q22 2 22 14Q23 26 35 32L33 33Q18 27 18.500 13Q20 1 36 -2Z', bound(34, 3.4, 5), ...haft(39, 62, 2.4), ...knob(63, 3, 'wood')] },
  // Axes, hammers and the like
  handaxe: { across: true, pieces: [...haft(6, 62), ...axe(1, 14, 17, 10), 'steel- M31 10H25V18H31Z', bound(9, 2.6, 10), 'leather M29 52H35V61H29Z'] },
  'throwing-axe': { across: true, pieces: [...haft(8, 60, 1.7), ...axe(1, 15, 17, 7), 'steel M31 11L20 8L22 15L20 22L31 19Z', bound(10, 2.4, 10), 'red M30 60L26 70L32 66L37 71L34 60Z'] },
  battleaxe: { across: true, scale: 0.88, pieces: [...haft(-2, 68), ...axe(1, 10, 21, 14), 'steel M31 5L21 10L31 15Z', bound(4, 2.8, 12), 'leather M29 54H35V65H29Z'] },
  greataxe: { across: true, scale: 0.82, pieces: [...haft(-8, 72, 2.2), ...axe(-1, 9, 21, 15), ...axe(1, 9, 21, 15), bound(1, 3.4, 16, 'gold'), 'steel M32 -11L35 -4H29Z', 'leather M29 48H35V66H29Z'] },
  'light-hammer': { across: true, pieces: [...haft(12, 60, 1.9), 'steel M22 10H42V21H22Z', 'steel+ M22 10H42V13H22Z', 'steel- M19 9H24V22H19Z', 'steel- M42 11L49 15.500L42 20Z', ...knob(61, 2.6, 'iron')] },
  warhammer: { across: true, scale: 0.92, pieces: [...haft(-2, 68, 2.1), 'steel M20 3H42V18H20Z', 'steel+ M20 3H42V7H20Z', 'steel- M15 1H22V20H15Z', 'steel- M42 5L54 9L42 16Z', bound(1, 3.4, 19, 'gold'), 'leather M29 52H35V65H29Z'] },
  club: { across: true, pieces: ['wood M29 64L26 20Q25 2 33 2Q42 3 40 20L35 64Z', 'wood- M35 64L40 20Q42 6 36 3Q38 20 32.500 64Z', "'1.4 wood- M30 14Q32 18 30 24", `dark ${disc(33, 30, 2)}`, `wood+ ${disc(30, 9, 1.6)}`, 'leather M28.500 54L35.800 54L35.200 63L29 63Z'] },
  greatclub: { across: true, scale: 0.95, pieces: ['wood M29 72L23 24Q20 -8 32 -9Q45 -8 41 24L35 72Z', 'wood- M35 72L41 24Q45 -4 36 -8Q39 20 32.500 72Z', 'iron M22.500 14L42 12V18L23 20Z', 'iron M22.500 0L42.500 -1V5L22 6Z', ...[[27, 17], [33, 16.5], [39, 15.5], [26, 3.2], [32, 3], [38, 2.4]].map(([x, y]) => `steel ${disc(x!, y!, 1.5)}`), 'leather M27.500 56L36.800 56L35.600 69L28.700 69Z'] },
  'light-mace': { across: true, pieces: [...haft(14, 62, 1.8, 'iron'), `steel ${disc(32, 10, 9)}`, `steel+ ${disc(29, 7, 3)}`, 'steel- M32 1A9 9 0 0 1 32 19Q37 10 32 1Z', bound(18, 3, 3, 'gold'), 'leather M29.300 48H34.700V61H29.300Z', ...knob(63, 2.8, 'iron')] },
  'heavy-mace': { across: true, scale: 0.94, pieces: [...haft(10, 68, 2, 'iron'), 'steel- M32 -8L46 1L43 17L34 22Z', 'steel+ M32 -8L18 1L21 17L30 22Z', 'steel M32 -11L37 0L35.500 18L32 23L28.500 18L27 0Z', bound(20, 3.4, 4, 'gold'), 'leather M29 50H35V65H29Z', ...knob(68, 3.4, 'gold')] },
  morningstar: { across: true, scale: 0.94, pieces: [...haft(14, 68, 2), ...spikes(32, 6, 9, 10, 6.5), `iron ${disc(32, 6, 9.5)}`, `iron+ ${disc(28.5, 2.5, 2.8)}`, ...[[33, 6], [37, 10], [28, 9.5]].map(([x, y]) => `steel ${disc(x!, y!, 1.5)}`), bound(15, 3.2, 5), 'leather M29 52H35V65H29Z'] },
  flail: { pieces: ['wood M8 58L30 26L34 29L12 61Z', 'iron M27 25L31 19L38 24L34 30Z', ...links([[36.5, 19], [39.5, 15.500], [43, 13], [46.5, 14.5], [48, 18.500], [48, 22.5]]), ...spikes(47, 34, 8, 9, 5), `iron ${disc(47, 34, 8.5)}`, `iron+ ${disc(44, 31, 2.6)}`, 'leather M8 58L13.500 50L17.500 53L12 61Z'] },
  'spiked-chain': { pieces: [...links([[13, 47], [12, 42.500], [13.500, 38], [17, 35], [21.500, 34.500], [26, 36], [30, 38.500], [34.500, 39.500], [39, 38], [42, 34.500], [42.500, 30], [40, 26], [36, 23.500], [31.500, 22], [28, 19], [27.500, 14.500], [30.500, 11], [35, 9.500], [39.500, 10], [44, 11.500]], 'iron'), ...[[12, 42.5, -5, 0], [21.5, 34.500, 0, -5.500], [34.5, 39.5, 0, 5.5], [42.500, 30, 5.500, 0], [31.500, 22, -3, 5], [30.5, 11, -4, -4]].map(([x, y, a, b]) => `steel M${x! + a! * 1.35} ${y! + b! * 1.35}L${n(x! - b! * 0.34 + a! * 0.3)} ${n(y! + a! * 0.34 + b! * 0.3)}L${n(x! + b! * 0.34 + a! * 0.3)} ${n(y! - a! * 0.34 + b! * 0.3)}Z`), 'steel M44 7L58 12L44 17Q48 12 44 7Z', 'steel M9 50L13 61L18 49Q13 52 9 50Z'] },
  // Long ones
  quarterstaff: { across: true, scale: 0.94, pieces: ['wood M29.500 -9H34.500L35 73H29Z', "'1 wood+ M31.300 -4V68", `dark ${disc(33, 8, 1.5)}`, 'iron M29 -9H35V-3H29Z', 'iron M28.600 67H35.400V73H28.600Z', ...grip(24, 41, 3.1)] },
  shortspear: { across: true, pieces: [...haft(16, 66, 1.8), ...point(-4, 17, 5.5), bound(15, 2.7, 5), 'red M30 20L25 28L30 26L32 31L34 26L39 28L34 20Z'] },
  spear: { across: true, pieces: [...haft(14, 73, 1.9), ...point(-10, 14, 7), bound(12, 2.9, 6), 'leather M29.400 40H34.600V52H29.400Z'] },
  longspear: { across: true, scale: 0.9, pieces: [...haft(6, 74, 1.7), ...point(-12, 6, 4.4), bound(5, 2.6, 8, 'gold'), 'steel M30.500 10L23 13L30.500 15Z', 'steel- M33.500 10L41 13L33.500 15Z', 'iron M30 70H34L32 76Z'] },
  javelin: { across: true, scale: 0.84, pieces: [...['M20 12V66', 'M32 8V72', 'M44 12V66'].map((d) => `~2 wood ${d}`), ...[20, 32, 44].flatMap((x) => { const y = x === 32 ? -6 : -1; return [`steel M${x} ${y}L${x + 3.4} ${y + 13}L${x} ${y + 17}L${x - 3.4} ${y + 13}Z`] }), 'leather M17 38H47V44H17Z'] },
  glaive: { across: true, scale: 0.92, pieces: [...haft(18, 74, 1.9), 'steel M30 19Q22 6 32 -11Q46 2 36 19Z', 'steel+ M32 -11Q46 2 36 19H33.500Q40 3 32 -11Z', bound(17, 3.2, 6, 'gold'), 'red M30 23L27 32L32 29L37 32L34 23Z'] },
  guisarme: { across: true, scale: 0.9, pieces: [...haft(16, 74, 1.9), 'steel M30 17L29 2Q28 -8 18 -10Q34 -14 36 0L36 17Z', 'steel+ M18 -10Q34 -14 36 0L36 17H34Q34 -8 18 -10Z', 'steel M36 6L46 3L37 12Z', bound(15, 3.2, 6)] },
  halberd: { across: true, scale: 0.9, pieces: [...haft(8, 74, 1.9), ...point(-13, 4, 4), ...axe(1, 11, 17, 10), 'steel M30.500 6L18 10L22 15L30.500 14Z', bound(3, 3, 16)] },
  // Things that shoot
  shortbow: { pieces: ["'1 linen+ M14 12L52 50", '~3.4 wood M14 12Q36 6 45 19Q58 28 52 50', 'leather M39.500 17.500L43.500 13L49.500 19L45 23.500Z'] },
  longbow: { pieces: ["'1 linen+ M6 7L57 58", '~3.2 wood M6 7Q34 1 46 18Q63 30 57 58', 'leather M41 15L46 10.500L53 17.500L48 22.500Z', `~1.6 wood M10 54L38 26`, 'steel M42.500 21.500L40 29L35 24Z', 'red M10 54L7 50L12 47L15 50Z', 'red M10 54L14 57L17 52L14 49Z'] },
  'composite-longbow': { pieces: ["'1 linen+ M11 10L54 53", '~3.8 dark M11 10Q9 4 15 5Q36 10 40 17Q34 27 46 18Q37 30 47 24Q54 28 59 49Q60 55 54 53', 'gold M38 17L47 26L50 22L42 14Z', `gold ${disc(14, 6.5, 2.4)}`, `gold ${disc(57.5, 50, 2.4)}`, '~1.6 wood M9 55L36 28', 'steel M40.500 23.500L38 31L33 26Z', 'blue M9 55L6 51L11 48L14 51Z', 'blue M9 55L13 58L16 53L13 50Z'] },
  'light-crossbow': { across: true, scale: 0.95, pieces: ["'1 linen+ M12 20L32 34L52 20", 'wood M29 12H35L36 50Q38 62 34 66H29Q27 58 29 50Z', '~3 steel M12 20Q20 8 32 9Q44 8 52 20', 'steel M32 -2L35 6H29Z', "'1.6 steel M32 6V32", `iron ${box(29, 33, 6, 4)}`, '~1.4 iron M35 44Q41 46 38 52'] },
  'heavy-crossbow': { across: true, scale: 0.86, pieces: ["'1.2 linen+ M6 18L32 38L58 18", 'dark M27 8H37L38 50Q42 66 36 72H28Q24 62 27 50Z', '~4.4 steel M6 18Q16 1 32 3Q48 1 58 18', 'gold M26.500 10H37.500V14H26.500Z', 'steel M32 -11L36 0H28Z', "'2 steel M32 0V35", `iron ${box(27.5, 36, 9, 5)}`, '~1.8 gold M37 46Q45 48 41 56', '~1.6 iron M27 -1Q32 -9 37 -1'] },
  sling: { pieces: ['~1.8 leather M12 8Q14 30 24 42', '~1.8 leather M52 10Q50 30 40 42', 'leather M20 40Q32 34 44 40Q46 54 32 56Q18 54 20 40Z', `stone ${disc(32, 40, 8, 7)}`, `stone+ ${disc(29, 37, 2.6, 2)}`, "'1 leather- M23 47Q32 53 41 47", `~1.6 leather ${disc(12, 7, 2.6)}`] },
  // Things that catch fish
  'fishing-rod': { pieces: ["'1.2 linen+ M53 7Q56 24 53 43", "'1 linen+ M16 45Q36 32 53 7", '~2.2 wood M15 50Q38 30 53 7', '~4.6 wood M9 56L26 40', '~5.4 leather M8 57L16 49.500', `iron ${disc(24, 46, 4.6)}`, `linen ${disc(24, 46, 2.4)}`, `red ${disc(54, 30, 3.4, 4)}`, 'white M50.800 31H57.200Q56.500 34.500 54 34.500Q51.500 34.500 50.800 31Z', '~1.8 steel M53 42V50Q53 56 48 55.500Q44.500 54.500 45 50.500'] },
  // Shields
  buckler: { pieces: [`steel ${disc(32, 32, 19)}`, `steel- ${disc(32, 32, 14.5)}`, `steel ${disc(32, 32, 13)}`, `gold ${disc(32, 32, 6)}`, `gold+ ${disc(30, 30, 2)}`, ...[0, 1, 2, 3, 4, 5].map((i) => `iron ${disc(32 + Math.cos(i * 1.047) * 16.8, 32 + Math.sin(i * 1.047) * 16.8, 1.3)}`)] },
  'light-shield': { pieces: [`wood ${disc(32, 32, 24)}`, "'1.2 wood- M20 12V52M26 9V55M32 8V56M38 9V55M44 12V52", `~3.4 iron ${disc(32, 32, 24)}`, 'iron M8 29.500H56V34.500H8Z', `iron ${disc(32, 32, 7.5)}`, `iron+ ${disc(29.5, 29.5, 2.6)}`, ...[13, 20, 44, 51].map((x) => `steel ${disc(x, 32, 1.4)}`)] },
  'heavy-shield': { pieces: ['steel M32 4Q44 9 56 8V28Q55 48 32 61Q9 48 8 28V8Q20 9 32 4Z', 'red M32 9Q42 13 51 13V28Q50 44 32 55Z', 'linen M32 9Q22 13 13 13V28Q14 44 32 55Z', 'gold M29.500 9.900H34.500V54L32 55.500L29.500 54Z', 'gold M13 25H51V30H13Z', `gold ${disc(32, 27.5, 6)}`, `gold+ ${disc(30, 25.5, 2)}`] },
  'tower-shield': { pieces: ['steel M13 9Q32 0 51 9V60H13Z', 'blue M17 12Q24 8 32 7.500V56H17Z', 'blue- M47 12Q40 8 32 7.500V56H47Z', 'silver M17 28L32 38L47 28V35L32 45L17 35Z', 'silver M17 44L32 54L47 44V51L41 56H23L17 51Z', `gold ${disc(32, 20, 6)}`, `gold+ ${disc(30, 18, 2)}`, ...[[15, 14], [49, 14], [15, 34], [49, 34], [15, 57.5], [49, 57.5]].map(([x, y]) => `iron ${disc(x!, y!, 1.3)}`)] },
  // Armor
  padded: { pieces: [`linen ${SHIRT}`, { inside: SHIRT, pieces: ["'1.1 linen- M-10 4L50 64M0 4L60 64M10 4L70 64M20 4L80 64M30 4L90 64M-20 4L40 64M74 4L14 64M64 4L4 64M54 4L-6 64M44 4L-16 64M34 4L-26 64M84 4L24 64"] }, "'1.6 red M32 14V53", ...[20, 28, 36, 44].map((y) => `red ${disc(32, y, 1.5)}`), "'2 linen- M27 7Q32 13 37 7"] },
  leather: { pieces: [`leather ${SHIRT}`, 'leather- M32 11Q35 10 37 7L42 9L55 17L51 30L44.500 27L46 50Q40 53 32 53Z', "'1.2 leather+ M22 10Q27 30 21 49M42 10Q37 30 43 49", 'dark M18.700 38H45.300L45.600 43H18.400Z', 'gold M28 36.500H36V44.500H28Z', 'dark M30.500 39H33.500V42H30.500Z', "'1.2 linen M29 16L35 20M35 16L29 20M29 23L35 27M35 23L29 27"] },
  'studded-leather': { pieces: [`dark ${SHIRT}`, 'dark- M32 11Q35 10 37 7L42 9L55 17L51 30L44.500 27L46 50Q40 53 32 53Z', ...rows(17, 50, 6.5, (y, odd) => (odd ? [21.5, 28.5, 35.5, 42.5] : [25, 32, 39]).map((x) => `|steel ${disc(x, y, 1.5)}`).join('')).split('|').filter(Boolean), ...[[14, 20], [50, 20], [17, 25], [47, 25]].map(([x, y]) => `steel ${disc(x!, y!, 1.4)}`), 'leather M18.700 40H45.300L45.600 44H18.400Z', 'iron M28.500 38.500H35.500V45.500H28.500Z'] },
  hide: { pieces: ['hide M22 9L27 7Q32 13 37 7L42 9L56 17L53 31L48 28L44.500 27L46 44L49 50L43 49L41 56L36 51L32 58L28 51L23 56L21 49L15 50L18 44L19.500 27L16 28L11 31L8 17Z', "'1.4 hide- M24 24L27 28M38 22L36 27M28 36L31 40M40 38L37 43M23 42L25 46", 'fur M18 10L22 5L27 7L32 4L37 7L42 5L46 10L50 17L44 16L42 22L37 18L32 24L27 18L22 22L20 16L14 17Z', "'1.2 fur- M24 9L25 14M32 9V16M40 9L39 14", 'leather M18.500 39L45.500 37V41.500L18.500 43.500Z', 'linen M31 37L36 41L31 45L28 41Z'] },
  'chain-shirt': { pieces: [`iron ${SHIRT}`, rings(SHIRT, 'steel'), 'leather M22 9L27 7Q32 13 37 7L42 9L39 13Q32 19 25 13Z', "'1.4 gold M18.200 48.500Q32 54 45.800 48.500"] },
  'old-chain-shirt': { pieces: ['rust M22 9L27 7Q32 13 37 7L42 9L55 17L51 30L44.500 27L45 38L41 41L46 45V50L38 48L35 54L30 50L25 53L18 50L19.500 27L13 30L9 17Z', rings(SHIRT, 'rust'), 'dark M27 27L34 25L37 31L31 35Z', 'dark M22 9L27 7Q32 13 37 7L42 9L39 13Q32 19 25 13Z'] },
  chainmail: { pieces: [`iron ${COAT}`, rings(COAT, 'steel'), 'leather M18 36H46L46.500 41H17.500Z', 'gold M28.500 34.500H35.500V42.500H28.500Z', 'iron M22 6L27 4Q32 10 37 4L42 6L41 14Q32 21 23 14Z', "'1.2 steel+ M24 9Q32 18 40 9M24 13Q32 21 40 13", "'1.6 gold M16.500 56Q32 61 47.500 56"] },
  'scale-mail': { pieces: [`leather ${COAT}`, scales('M20 12Q32 20 44 12L45 24L47.500 55Q32 60 16.500 55L19 24Z', 'steel'), 'leather M18.200 38Q32 42 45.800 38L46.200 42.500Q32 46 17.800 42.500Z', 'gold M28.500 37.500H35.500V46H28.500Z', "'1.6 leather- M12 18L16 30M52 18L48 30"] },
  breastplate: { pieces: ['leather M17 36L47 36L49 52Q32 58 15 52Z', "'1.2 leather- M23 40L22 54M29 42V56M35 42V56M41 40L42 54", ...STRAPS, ...plate(), 'gold M21 13Q26 17 32 17Q38 17 43 13L44 16Q38 20.500 32 20.500Q26 20.500 20 16Z', 'gold M18 39Q32 46 46 39L45 42.500Q32 49 19 42.500Z'] },
  'splint-mail': { pieces: [`leather ${COAT}`, ...[19.5, 25, 30.5, 36, 41.5].map((x, i) => `steel M${x} ${[13, 15, 16, 15, 13][i]}H${x + 3.6}V${i === 2 ? 58 : 56}H${x}Z`), 'dark M18.700 25H45.300V29H18.700Z', 'dark M17.500 42H46.500V46H17.500Z', ...[21, 26.8, 32.3, 37.8, 43.3].flatMap((x) => [`gold ${disc(x, 27, 1.2)}`, `gold ${disc(x, 44, 1.2)}`]), ...[[11, 17], [50, 17]].map(([x, y]) => `steel M${x} ${y}h3.500v13h-3.500Z`)] },
  'banded-mail': { pieces: [`dark ${COAT}`, ...[52, 46, 40, 34, 28, 22].map((y, i) => `steel M${n(17 + i * 0.45)} ${y}Q32 ${y + 5} ${n(47 - i * 0.45)} ${y}V${y + 5}Q32 ${y + 10} ${n(17 + i * 0.45)} ${y + 5}Z`), ...shoulder(-1, 2), ...shoulder(1, 2), 'leather M30 14H34V60H30Z', ...[25, 37, 49].map((y) => `gold M29 ${y}H35V${y + 5}H29Z`)] },
  'half-plate': { pieces: ['iron M14 16L50 16L52 34L46 32L48 57Q32 62 16 57L18 32L12 34Z', rings('M14 16L50 16L52 34L46 32L48 57Q32 62 16 57L18 32L12 34Z', 'steel'), ...plate(), 'leather M18.500 40Q32 46.500 45.500 40L46 44Q32 50.500 18 44Z', 'iron M29 42.500H35V50H29Z', ...shoulder(-1, 2), ...shoulder(1, 2)] },
  'full-plate': { pieces: [...skirt('steel', 60), ...plate(), 'gold M18 39Q32 46 46 39L45.500 43Q32 50 18.500 43Z', ...shoulder(-1, 5), ...shoulder(1, 5), "'1.8 gold M11 17Q12 26 17 30M53 17Q52 26 47 30", 'steel M22 14Q21 4 27 3H37Q43 4 42 14Q32 22 22 14Z', 'steel- M32 3H37Q43 4 42 14Q37 18 32 18Z', 'gold M22 14Q32 22 42 14L42 17Q32 25 22 17Z', ...gem(32, 29, 4.5, 'red')] },
  // Potions
  'potion-of-cure-light-wounds': bottle('M27 24V30Q18 33 18 43Q18 56 32 56Q46 56 46 43Q46 33 37 30V24Z', 'M20.500 42Q32 39 43.500 42Q45 53.500 32 53.500Q19 53.500 20.500 42Z', 'red', [19, 4.5, 9], ["'2.2 white+ M23 41Q24 36 28 35"]),
  'potion-of-cure-moderate-wounds': bottle(ROUND, 'M16.500 38Q24 35 32 38Q40 41 47.500 38Q50 55.500 32 55.500Q14 55.500 16.500 38Z', 'red', [14, 5, 11], [shine, ...bubbles('red')]),
  'potion-of-cure-serious-wounds': bottle('M27 16V21Q10 26 10 41Q10 60 32 60Q54 60 54 41Q54 26 37 21V16Z', 'M12.500 35Q22 31 32 35Q42 39 51.500 35Q54 57.500 32 57.500Q10 57.500 12.500 35Z', 'red', [11, 5.5, 10], ["'2.8 white+ M16 38Q18 29 25 27", 'gold M32 36C28 30 20 33 23 41Q25 46 32 52Q39 46 41 41C44 33 36 30 32 36Z', 'red+ M32 40C30 36 25 38 27 42Q28 45 32 48Q36 45 37 42C39 38 34 36 32 40Z']),
  'potion-of-bulls-strength': bottle(ROUND, belly, 'amber', [14, 5, 11], ['linen M22 44Q13 42 13 32Q18 38 25 38Z', 'linen M42 44Q51 42 51 32Q46 38 39 38Z', 'leather M24 37H40L37 49L32 54L27 49Z', "'1.8 dark- M28.500 42V43M35.500 42V43"]),
  'potion-of-eagles-splendor': bottle('M28 17V26Q16 31 16 44Q16 59 32 59Q48 59 48 44Q48 31 36 26V17Z', 'M18.500 42Q32 39 45.500 42Q46 56.500 32 56.500Q18 56.500 18.500 42Z', 'blue', [13, 4.5, 11], ["'2.2 white+ M21 41Q22 35 27 31", 'gold+ M32 53Q25 51 21 42Q27 46 31 45L32 42L33 45Q37 46 43 42Q39 51 32 53Z']),
  'potion-of-enlarge-person': bottle('M28 18V26L14 54Q14 59 19 59H45Q50 59 50 54L36 26V18Z', 'M22 41.500Q32 38 42 41.500L47.500 54Q47.500 56.500 45 56.500H19Q16.500 56.500 16.500 54Z', 'green', [12, 4.5, 11], ["'2.4 white+ M22 45L26 36", 'green+ M32 42L38 49H34.500V54H29.500V49H26Z']),
  'grandmothers-bitter': bottle('M27 18V26Q20 29 20 36V54Q20 59 25 59H39Q44 59 44 54V36Q44 29 37 26V18Z', 'M22.500 37H41.500V54Q41.500 56.500 39 56.500H25Q22.500 56.500 22.500 54Z', 'leather', [12, 4.8, 11], ["'2.2 white+ M23.500 34V50", 'linen M24 40H40V53H24Z', "'1.6 leather- M28 53V46Q28 42.500 32 42.500Q36 42.500 36 46V53"]),
  'potion-of-haste': bottle('M27 16V22L21 28V56Q21 60 25 60H39Q43 60 43 56V28L37 22V16Z', 'M23.500 34Q32 31 40.500 34V55Q40.500 57.500 38 57.500H26Q23.500 57.500 23.500 55Z', 'amber', [11, 4.8, 10], ["'2.2 white+ M24.500 31V44", 'amber+ M34 35L27 46H31.500L29.500 54L37 43H32.500Z']),
  'potion-of-invisibility': bottle('M28 18V25L16 38L22 58H42L48 38L36 25V18Z', 'M18.500 39Q32 36 45.500 39L40.500 55.500H23.500Z', 'white', [12, 4.5, 11], ["'2.2 white+ M20 38L27 30", "'1.6 teal- M23 45Q32 38 41 45Q32 52 23 45Z", `teal ${disc(32, 45, 2.6)}`]),
  'potion-of-mage-armor': bottle('M27 17V22H18V55Q18 59 22 59H42Q46 59 46 55V22H37V17Z', 'M20.500 32Q32 29 43.500 32V54Q43.500 56.500 41 56.500H23Q20.500 56.500 20.500 54Z', 'blue', [12, 4.8, 10], ["'2.2 white+ M21.500 26V42", 'blue+ M26 36L30 38H34L38 36L40 40L37 42V52H27V42L24 40Z']),
  'potion-of-shield-of-faith': bottle(ROUND, belly, 'gold', [14, 5, 11], [shine, 'white M32 37L40 40V45Q39 51 32 55Q25 51 24 45V40Z', `gold ${disc(32, 45.5, 3.4)}`, "'1.2 gold M32 39.500V41M32 50V52M26 45.500H27.500M36.500 45.500H38"]),
  // Spells to take along
  scroll: { sign: [19, 20, 21, '#4a2468'], pieces: ['linen M17 14H45L49 52H15Z', 'linen- M41 14H45L49 52H42Z', "'1.1 linen- M20.500 19H41M19 46H33", 'linen+ M12 9H49Q53 9 53 13Q53 17 49 17H12Q16 13 12 9Z', `linen- ${disc(12, 13, 3.6, 4)}`, 'linen+ M10 48H50Q54 48 54 52.500Q54 57 50 57H10Q14 52.500 10 48Z', `linen- ${disc(10, 52.5, 3.8, 4.5)}`, 'red- M37 41L34 54L38.500 51.500L42 55L43 42Z', `red ${disc(40, 40, 5.5)}`, "'1.3 red+ M37.500 40.500Q40 36 42.500 40.500"] },
  'healers-kit': { pieces: [`~3 leather- M22 24V17Q22 12 27 12H37Q42 12 42 17V24`, `leather ${box(9, 22, 46, 32)}`, `leather- ${box(9, 46, 46, 8)}`, `leather+ ${box(9, 22, 46, 5)}`, `linen ${box(22, 28, 20, 20)}`, `red ${box(29.5, 30, 5, 16)}`, `red ${box(24, 35.5, 16, 5)}`, `gold ${box(13, 25, 5, 8)}`, `gold ${box(46, 25, 5, 8)}`] },
  wand: { across: true, sign: [3, 4, 26, '#d9c8ff'], pieces: [`dark ${box(30, 16, 4, 46)}`, "'1 dark+ M31.200 18V60", "'1.2 gold M30 24L34 27M30 29L34 32M30 34L34 37", `gold ${box(28.8, 44, 6.4, 3)}`, `gold ${box(28.8, 60, 6.4, 4)}`, 'gold M27 14L30 19H34L37 14L34 16H30Z', 'violet M32 -3L37.500 6L32 17L26.500 6Z', 'violet+ M32 -3L26.500 6L32 7Z', 'violet- M37.500 6L32 17V7Z'] },
  // Wondrous things
  'amulet-of-natural-armor': { pieces: ['~1.8 gold M14 6Q12 26 32 32Q52 26 50 6', 'bark M32 26Q48 32 46 46Q42 58 32 61Q22 58 18 46Q16 32 32 26Z', 'green M32 32Q42 38 41 46Q39 53 32 56Z', 'green- M32 32Q22 38 23 46Q25 53 32 56Z', "'1.4 green+ M32 34V55M32 41L38 38M32 47L38 44M32 41L26 38M32 47L26 44", `gold ${disc(32, 27, 3.2)}`] },
  'belt-of-giant-strength': belt('leather', ['gold M20 37Q14 33 16 25Q21 31 27 32H37Q43 31 48 25Q50 33 44 37L40 48L32 56L24 48Z', 'gold- M32 32H37Q43 31 48 25Q50 33 44 37L40 48L32 56Z', "'2 red+ M27 40L29 41M37 40L35 41", `~1.4 iron M29 50Q32 54 35 50`]),
  'belt-of-dexterity': belt('green', [`gold ${disc(32, 43, 11.5)}`, `teal- ${disc(32, 43, 8.5)}`, "'2 white+ M26 46Q28 38 34 39Q38 40 36 43Q34 46 32 43", "'1.6 white+ M27 49Q34 50 38 46"]),
  'belt-of-constitution': belt('dark', [setting(32, 43, 14), ...gem(32, 43, 9.5, 'red')]),
  'boots-of-striding': { pieces: ['leather- M34 8H50V34Q58 38 59 47V52H36Z', 'leather M14 8H32V36Q42 40 44 50V56H14Z', 'leather- M14 8H20V56H14Z', 'dark M14 53H44.500V58H14Z', 'dark M36 49.500H59.500V54H44.500V53L43 49.500Z', 'gold M13 8H33V13H13Z', 'gold- M34 8H51V13H34Z', 'white M20 32Q8 30 3 18Q12 22 16 21Q10 17 9 11Q18 18 24 26Z', "'1 white- M6 21Q12 27 19 28M11 14Q15 20 21 25"] },
  'bracers-of-armor': { pieces: ['steel- M36 10L54 14L56 42L42 46Z', 'gold M35 9L55 13L55 19L36.500 16Z', 'gold M41 41L56.500 37L56.500 43L42 47.500Z', 'steel M8 18L30 12L36 48L18 56Z', 'steel+ M8 18L15 16L24 53L18 56Z', 'gold M7 17L30.500 10.500L31.500 17L8.500 23.500Z', 'gold M16 50L35.500 42.500L36.700 49L18 57Z', ...gem(23, 32, 6, 'blue')] },
  'cloak-of-resistance': { pieces: ['violet- M20 12Q32 20 44 12L50 40L54 57Q32 62 10 57L14 40Z', 'violet M20 12Q14 16 10 38Q8 52 10 57Q18 60 23 56Q21 34 28 17Z', 'violet M44 12Q50 16 54 38Q56 52 54 57Q46 60 41 56Q43 34 36 17Z', "'1.6 violet+ M16 26Q12 42 14 55M48 26Q52 42 50 55", 'violet M18 13Q17 4 32 4Q47 4 46 13Q42 20 32 20Q22 20 18 13Z', 'violet- M23 13Q24 8 32 8Q40 8 41 13Q38 17 32 17Q26 17 23 13Z', "'1.8 gold M10.500 56Q17 59 22.500 55.500M53.500 56Q47 59 41.500 55.500", `gold ${disc(32, 21, 4)}`, `teal ${disc(32, 21, 2)}`] },
  'salamander-cloak': { pieces: ['red- M20 12Q32 20 44 12L50 40L54 57Q32 62 10 57L14 40Z', 'red M20 12Q14 16 10 38Q8 52 10 57Q18 60 23 56Q21 34 28 17Z', 'red M44 12Q50 16 54 38Q56 52 54 57Q46 60 41 56Q43 34 36 17Z', "'1.6 red+ M16 26Q12 42 14 55M48 26Q52 42 50 55", 'red M18 13Q17 4 32 4Q47 4 46 13Q42 20 32 20Q22 20 18 13Z', 'red- M23 13Q24 8 32 8Q40 8 41 13Q38 17 32 17Q26 17 23 13Z', "'1.8 gold M10.500 56Q17 59 22.500 55.500M53.500 56Q47 59 41.500 55.500", `gold ${disc(32, 21, 4)}`, `amber ${disc(32, 21, 2.4)}`, 'amber M32 58L27 51Q30 50 28 44Q34 47 33 41Q39 46 37 52Z', 'gold+ M32 57L30 52Q33 51 32.500 48Q36 51 34.500 54Z'] },
  'headband-of-intellect': headband('blue', [setting(32, 42, 13), ...gem(32, 42, 9, 'blue'), ...gem(16, 39, 3.5, 'white'), ...gem(48, 39, 3.5, 'white')]),
  'headband-of-wisdom': headband('linen', [`gold ${disc(32, 42, 11)}`, 'white M22.500 42Q32 33 41.500 42Q32 51 22.500 42Z', `teal ${disc(32, 42, 4)}`, `black ${disc(32, 42, 1.6)}`]),
  'headband-of-charisma': headband('pink', ['gold M32 28L36 38L46 39L38.500 45.500L41 55L32 50L23 55L25.500 45.500L18 39L28 38Z', ...gem(32, 43, 5.5, 'pink')]),
  'ring-of-protection': { pieces: [`~6 gold ${disc(32, 42, 15, 14)}`, "'1.4 gold+ M19.500 36Q23 29.500 29 28.500", 'gold M23 26L27 31H37L41 26L37 20H27Z', 'blue M22 16L27 9H37L42 16L32 28Z', 'blue+ M22 16L27 9L29 16Z', 'blue+ M27 9H37L35 16H29Z', 'blue- M42 16L32 28L35 16Z'] },
  // Things that belong to something in the world
  'brass-key': { pieces: ["~6 gold M29 33L50 54", 'gold M42 53L47 48L52 53L47 58Z', 'gold- M36 47L41 42L45 46L40 51Z', `~6 gold ${disc(21, 23, 9.5)}`, "'1.4 gold+ M13 20Q15 14 21 13.500", "'1.2 gold+ M31 33L48 50"] },
  // What is left of something broken
  debris: { pieces: ['leather- M8 52Q32 42 56 52Q46 60 32 60Q16 60 8 52Z', 'wood M10 48L30 26L35 31L17 52Z', 'wood M54 50L38 34L43 30L58 45Z', 'steel M24 50L33 38L40 47L34 55Z', 'steel- M33 38L40 47L34 55Z', 'gold M42 55L48 48L53 54Z', "'1.2 wood- M15 48L29 32M46 36L55 45"] },
  // Trade goods
  salt: { pieces: sack('white', 'linen', "'1.6 white- M24 19L26 17M32 14L34 16M38 21L40 19M29 23L31 21") },
  pepper: { pieces: sack('black', 'hide', `black+ ${disc(24, 20, 2.2)}${disc(31, 14, 2.2)}${disc(38, 20, 2.2)}${disc(31, 22, 2.2)}`) },
  saffron: { pieces: sack('red', 'leather', "'1.6 amber M20 22Q24 16 27 20M28 13Q32 16 30 22M36 13Q34 18 40 20M42 23Q40 18 44 18") },
  // A loaf and a piece of cheese on a cloth
  'trail-ration': { pieces: ['linen M8 46L30 36L58 44L36 58Z', 'linen- M36 58L58 44L56 49L36 61L8 49V46Z', 'wood M12 38Q10 22 26 18Q42 14 46 26Q48 38 34 43Q18 47 12 38Z', 'wood- M46 26Q48 38 34 43Q18 47 12 38Q30 42 46 26Z', "'1.8 linen M19 25L25 33M27 21L33 30M35 20L40 27", 'amber+ M34 44L54 34V44L38 52Z', 'amber M34 44L54 34L46 31L30 40Z', `'1.2 amber- ${disc(44, 44, 1.6)}${disc(49, 40, 1.2)}`] },
  // A sweet in twisted paper
  bonbon: { pieces: [
    'pink M21 35L5 24Q11 32 4 36Q12 38 9 48Q16 46 17 53L26 42Z', 'pink- M21 38L9 48Q16 46 17 53L26 42Z', "'1.2 pink- M19 37L8 29M20 39L8 37M22 41L15 48",
    'pink M43 29L59 40Q53 32 60 28Q52 26 55 16Q48 18 47 11L38 22Z', 'pink- M44 29L59 40Q53 32 60 28Q54 27 52 26Z', "'1.2 pink- M45 27L56 35M44 25L56 27M42 23L49 16",
    `pink ${disc(32, 32, 14.5)}`, { inside: disc(32, 32, 14.5), pieces: ["'4.5 white M14 30Q24 32 28 50M20 18Q34 26 38 50M31 14Q44 24 49 42"] }, 'pink- M46.300 30Q47 44 33 46.400Q24 46 20 40Q36 44 46.300 30Z', "'2.6 white+ M22.500 29Q24 23 30 21.500",
  ] },
  // A little man of gingerbread with icing
  gingerbread: { pieces: [
    'amber- M32 6Q42 6 42 16Q42 21 39 24L52 26Q58 27 58 32Q57 38 51 37L42 36L44 47L50 54Q52 60 46 61Q41 62 38 57L32 48L26 57Q23 62 18 61Q12 60 14 54L20 47L22 36L13 37Q7 38 6 32Q6 27 12 26L25 24Q22 21 22 16Q22 6 32 6Z',
    'wood M32 4Q41 4 41 14Q41 19 38 22L51 24Q56 25 56 30Q55 35 50 34.500L40 34L42 45L48 52Q50 57 45 58.500Q41 59 38 55L32 46L26 55Q23 59 19 58.500Q14 57 16 52L22 45L24 34L14 34.500Q9 35 8 30Q8 25 13 24L26 22Q23 19 23 14Q23 4 32 4Z',
    "'1.8 white M11 27Q13 29 12 32M53 27Q51 29 52 32M17 51Q20 51 22 55M47 51Q44 51 42 55", "'1.8 white M28 17Q32 20.500 36 17", `white ${disc(28.5, 12, 1.5)}${disc(35.5, 12, 1.5)}`,
    `red ${disc(32, 27, 2.4)}`, `green ${disc(32, 34, 2.4)}`, `red ${disc(32, 41, 2.4)}`, "'1.4 wood+ M26 10Q28 7 31 6.500",
  ] },
  // What stands for things nobody has drawn yet
  helmet: { pieces: ['steel M12 34Q12 8 32 8Q52 8 52 34V50L42 56V38H34V44H30V38H22V56L12 50Z', 'steel- M32 8Q52 8 52 34V50L42 56V38H34V44H32Z', 'gold M29.500 6H34.500V40H29.500Z', 'gold M12 30H52V35H12Z'] },
  gloves: { pieces: ['leather M18 58V38L10 28Q9 23 14 24L20 30V10Q23 6 26 10V24V7Q29 3 32 7V24V8Q35 5 38 9V25V13Q41 10 44 14V36L40 46V58Z', 'dark M16.500 48H41.500V54H16.500Z', "'1.2 leather- M26 24V32M32 24V32M38 25V32"] },
  bag: { pieces: ['leather M22 18Q8 32 10 46Q12 60 32 60Q52 60 54 46Q56 32 42 18Z', 'leather- M42 18Q56 32 54 46Q52 60 32 60Q46 44 38 18Z', 'leather M20 8Q26 12 32 8Q38 12 44 8L42 18H22Z', 'gold M20 17H44V21H20Z', '~1.8 gold M40 20Q46 26 43 33'] },
} satisfies Record<string, Art>
export type ItemArtName = keyof typeof ITEM_ART

/** What magic looks like on a thing. Each is a color and some pieces above the picture. */
export const AURAS = {
  magic: { color: '#7aa8ff', pieces: [] },
  flaming: { color: '#ff7a2c', pieces: ['amber M50 22Q58 30 54 38Q48 40 46 34Q48 30 50 22Z', 'amber M36 34Q44 44 38 52Q30 54 29 46Q34 42 36 34Z', 'amber+ M37 42Q40 47 37 50Q33 50 33 47Q36 45 37 42Z', 'amber M22 18Q28 24 25 30Q19 31 19 26Q22 23 22 18Z'] },
  frost: { color: '#8fe0ff', pieces: ['~1.4 white M50 30V44M44 33.500L56 40.500M44 40.500L56 33.500', '~1.2 white M20 12V22M15.500 14.500L24.500 19.500M15.500 19.500L24.500 14.500', '~1.2 white M38 50V58M34.500 52L41.500 56M34.500 56L41.500 52'] },
  shock: { color: '#b9a6ff', pieces: ['~1.5 white M50 24L44 34L51 36L45 48', '~1.5 white M26 12L20 20L27 22L20 31'] },
  holy: { color: '#fff0a8', pieces: ['~1.3 gold M50 30V34M50 50V54M38 42H42M58 42H62M41.500 33.500L44 36M58.500 33.500L56 36M41.500 50.500L44 48M58.500 50.500L56 48', `gold+ ${disc(50, 42, 4.2)}`, '~1.1 gold M20 10V20M15 15H25'] },
  vicious: { color: '#ff3a5a', pieces: ['red M48 32Q54 41 48 45Q42 41 48 32Z', 'red M38 46Q43 54 38 57Q33 54 38 46Z', 'red M24 16Q28 22 24 25Q20 22 24 16Z'] },
  'ghost-touch': { color: '#9fffe0', pieces: ['white M44 56V44Q44 36 50 36Q56 36 56 44V56L53 53L50 56L47 53Z', 'teal- M47.500 43h2v3h-2ZM51 43h2v3h-2Z'] },
  bane: { color: '#d06bff', pieces: ['linen M50 38Q58 38 58 46Q58 50 55 51V55H45V51Q42 50 42 46Q42 38 50 38Z', 'black M45.500 45h3v3h-3ZM51.500 45h3v3h-3Z'] },
  keen: { color: '#f4fbff', pieces: ['white+ M48 6L50 14L58 16L50 18L48 26L46 18L38 16L46 14Z', 'white+ M30 30L31 34L35 35L31 36L30 40L29 36L25 35L29 34Z'] },
} satisfies Record<string, { color: string; pieces: string[] }>
export type AuraName = keyof typeof AURAS
