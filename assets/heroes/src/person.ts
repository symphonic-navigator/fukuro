// People whom sliders can shape. One body is everybody; which clothes and hair there are stands here, and their files lie in `files/`.
import { BASE_ASSETS, heldWeapon, TWO_HANDED } from '@fukuro/assets-base'
import { BodyFile, carriers, follow, readShape, startShape, withShape, type BodyInfo, type Start, type WornInfo } from '@fukuro/body'
import { CRACKS, figureSkin, glowsItself, IRISES, personFigure, PUPILS, SCALES, Wardrobe, type FigureAsset, type Grown, type Look, type ModelInfo, type PersonLook } from '@fukuro/render'
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshStandardMaterial, Vector3, type Material } from 'three/webgpu'
import { readMoves, WRITTEN, type Library } from '@fukuro/movement'
import { clawsIn, earsIn, extrasOf } from './extras.ts'
import { MAN, shieldAt } from './figures.ts'
import { fileBytes, hasFile } from './files.ts'
import { BEARDS, growHair, HAIR, scalpOf, type HairStyle, type Scalp } from './hair.ts'

/** Clothes, with the colors they have when nobody chooses others. Each has a file `person-<id>.body`. */
export const CLOTHES = [
  { id: 'traveller', name: 'Traveller', main: '#5b6b34', second: '#3a4350' }, { id: 'leather', name: 'Leather armor', main: '#3a2a22', second: '#a9adb3' }, { id: 'mage-coat', name: 'Mage coat', main: '#26407c', second: '#c9ccd2' },
  { id: 'flame-coat', name: 'Flame coat', main: '#4a2470', second: '#c9a262' }, { id: 'doublet', name: 'Slashed doublet', main: '#14606b', second: '#d9a52e' }, { id: 'cowl', name: 'Cowl and jerkin', main: '#35502f', second: '#33221e' }, { id: 'ragged-shawl', name: 'Ragged shawl', main: '#4a2140', second: '#55632f' },
] as const
/** Hair, each with a file of its own too, except for those that code grows on the head. */
export const PERSON_HAIR = [{ id: 'tousled', name: 'Tousled crop' }, { id: 'wavy', name: 'Wavy bob' }, { id: 'half-up', name: 'Long, half up' }, { id: 'topknot', name: 'Topknot' }, { id: 'sidecut', name: 'Sidecut' }, { id: 'curls', name: 'Curls' }, { id: 'crown', name: 'Bald on top' }] as const
export const EYES = ['#5a3a20', '#7d6a2e', '#4f7a45', '#3f73a6', '#6f7f8c', '#7b56a8', '#c98a1e', '#8fc3e0', '#a8b8b0', '#2f8f86', '#2a1a12', '#b5502a', '#a32a2a'] as const
/** `theirs`: only peoples that say so have it. `foreign`: everybody can choose it, and chance never does. */
interface GazeKind { name: string; theirs?: true; foreign?: true }
/** What the inside of an eye looks like. The ids are those of the shader. `glowing` is a plain one that glows: what older heroes have. */
export const IRIS_KINDS: readonly (GazeKind & { id: (typeof IRISES)[number] })[] = [{ id: 'plain', name: 'Plain' }, { id: 'rays', name: 'Rays' }, { id: 'ringed', name: 'Dark ring' }, { id: 'sunburst', name: 'Sunburst' }, { id: 'glowing', name: 'Glowing', theirs: true }, { id: 'infernal', name: 'Infernal', foreign: true }]
export const PUPIL_KINDS: readonly (GazeKind & { id: (typeof PUPILS)[number] })[] = [{ id: 'round', name: 'Round' }, { id: 'cat', name: 'Cat', foreign: true }, { id: 'goat', name: 'Goat', theirs: true }, { id: 'star', name: 'Star' }, { id: 'veiled', name: 'Veiled' }]
/** Whether the eyes give light, whatever the iris and the pupil are. */
export const GLOW_KINDS: readonly (GazeKind & { id: 'none' | 'glowing' })[] = [{ id: 'none', name: 'None' }, { id: 'glowing', name: 'Glowing', foreign: true }]
/** Where scales grow. Only those have them whom something says so about: a feature in their blood, or their people. */
export const SCALE_KINDS: readonly { id: (typeof SCALES)[number]; name: string }[] = [{ id: 'none', name: 'None' }, { id: 'temples', name: 'Temples' }, { id: 'throat', name: 'Throat' }, { id: 'stardust', name: 'Stardust' }, { id: 'one-side', name: 'One side' }]
/** How skin has cracked, like burnt ground. Only for peoples and features that say so. */
export const CRACK_KINDS: readonly { id: (typeof CRACKS)[number]; name: string }[] = [{ id: 'none', name: 'None' }, { id: 'fine', name: 'Fine' }, { id: 'deep', name: 'Deep' }]
/** How they shine. */
export const SHEENS = ['plain', 'metal'] as const
/** Whether these eyes glow. Without a word of their own the iris says it. */
export const glowOf = ({ iris, eyeGlow }: Readonly<Record<string, unknown>>): (typeof GLOW_KINDS)[number]['id'] => (GLOW_KINDS.find((it) => it.id === eyeGlow)?.id ?? (glowsItself(text(iris, '')) ? 'glowing' : 'none'))
/** The clips that come with the body, and how long they are. Empty until its file is there. */
export async function recordings(): Promise<Record<string, number>> {
  if (!hasFile(bodyFile)) return {}
  await bring('')
  return Object.fromEntries(Object.entries(wardrobe!.shaper.file.info.clips).map(([name, { seconds }]) => [name, Math.round(seconds * 1000) / 1000]))
}
/** The two figures to begin with. Both are the same body. */
export const PEOPLE = { 'figure.person-woman': { name: 'Woman', start: 'woman', clothes: 'traveller', hair: 'half-up' }, 'figure.person-man': { name: 'Man', start: 'man', clothes: 'leather', hair: 'tousled' } } as const satisfies Record<string, { name: string; start: Start; clothes: string; hair: string }>
export type PersonId = keyof typeof PEOPLE
export const isPerson = (figure: unknown): figure is PersonId => typeof figure === 'string' && figure in PEOPLE

