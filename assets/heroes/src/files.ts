/// <reference types="vite/client" />
// Models and recordings. They lie in `files/` and may be missing: they are not part of the repository.
const found = import.meta.glob<string>('../files/*.{glb,mp3}', { query: '?inline', import: 'default' })

export const fileNames = (): string[] => Object.keys(found).map((path) => path.slice('../files/'.length))
export const hasFile = (name: string): boolean => `../files/${name}` in found
/** The bytes of a file. They come as text inside a script, so pages that may not fetch can use them too. */
export async function fileBytes(name: string): Promise<ArrayBuffer> {
  const load = found[`../files/${name}`]
  if (!load) throw new Error(`there is no file "${name}"`)
  return bytesOf(await load())
}
/** The bytes in a data address. */
export function bytesOf(text: string): ArrayBuffer {
  const raw = atob(text.slice(text.indexOf(',') + 1))
  return Uint8Array.from(raw, (char) => char.charCodeAt(0)).buffer
}
