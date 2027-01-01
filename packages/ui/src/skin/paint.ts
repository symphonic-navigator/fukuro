// Brings the pictures of a look onto the page: as one sheet of styles, so that no element carries an address around.
import { setScenery } from './scenery.ts'
import { COLORS_OF_A_LOOK, EVERYWHERE, FONTS_OF_A_LOOK, FRAMES, LIGHTS, ownSkin, picturesFor, sidesOf, skinCalled, skinOf } from './skins.ts'
import { fetchPictures } from '../pictures.ts'

// @ts-ignore Vite puts the list here. The type check of a game does not know Vite.
const files = import.meta.glob('./art/*.webp', { query: '?inline', import: 'default' }) as Record<string, () => Promise<string>>
/** Makes something the browser can show of the address of a file. In a finished game it lies beside the page. */
export type Finder = (address: string) => Promise<string>
/** The bytes behind an address, for fonts. */
export type Reader = (address: string) => Promise<ArrayBuffer>
const painted = new Map<string, Promise<void>>()

/** `side`: of ours, such as "wire", or of a game, such as "console.wire". */
async function paintSide(look: string, side: string, find: Finder): Promise<void> {
  const own = ownSkin(look)
  const base = own ? side.slice(look.length + 1) : side
  const pick = (names: string[], ours: string) => {
    const name = names.find((it) => own?.frames && Object.hasOwn(own.frames, it))
    return { name, load: name ? own!.frames![name]! : files[`./art/${ours}.webp`]! }
  }
  const at = `[data-side="${side}"]`
  const rules: string[] = []
  const shown: string[] = []
  const got = new Map<string, Promise<string>>()
  /** The same picture may stand for several parts. A broken one costs only itself. */
  const get = async ({ name, load }: ReturnType<typeof pick>, ours: string): Promise<string> => {
    const fetch = async (from: typeof load) => { const src = await find(await from()); const it = new Image(); it.src = src; await it.decode(); return src }
    const key = name ?? ours
    if (!got.has(key)) got.set(key, fetch(load).catch(async (error: unknown) => {
      if (!name) return find(await load())
      console.error(`The picture "${name}" of the look "${look}" cannot be shown.`, error)
      return fetch(files[`./art/${ours}.webp`]!)
    }))
    const src = await got.get(key)!
    shown.push(src)
    return src.replaceAll('"', '%22')
  }
  await Promise.all([
    ...FRAMES.flatMap((kind) => LIGHTS.map(async (light) => {
      const ours = `${kind}-${base}-${light}`
      const picked = pick(picturesFor(kind, base, light), ours)
      // One picture for both: then the lamp makes it brighter.
      const same = light === 'lit' && picked.name !== undefined && pick(picturesFor(kind, base, 'dim'), ours).name === picked.name
      const slice = picked.name && own?.slice?.[kind]
      rules.push(`.ui-frame-${kind}>.ui-skin>${at}>.${light}{--img:url("${await get(picked, ours)}")${same ? ';filter:brightness(1.35)' : ''}${slice ? `;--slice:${slice}` : ''}}`)
    })),
    // Shown by variables of the whole page (see wearSkin), so one of the sides brings them.
    ...(side === sidesOf(look)[0] ? EVERYWHERE : []).map(async (name) => {
      const picked = pick([name], name)
      const slice = picked.name && own?.slice?.[name]
      rules.push(`:root{--${name}-${look}:url("${await get(picked, name)}")${slice ? `;--${name}-slice-${look}:${slice}` : ''}}`)
    }),
    get(pick(picturesFor('cloth', base), `cloth-${base}`), `cloth-${base}`).then((src) => rules.push(`.ui-skin>${at}{--cloth:url("${src}")}`)),
  ])
  const sheet = document.createElement('style')
  sheet.dataset['side'] = side
  sheet.textContent = rules.join('\n')
  document.head.append(sheet)
}
const fontOf = (look: string, use: string): string => `look-${look}-${use}`
const lettered = new Map<string, Promise<void>>()
async function fetchFonts(look: string, read: Reader): Promise<void> {
  await Promise.all(Object.entries(ownSkin(look)?.fonts ?? {}).map(async ([use, from]) => {
    if (typeof from === 'string') return
    // From bytes: finished games may not load fonts from an address.
    document.fonts.add(await new FontFace(fontOf(look, use), await read(await from()), { weight: '100 900' }).load())
  }))
}
/** Gets the pictures of a look, so that it can be shown at once later. */
export async function fetchSkin(name: string | null | undefined, find: Finder, read: Reader): Promise<void> {
  const look = skinOf(name)
  const once = (known: Map<string, Promise<void>>, key: string, get: () => Promise<void>) => {
    if (!known.has(key)) known.set(key, get().catch((error: unknown) => { known.delete(key); throw error }))
    return known.get(key)!
  }
  await Promise.all([
    ...sidesOf(look).map((side) => once(painted, side, () => paintSide(look, side, find))),
    // Without its font a look is still a look.
    once(lettered, look, () => fetchFonts(look, read)).catch((error: unknown) => console.error(`A font of the look "${look}" cannot be read.`, error)),
    fetchPictures(look, find),
  ])
}
/** Shows a look: its colors at once, its pictures as soon as they are there. */
export function wearSkin(name: string | null | undefined): void {
  const skin = skinOf(name)
  const { style } = document.documentElement
  const { colors = {} } = skinCalled(skin)
  const own = ownSkin(skin)
  const set = (key: string, value: string | undefined) => (value === undefined ? style.removeProperty(key) : style.setProperty(key, value))
  for (const key of COLORS_OF_A_LOOK) set(`--skin-${key}`, colors[key])
  // What shines around a chosen thing. Ours have a warmer one than their lamp.
  set('--skin-glow', own?.colors?.lamp)
  for (const name of EVERYWHERE) {
    set(`--${name}`, `var(--${name}-${skin})`)
    set(`--${name}-slice`, own?.slice?.[name] === undefined ? undefined : `var(--${name}-slice-${skin})`)
  }
  for (const use of FONTS_OF_A_LOOK) {
    const font = own?.fonts?.[use]
    set(`--skin-font-${use}`, font === undefined ? undefined : typeof font === 'string' ? font : `"${fontOf(skin, use)}", var(--usual-font-${use})`)
  }
  setScenery({ skin })
}