/** Which piece of which clip a pose is. The clips are in the file of the body. */
const POSES: Parameters<typeof personFigure>[2] = { poses: MAN.poses, seconds: MAN.seconds!, bones: MAN.bones, carry: MAN.carry! }
const text = (value: unknown, usual: string): string => (typeof value === 'string' && value !== '' ? value : usual)
const oneOf = (list: readonly { id: string }[], value: unknown, usual: string): string => (value === 'none' || value === 'shaved' ? '' : list.some((it) => it.id === value) ? value as string : usual)

/** Reads a look, whatever is in it. What is missing or unknown is as usual. */
export function personOf(look: Readonly<Record<string, unknown>>, id: PersonId): PersonLook & { start: Start; beard: string | null; /** Hair that code grows, when `hair` is empty. */ grows: string | null } {
  const { start, clothes: usualClothes, hair: usualHair } = PEOPLE[id]
  const clothes = oneOf(CLOTHES, look['clothes'], usualClothes)
  const usual = CLOTHES.find((it) => it.id === clothes) ?? CLOTHES[0]
  const style = oneOf(PERSON_HAIR, look['style'], usualHair)
  const grows = HAIR.some((it) => it.id === style) ? style : null
  return {
    // Nobody has two pairs of ears.
    start, shape: withShape(readShape(look['shape'], start), earsIn(look) ? { humanEars: 0 } : {}), clothes, hair: grows ? '' : style, grows, expression: text(look['expression'], 'calm'),
    iris: text(look['iris'], 'plain'), pupil: text(look['pupil'], 'round'), glows: glowOf(look) === 'glowing', scales: oneOf(SCALE_KINDS, look['scales'], ''), metal: look['scaleSheen'] === 'metal', claws: clawsIn(look) !== null, cracks: text(look['cracks'], 'none'),
    colors: { skin: text(look['skin'], '#e0ab88'), scales: text(look['scaleColor'], '#7a8a6a'), ...(text(look['crackColor'], 'none') === 'none' ? {} : { cracks: text(look['crackColor'], '') }), eyes: text(look['eyes'], EYES[2]), otherEye: text(look['otherEye'], text(look['eyes'], EYES[2])), hair: text(look['brows'], text(look['hair'], '#6b3a1e')), main: text(look['cloth'], usual.main), second: text(look['trim'], usual.second) },
    beard: BEARDS.some((it) => it.id === look['beardStyle']) ? look['beardStyle'] as string : null,
  }
}

/** The movements of the game. A look only names them: `moves: 'idle look-around, walk stroll'`. */
let movements: Library = {}
export const useMovements = (all: Library): void => { movements = all }

// Files come once, for whoever needs them first.
let wardrobe: Wardrobe | null = null
const coming = new Map<string, Promise<void>>()
const bodyFile = 'person.body'
const fileOf = (name: string) => `person-${name}.body`
function bring(name: string): Promise<void> {
  const known = coming.get(name)
  if (known) return known
  const get = async () => {
    if (name === '') { wardrobe = await Wardrobe.open(new BodyFile<BodyInfo>(await fileBytes(bodyFile))); return }
    const [, bytes] = await Promise.all([bring(''), fileBytes(fileOf(name))])
    await wardrobe!.add(new BodyFile<WornInfo>(bytes))
  }
  const promise = get()
  coming.set(name, promise)
  // One that did not come is asked for again by whoever needs it next.
  promise.catch((error: unknown) => { coming.delete(name); console.warn(`"${name === '' ? bodyFile : fileOf(name)}" cannot be used:`, error) })
  return promise
}
/** The names of what this look needs and what is not there yet. */
const missing = ({ clothes, hair }: PersonLook) => [...(wardrobe ? [] : ['']), ...[clothes, hair].filter((name) => name !== '' && hasFile(fileOf(name)) && !wardrobe?.has(name))]

