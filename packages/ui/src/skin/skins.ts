// The looks of the interface, as data. The pictures of each side of our own lie beside this file in "art"; a game brings others in its folder "interface".
// How to add one: docs/cookbook/add-a-look-of-the-interface.md
/** Gets the address of a file, when it is needed. */
export type LoadFile = () => Promise<string>
export const COLORS_OF_A_LOOK = ['lamp', 'night', 'text', 'soft', 'good', 'bad', 'board', 'flag', 'paper'] as const
export const FONTS_OF_A_LOOK = ['title', 'text'] as const
export interface Skin {
  name: string
  /** What it looks like, for whoever chooses one. */
  doc: string
  /** One side, or two that share the screen: the left one belongs to those who lean to the high end of the leaning with the seam, the right one to the others. */
  sides: readonly [string] | readonly [string, string]
  /** Colors that are different here: variables of the interface, without the dashes. */
  colors?: Readonly<Partial<Record<(typeof COLORS_OF_A_LOOK)[number], string>>>
}
/** What a game says about a look of its own. Everything it leaves out is as in the look it is based on. */
export interface OwnSkin {
  name: string
  doc?: string | undefined
  /** One of our looks. */
  basedOn: SkinName
  colors?: Skin['colors'] | undefined
  /** Families as in styles, or the file of a font. */
  fonts?: Partial<Record<(typeof FONTS_OF_A_LOOK)[number], string | LoadFile>> | undefined
  /** Where the pictures of the frames are cut, in their own pixels. */
  slice?: Partial<Record<FrameKind | (typeof EVERYWHERE)[number], number>> | undefined
  /** Pictures of frames by name: see picturesFor. */
  frames?: Readonly<Record<string, LoadFile>> | undefined
}
export const SKINS = {
  driftwood: { name: 'Driftwood', doc: 'Bleached boards, hemp rope and sailor\'s knots around tarred sailcloth. Belongs to nobody.', sides: ['driftwood'] },
  'wire-and-thorns': {
    name: 'Wire and thorns', doc: 'The same knots in gold wire on the left and in thorns with embers on the right, with a seam between them.', sides: ['wire', 'thorns'],
    colors: { lamp: '#fff1cf', night: '#120d12', soft: '#c5bcc0', board: '#3a3036', flag: 'linear-gradient(90deg, #a98a45, #8c2a16)', paper: '#d8ccc0' },
  },
} as const satisfies Record<string, Skin>
/** The looks that come with the engine. */
export type SkinName = keyof typeof SKINS
export const SKIN_NAMES = Object.keys(SKINS) as [SkinName, ...SkinName[]]
export const DEFAULT_SKIN: SkinName = 'driftwood'

const own = new Map<string, { skin: Skin; from: OwnSkin }>()
/** Adds the look of a game. With the name of one of ours it takes its place. Its sides are its own, so that its pictures never mix with those of the look below it. */
export function addSkin(name: string, from: OwnSkin): void {
  const base: Skin = SKINS[from.basedOn]
  own.set(name, { from, skin: { name: from.name, doc: from.doc ?? '', sides: base.sides.map((side) => `${name}.${side}`) as unknown as Skin['sides'], colors: { ...base.colors, ...from.colors } } })
}
/** Ours, and those of the game. */
export const skinNames = (): string[] => [...new Set([...SKIN_NAMES, ...own.keys()])]
/** Anything unknown, such as a look that was taken out later, becomes the usual one. */
export const skinOf = (name: string | null | undefined): string => (name != null && (own.has(name) || Object.hasOwn(SKINS, name)) ? name : DEFAULT_SKIN)
export const skinCalled = (name: string): Skin => own.get(name)?.skin ?? SKINS[skinOf(name) as SkinName]
/** What a game has said about its look. Undefined for ours. */
export const ownSkin = (name: string): OwnSkin | undefined => own.get(name)?.from

/** The parts that are drawn. Each lies in "art" twice for every side: in the dark, and where the lamp shines on it. */
export const FRAMES = ['big', 'small', 'plank', 'slot', 'wheel', 'rule'] as const
export type FrameKind = (typeof FRAMES)[number]
/** Pictures without sides and lights, one for the whole look: the frame around whoever is selected. Ours is the same in every look. */
export const EVERYWHERE = ['chosen'] as const
export const LIGHTS = ['dim', 'lit'] as const
export const sidesOf = (name: string): readonly string[] => [...new Set(skinCalled(name).sides)]
/** The files that belong to a side. */
export const artOf = (side: string): string[] => [...FRAMES.flatMap((kind) => LIGHTS.map((light) => `${kind}-${side}-${light}`)), `cloth-${side}`]
/** Names a game may give to a picture, the most exact first: one for all, or for a side or a light only. */
export const picturesFor = (part: FrameKind | 'cloth', side: string, light?: (typeof LIGHTS)[number]): string[] =>
  (light ? [`${part}-${side}-${light}`, `${part}-${side}`, `${part}-${light}`, part] : [`${part}-${side}`, part])
/** Every name that a picture of a look based on this one can have. */
export const pictureNames = (basedOn: SkinName): string[] => [...new Set(SKINS[basedOn].sides.flatMap((side) => [...FRAMES.flatMap((kind) => LIGHTS.flatMap((light) => picturesFor(kind, side, light))), ...picturesFor('cloth', side)])), ...EVERYWHERE]

/** Where the seam is, between 0 and 1 across the screen. `lean` goes from -1 to 1. Never quite at the edge, so that the other side can always be seen. */
export const seamAt = (lean: number): number => 0.5 + Math.max(-1, Math.min(1, lean)) * 0.4
/** The change from one look to another: how dark the screen is, and which look shows, from which moment on (in milliseconds). It never flashes more than three times a second. */
export const FLICKER: readonly { at: number; dark?: number; next?: boolean }[] = [
  { at: 200, dark: 0.55 }, { at: 290, dark: 0 }, { at: 900, dark: 0.8, next: true }, { at: 980, dark: 0, next: false }, { at: 1500, dark: 0.9 }, { at: 1590, dark: 0.2, next: true }, { at: 1720, dark: 0.85, next: false },
  { at: 1800, dark: 0.3 }, { at: 2050, dark: 0, next: true }, { at: 2110, dark: 1, next: false }, { at: 3300, dark: 1, next: true }, { at: 3500, dark: 0.55 }, { at: 3560, dark: 0.95 }, { at: 3900, dark: 0 },
]
export const FLICKER_LENGTH = 4300
export const flickerAt = (ms: number): { dark: number; next: boolean } => FLICKER.reduce<{ dark: number; next: boolean }>((now, step) => (step.at > ms ? now : { dark: step.dark ?? now.dark, next: step.next ?? now.next }), { dark: 0, next: false })
