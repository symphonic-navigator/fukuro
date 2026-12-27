// The looks of the interface, as data. The pictures of each side lie beside this file in "art".
// How to add one: docs/cookbook/add-a-look-of-the-interface.md
export interface Skin {
  name: string
  /** What it looks like, for whoever chooses one. */
  doc: string
  /** One side, or two that share the screen: the left one belongs to those who lean to the high end of the first leaning of the game, the right one to the others. */
  sides: readonly [string] | readonly [string, string]
  /** Colors that are different here: variables of the interface, without the dashes. */
  colors?: Readonly<Record<string, string>>
}
export const SKINS = {
  driftwood: { name: 'Driftwood', doc: 'Bleached boards, hemp rope and sailor\'s knots around tarred sailcloth. Belongs to nobody.', sides: ['driftwood'] },
  'wire-and-thorns': {
    name: 'Wire and thorns', doc: 'The same knots in gold wire on the left and in thorns with embers on the right, with a seam between them.', sides: ['wire', 'thorns'],
    colors: { lamp: '#fff1cf', night: '#120d12', soft: '#c5bcc0', board: '#3a3036', flag: 'linear-gradient(90deg, #a98a45, #8c2a16)' },
  },
} as const satisfies Record<string, Skin>
export type SkinName = keyof typeof SKINS
export const SKIN_NAMES = Object.keys(SKINS) as [SkinName, ...SkinName[]]
export const DEFAULT_SKIN: SkinName = 'driftwood'
/** Anything unknown, such as a look that was taken out later, becomes the usual one. */
export const skinOf = (name: string | null | undefined): SkinName => (name != null && Object.hasOwn(SKINS, name) ? (name as SkinName) : DEFAULT_SKIN)

/** The parts that are drawn. Each lies in "art" twice for every side: in the dark, and where the lamp shines on it. */
export const FRAMES = ['big', 'small', 'plank', 'slot', 'wheel', 'rule'] as const
export type FrameKind = (typeof FRAMES)[number]
export const sidesOf = (name: string): readonly string[] => [...new Set((SKINS[skinOf(name)] as Skin).sides)]
/** The files that belong to a side. */
export const artOf = (side: string): string[] => [...FRAMES.flatMap((kind) => [`${kind}-${side}-dim`, `${kind}-${side}-lit`]), `cloth-${side}`]

/** Where the seam is, between 0 and 1 across the screen. `lean` goes from -1 to 1. Never quite at the edge, so that the other side can always be seen. */
export const seamAt = (lean: number): number => 0.5 + Math.max(-1, Math.min(1, lean)) * 0.4
/** The change from one look to another: how dark the screen is, and which look shows, from which moment on (in milliseconds). It never flashes more than three times a second. */
export const FLICKER: readonly { at: number; dark?: number; next?: boolean }[] = [
  { at: 200, dark: 0.55 }, { at: 290, dark: 0 }, { at: 900, dark: 0.8, next: true }, { at: 980, dark: 0, next: false }, { at: 1500, dark: 0.9 }, { at: 1590, dark: 0.2, next: true }, { at: 1720, dark: 0.85, next: false },
  { at: 1800, dark: 0.3 }, { at: 2050, dark: 0, next: true }, { at: 2110, dark: 1, next: false }, { at: 3300, dark: 1, next: true }, { at: 3500, dark: 0.55 }, { at: 3560, dark: 0.95 }, { at: 3900, dark: 0 },
]
export const FLICKER_LENGTH = 4300
export const flickerAt = (ms: number): { dark: number; next: boolean } => FLICKER.reduce<{ dark: number; next: boolean }>((now, step) => (step.at > ms ? now : { dark: step.dark ?? now.dark, next: step.next ?? now.next }), { dark: 0, next: false })
