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
/** The bytes in a data address, or those of a file. */
export async function bytesOf(text: string): Promise<ArrayBuffer> {
  if (text.startsWith('file:')) return fetchBytes(text.slice(5))
  const raw = atob(text.slice(text.indexOf(',') + 1))
  return Uint8Array.from(raw, (char) => char.charCodeAt(0)).buffer
}
