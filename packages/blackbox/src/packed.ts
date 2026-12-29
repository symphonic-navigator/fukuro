// A long text made short: gzip, written with letters. The browser and Node both know how.
async function through(bytes: Uint8Array<ArrayBuffer>, way: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(way)).arrayBuffer())
}
export async function packedText(text: string): Promise<string> {
  const bytes = await through(new TextEncoder().encode(text), new CompressionStream('gzip'))
  let letters = ''
  for (let i = 0; i < bytes.length; i += 8192) letters += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(letters)
}
export async function unpackedText(packed: string): Promise<string> {
  return new TextDecoder().decode(await through(Uint8Array.from(atob(packed), (c) => c.charCodeAt(0)), new DecompressionStream('gzip')))
}
