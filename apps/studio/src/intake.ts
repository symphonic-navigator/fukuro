// Any picture becomes a portrait picture: upright, 5 by 7, not too large, and written anew, so nothing else of the file is left.
import { cut, SIZE, type Back } from '@fukuro/portraits'

export async function openPicture(file: Blob): Promise<ImageBitmap> {
  // An SVG can contain anything, and a browser would draw it without a size.
  if (file.type === 'image/svg+xml') throw new Error('This kind of picture does not work. Use PNG, JPEG or WebP.')
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('This file is not a picture this browser can open. Use PNG, JPEG or WebP.')
  }
}
/** Whether something is cut off, and at which sides. */
export const tooLong = ({ width, height }: { width: number; height: number }): 'wide' | 'high' | null => {
  const part = cut(width, height)
  return width - part.width > width * 0.02 ? 'wide' : height - part.height > height * 0.02 ? 'high' : null
}
function draw(source: CanvasImageSource, from: { x: number; y: number; width: number; height: number }): HTMLCanvasElement {
  const scale = Math.min(1, SIZE.width / from.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(from.width * scale))
  canvas.height = Math.max(1, Math.round(from.height * scale))
  const pen = canvas.getContext('2d')!
  pen.imageSmoothingQuality = 'high'
  pen.drawImage(source, from.x, from.y, from.width, from.height, 0, 0, canvas.width, canvas.height)
  return canvas
}
export function takePart(bitmap: ImageBitmap, along: number): string {
  const canvas = draw(bitmap, cut(bitmap.width, bitmap.height, along))
  const webp = canvas.toDataURL('image/webp', 0.88)
  // Some browsers cannot write WebP and quietly make a large PNG.
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.9)
}
/** A photo that one can see through, with its background behind it: a picture like any other. `usual`: the color of the side, where nobody has chosen one. */
export async function bakePhoto(photo: string, back: Back | undefined, usual = '#3a262a'): Promise<string> {
  const bitmap = await openPicture(await blobOf(photo))
  const { width, height } = bitmap
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  const pen = canvas.getContext('2d')!
  const { color, to, way = 'down' }: Back = back ?? { color: `color-mix(in oklab, ${usual}, white 22%)`, to: `color-mix(in oklab, ${usual}, black 30%)`, way: 'out' }
  const light = way === 'out' ? pen.createRadialGradient(width / 2, height * 0.34, 0, width / 2, height * 0.34, height * 0.72) : way === 'up' ? pen.createLinearGradient(0, height, 0, 0) : pen.createLinearGradient(0, 0, 0, height)
  light.addColorStop(0, color)
  light.addColorStop(1, to ?? color)
  pen.fillStyle = light
  pen.fillRect(0, 0, width, height)
  pen.drawImage(bitmap, 0, 0)
  return takePart(await createImageBitmap(canvas), 0.5)
}
export const blobOf = async (picture: string): Promise<Blob> => {
  // Not with fetch: pages may not be allowed to fetch, not even this.
  const [head, body] = picture.split(',') as [string, string]
  return new Blob([Uint8Array.from(atob(body), (c) => c.charCodeAt(0))], { type: /data:([^;]+)/.exec(head)![1]! })
}
export async function toPng(picture: string): Promise<Uint8Array> {
  const bitmap = await openPicture(await blobOf(picture))
  const canvas = draw(bitmap, { x: 0, y: 0, width: bitmap.width, height: bitmap.height })
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('This browser cannot write the card.')
  return new Uint8Array(await blob.arrayBuffer())
}