const beards = new Map<string, { geometry: BufferGeometry; near: Uint16Array; share: Uint8Array; from: Float32Array; moved: Float32Array }>()
const materials = new Map<string, Material>()
/** The head all of it grows on. Measuring it takes a while, so it happens once. */
let measured: { clothes: Wardrobe; scalp: Scalp; place: Float32Array; moved: Float32Array } | null = null
function headOf(clothes: Wardrobe) {
  if (measured?.clothes === clothes) return measured
  const { shaper } = clothes
  const { place, moved, joints } = shaper.shape(startShape('man'))
  const { info } = shaper.file
  const [point, corners] = [shaper.file.raw(info.point), shaper.file.raw(info.triangles)]
  // The bone of the head begins as high as the chin.
  const lowest = joints['Head']![1] + 0.004
  const at = (corner: number) => new Vector3().fromArray(place, point[corner]! * 3)
  const head: Vector3[] = []
  for (let t = 0; t < corners.length; t += 3) { const three = [0, 1, 2].map((k) => at(corners[t + k]!)); if (three.every((p) => p.y > lowest)) head.push(...three) }
  return (measured = { clothes, scalp: scalpOf(head), place, moved })
}
/** Beards and hair made by code grow on the head that a man has to begin with. From there they go along with the skin below them. */
function growOn(clothes: Wardrobe, style: HairStyle, color: string, chin = false): Grown {
  if (!beards.has(style.id)) {
    const { scalp, place, moved } = headOf(clothes)
    const geometry = growHair(style, scalp)
    const from = Float32Array.from(geometry.getAttribute('position').array)
    beards.set(style.id, { geometry, from, moved, ...carriers(from, place) })
  }
  const { geometry, near, share, from, moved: usual } = beards.get(style.id)!
  if (!materials.has(color)) materials.set(color, figureSkin(new MeshStandardMaterial({ color, roughness: 0.5, vertexColors: true, side: DoubleSide })))
  return (moved) => {
    const own = geometry.clone()
    const still = follow(from, near, share, moved.map((n, i) => n - usual[i]!))
    const place = new BufferAttribute(Float32Array.from(still), 3)
    own.setAttribute('position', place)
    return {
      bone: 'Head', thing: new Mesh(own, materials.get(color)!),
      // Hair on top of the head has nothing to do with it.
      ...(chin ? { speaks: (push: Float32Array) => { (place.array as Float32Array).set(follow(still, near, share, push)); place.needsUpdate = true } } : {}),
    }
  }
}

function person(id: PersonId): FigureAsset {
  const standIn = BASE_ASSETS.find((asset): asset is FigureAsset => asset.id === 'figure.humanoid' && asset.group === 'figure')!
  return {
    id, name: PEOPLE[id].name, group: 'figure',
    loading(look) {
      if (!hasFile(bodyFile)) return null
      const names = missing(personOf(look, id))
      return names.length === 0 ? null : Promise.all(names.map(bring)).then(() => {})
    },
    build(look: Look) {
      const { colors, beard, grows, ...who } = personOf(look, id)
      // Nobody stands there undressed while a file is on its way.
      if (!wardrobe || missing({ ...who, colors }).length > 0) return standIn.build({ ...look, asset: standIn.id, horns: undefined })
      const kind = (look['weapon'] as string | null | undefined) ?? null
      const thing = kind ? heldWeapon(kind, (look['weaponGlow'] as string | null | undefined) ?? undefined) : null
      const held = kind === 'bow' ? { left: thing } : { right: thing, both: kind !== null && TWO_HANDED.has(kind), stands: kind === 'staff' }
      const shield = look['shield'] as 'round' | null | undefined
      const chin = BEARDS.find((it) => it.id === beard)
      const top = HAIR.find((it) => it.id === grows)
      return personFigure(wardrobe, { ...who, colors }, POSES, held, Number(look['height'] ?? 1), {
        ...(look['calm'] ? { calm: 0.12 } : {}), fists: { left: Boolean(shield) },
        moves: { all: movements, uses: { ...WRITTEN, ...readMoves(look['moves']) } },
        repertoire: () => movements,
        grown: [
          ...extrasOf(look, colors.hair, who.shape['earSize']),
          ...(top ? [growOn(wardrobe, top, colors.hair)] : []),
          ...(chin ? [growOn(wardrobe, chin, text(look['beard'], colors.hair), true)] : []),
          ...(shield ? [(_moved: Float32Array, joints: Record<string, [number, number, number]>, scale: number) => ({ bone: 'LeftForeArm', held: true, thing: shieldAt(new Vector3(...joints['LeftForeArm']!), new Vector3(...joints['LeftHand']!), scale, shield, colors.main) })] : []),
        ],
      })
    },
  }
}
export const PERSON_ASSETS: FigureAsset[] = [person('figure.person-woman'), person('figure.person-man')]
