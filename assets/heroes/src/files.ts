/// <reference types="vite/client" />
// Models and recordings. They lie in `files/` and may be missing: they are not part of the repository.
// Whoever reads this without Vite, such as a check, sees no files.
const found = import.meta.env ? import.meta.glob<string>('../files/*.{glb,body,mp3}', { query: '?inline', import: 'default' }) : {}

export const fileNames = (): string[] => Object.keys(found).map((path) => path.slice('../files/'.length))
export const hasFile = (name: string): boolean => `../files/${name}` in found
/** The bytes of a file. They come as text inside a script, so pages that may not fetch can use them too. */
export async function fileBytes(name: string): Promise<ArrayBuffer> {
  const load = found[`../files/${name}`]
  if (!load) throw new Error(`there is no file "${name}"`)
  return bytesOf(await load())
}
/** A finished game has its files beside the page and not inside of scripts. Their addresses begin with "file:", and this says how to get them. */
let fetchBytes: (name: string) => Promise<ArrayBuffer> = (name) => Promise.reject(new Error(`nobody can fetch "${name}"`))
export const fetchFilesWith = (get: typeof fetchBytes): void => { fetchBytes = get }
/** How much of the models has come since the page began, in bytes. Recordings do not count: nobody waits for them. */
const loads = new Map<string, { come: number; size: number }>()
export const heardOf = (name: string, come: number, size: number): void => { if (!name.endsWith('.mp3')) loads.set(name, { come, size }) }
export const fetched = (): { come: number; size: number } => { const all = [...loads.values()]; return { come: all.reduce((sum, it) => sum + it.come, 0), size: all.reduce((sum, it) => sum + it.size, 0) } }
/** Not every place on the web gives a model to visitors, so it travels as text: `{ file, base64 }`. */
const AS_TEXT = '.base64.json'
const fromText = (text: string): ArrayBuffer => Uint8Array.from(atob(text), (char) => char.charCodeAt(0)).buffer
/** Small files lie together in bundles. The last few stay here, because who has said one line will soon say another. */
const bundles = new Map<string, Promise<ArrayBuffer>>()
const KEPT = 12
function bundle(name: string): Promise<ArrayBuffer> {
  const all = bundles.get(name) ?? fetchBytes(name)
  bundles.delete(name)
  bundles.set(name, all)
  all.catch(() => { if (bundles.get(name) === all) bundles.delete(name) })
  if (bundles.size > KEPT) bundles.delete(bundles.keys().next().value!)
  return all
}
/** The bytes in a data address, or those of a file. "file:name#from-to" is a piece of a bundle. */
export async function bytesOf(text: string): Promise<ArrayBuffer> {
  if (text.startsWith('file:')) {
    const [, name = '', from, to] = /^file:([^#]*)(?:#(\d+)-(\d+))?$/.exec(text) ?? []
    if (name.endsWith(AS_TEXT)) return fromText((JSON.parse(new TextDecoder().decode(await fetchBytes(name))) as { base64: string }).base64)
    return from === undefined ? fetchBytes(name) : (await bundle(name)).slice(Number(from), Number(to))
  }
  return fromText(text.slice(text.indexOf(',') + 1))
}
