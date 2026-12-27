// The pictures below the player's map: one of the whole scene, or one for each of its regions.
import pictures from 'virtual:maps'
import { bytesOf } from '@fukuro/assets-heroes'
import type { Scene } from '@fukuro/crpg'

/** One picture, and the squares it covers. */
export interface Sheet { src: string; at: readonly [number, number]; size: readonly [number, number] }

const known = new Map<string, Promise<string>>()
function pictureOf(file: string): Promise<string> {
  const load = async () => {
    const address = await pictures[file]!()
    // In a finished game it lies beside the page.
    return address.startsWith('data:') ? address : URL.createObjectURL(new Blob([await bytesOf(address)]))
  }
  if (!known.has(file)) known.set(file, load())
  return known.get(file)!
}
/** Which pictures there are for a scene, and where they lie. */
export function sheetsFor(file: string, has: (file: string) => boolean, raw: (file: string) => Scene | null): { file: string; at: readonly [number, number]; size: readonly [number, number] }[] {
  const scene = raw(file)
  if (!scene) return []
  if (has(file)) return [{ file, at: [0, 0], size: scene.size }]
  return scene.regions.flatMap(({ scene: part, at }) => { const region = raw(part); return region && has(part) ? [{ file: part, at, size: region.size }] : [] })
}
/** Without a picture, or if it cannot be loaded, the map is drawn from the squares. */
export async function sheetsOf(file: string | null, { raw }: { raw(file: string): Scene | null }): Promise<Sheet[]> {
  if (file === null) return []
  const all = await Promise.all(sheetsFor(file, (it) => Object.hasOwn(pictures, it), raw).map(({ file: name, at, size }) => pictureOf(name).then((src): Sheet => ({ src, at, size }), () => null)))
  return all.filter((it) => it !== null)
}
