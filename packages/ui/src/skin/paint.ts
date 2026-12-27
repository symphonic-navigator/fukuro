// Brings the pictures of a look onto the page: as one sheet of styles, so that no element carries an address around.
import { setScenery } from './scenery.ts'
import { artOf, FRAMES, sidesOf, SKINS, skinOf, type Skin } from './skins.ts'

const files = import.meta.glob('./art/*.webp', { query: '?inline', import: 'default' }) as Record<string, () => Promise<string>>
/** Makes something the browser can show of the address of a file. In a finished game it lies beside the page. */
export type Finder = (address: string) => Promise<string>
const painted = new Map<string, Promise<void>>()

async function paintSide(side: string, find: Finder): Promise<void> {
  const addresses = new Map(await Promise.all(artOf(side).map(async (name) => [name, await find(await files[`./art/${name}.webp`]!())] as const)))
  const rules = [
    ...FRAMES.flatMap((kind) => (['dim', 'lit'] as const).map((light) => `.ui-frame-${kind}>.ui-skin>[data-side=${side}]>.${light}{--img:url("${addresses.get(`${kind}-${side}-${light}`)}")}`)),
    `.ui-skin>[data-side=${side}]{--cloth:url("${addresses.get(`cloth-${side}`)}")}`,
  ]
  // Drawn once before anybody sees it, or the first frame that shows is empty for a moment.
  await Promise.all([...addresses.values()].map((src) => { const it = new Image(); it.src = src; return it.decode().catch(() => undefined) }))
  const sheet = document.createElement('style')
  sheet.dataset['side'] = side
  sheet.textContent = rules.join('\n')
  document.head.append(sheet)
}
/** Gets the pictures of a look, so that it can be shown at once later. */
export async function fetchSkin(name: string | null | undefined, find: Finder): Promise<void> {
  await Promise.all(sidesOf(skinOf(name)).map((side) => {
    if (!painted.has(side)) painted.set(side, paintSide(side, find).catch((error: unknown) => { painted.delete(side); throw error }))
    return painted.get(side)
  }))
}
/** Shows a look: its colors at once, its pictures as soon as they are there. */
export function wearSkin(name: string | null | undefined): void {
  const skin = skinOf(name)
  const { style } = document.documentElement
  for (const { colors } of Object.values(SKINS) as Skin[]) for (const key of Object.keys(colors ?? {})) style.removeProperty(`--skin-${key}`)
  for (const [key, color] of Object.entries((SKINS[skin] as Skin).colors ?? {})) style.setProperty(`--skin-${key}`, color)
  setScenery({ skin })
}
