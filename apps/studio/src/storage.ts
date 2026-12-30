// Where scenes, saves and settings live: the folder of the repository during development and on the desktop, otherwise the browser.
import { isMap, parseDocument } from 'yaml'
import game from 'virtual:game'
import music from 'virtual:music'
import movements from 'virtual:movements'
import bundled from 'virtual:scenes'
import type { MovementFiles, Scope } from './movements.ts'

/** With the development server and in the desktop program, scenes are files in the folder. */
export const FOLDER = import.meta.env.DEV || location.protocol === 'fukuro:'
export const HEADERS = { 'x-fukuro': 'studio' }

/** Every game has a shelf of its own for saves and scenes. Settings belong to the player, and the engine keeps its old names. */
const shelf = (key: string) => (key === 'settings' || game.id === 'fukuro' ? `fukuro.${key}` : `fukuro.${game.id}.${key}`)

/** Where small values lie. In a finished game that is not the browser's store but the page around the game. */
export interface Shelf { get(key: string): string | null; set(key: string, text: string): void }
let store: Shelf = { get: (key) => localStorage.getItem(key), set: (key, text) => localStorage.setItem(key, text) }
export const useShelf = (other: Shelf): void => { store = other }

/** The browser's store may be missing or refuse, for example inside a frame. Then nothing is kept, and nothing breaks. */
export function recall<T>(key: string, fallback: T): T {
  try {
    const text = store.get(shelf(key))
    return text === null ? fallback : (JSON.parse(text) as T)
  } catch {
    return fallback
  }
}
export function keep(key: string, value: unknown): boolean {
  try {
    store.set(shelf(key), JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

/** In the browser null stands for a scene that was deleted. */
const ownScenes = () => recall<Record<string, string | null>>('scenes', {})
export async function listScenes(): Promise<Record<string, string>> {
  if (FOLDER) {
    try {
      const response = await fetch('/__scenes', { headers: HEADERS })
      if (response.ok) return (await response.json()) as Record<string, string>
    } catch { /* then those that were there at the start */ }
  }
  return Object.fromEntries(Object.entries({ ...bundled, ...ownScenes() }).filter((entry): entry is [string, string] => entry[1] !== null))
}
/** Says where the scene went, or null if it could not be kept. */
export async function storeScene(file: string, text: string): Promise<string | null> {
  if (FOLDER) {
    try {
      const response = await fetch(`/__scenes/${file}`, { method: 'PUT', headers: HEADERS, body: text })
      if (response.ok) return `scenes/${file}.yaml`
    } catch { /* then the browser */ }
  }
  return keep('scenes', { ...ownScenes(), [file]: text }) ? 'this browser' : null
}
/** Says whether it is gone. */
export async function dropScene(file: string): Promise<boolean> {
  if (FOLDER) {
    try {
      if ((await fetch(`/__scenes/${file}`, { method: 'DELETE', headers: HEADERS })).ok) return true
    } catch { /* then the browser */ }
  }
  return keep('scenes', { ...ownScenes(), [file]: null })
}

/** Lists of tracks, one text per list. In the browser null stands for one that was deleted. */
export async function listMusic(): Promise<Record<string, string>> {
  if (FOLDER) {
    try {
      const response = await fetch('/__music', { headers: HEADERS })
      if (response.ok) return (await response.json()) as Record<string, string>
    } catch { /* then those that were there at the start */ }
  }
  return Object.fromEntries(Object.entries({ ...music.lists, ...recall<Record<string, string | null>>('music', {}) }).filter((entry): entry is [string, string] => entry[1] !== null))
}
/** Null deletes the list. Says whether that could be kept. */
export async function storeMusic(name: string, text: string | null): Promise<boolean> {
  if (FOLDER) {
    try {
      const response = await fetch(`/__music/${name}`, { method: text === null ? 'DELETE' : 'PUT', headers: HEADERS, ...(text === null ? {} : { body: text }) })
      if (response.ok) return true
    } catch { /* then the browser */ }
  }
  return keep('music', { ...recall<Record<string, string | null>>('music', {}), [name]: text })
}

/** What the browser has kept of rooms and ducking, where nothing can be written into the folder. */
export const ownMix = (): unknown => (FOLDER ? {} : recall<unknown>('mix', {}))
/** Writes one thing into `sounds/mix.yaml` and leaves everything else in it as it is, with its comments. `all`: everything that was changed here, for the browser. Says whether it could be kept. */
export async function storeMix(path: readonly [string, string], value: unknown, all: unknown): Promise<boolean> {
  if (!FOLDER) return keep('mix', all)
  try {
    const at = '/__files/sounds/mix.yaml'
    const found = await fetch(at, { headers: HEADERS })
    const { text, version } = found.ok ? (await found.json()) as { text: string; version: string } : { text: '', version: null }
    const written = parseDocument(text)
    if (written.contents === null) written.contents = written.createNode({}) as never
    const node = written.createNode(value)
    if (isMap(node)) node.flow = true
    written.setIn(path, node)
    return (await fetch(at, { method: 'PUT', headers: HEADERS, body: JSON.stringify({ text: written.toString({ lineWidth: 0 }), was: version }) })).ok
  } catch { return false }
}

type Kept = Record<Scope, Record<string, string | null>>
const ownMovements = (): Kept => ({ every: {}, game: {}, ...recall<Partial<Kept>>('movements', {}) })
const there = (files: Readonly<Record<string, string | null>>) => Object.fromEntries(Object.entries(files).filter((entry): entry is [string, string] => entry[1] !== null))
/** Movements as files: those for every game, and those of this one. */
export async function listMovements(): Promise<MovementFiles> {
  if (FOLDER) {
    try {
      const response = await fetch('/__movements', { headers: HEADERS })
      if (response.ok) return (await response.json()) as MovementFiles
    } catch { /* then those that were there at the start */ }
  }
  const own = ownMovements()
  return { every: there({ ...movements.every, ...own.every }), game: movements.game && there({ ...movements.game, ...own.game }) }
}
/** Null deletes it. Says where it went, or null if it could not be kept. */
export async function storeMovement(scope: Scope, name: string, text: string | null): Promise<string | null> {
  if (FOLDER) {
    try {
      const response = await fetch(`/__movements/${scope}/${name}`, { method: text === null ? 'DELETE' : 'PUT', headers: HEADERS, ...(text === null ? {} : { body: text }) })
      if (response.ok) return `movements/${name}.yaml`
    } catch { /* then the browser */ }
  }
  const own = ownMovements()
  return keep('movements', { ...own, [scope]: { ...own[scope], [name]: text } }) ? 'this browser' : null
}

/** Loads the page anew. A frame leaves that to the page around it. */
export let restart = (): void => location.reload()
export const useRestart = (other: () => void): void => { restart = other }

export interface SaveSlot { name: string; at: string; text: string }
export const listSaves = (): SaveSlot[] => recall<SaveSlot[]>('saves', [])
export const storeSave = (slot: SaveSlot): boolean => keep('saves', [slot, ...listSaves().filter((s) => s.name !== slot.name)].slice(0, 12))
export const dropSave = (name: string): boolean => keep('saves', listSaves().filter((s) => s.name !== name))

/** A finished game may not start downloads. The page around it does. */
let giveFile: ((name: string, content: string | Blob) => void) | null = null
export const useDownload = (give: typeof giveFile): void => { giveFile = give }
/** Works where pages may start downloads; elsewhere the text can be copied. */
export function download(name: string, content: string | Blob): void {
  if (giveFile) return giveFile(name, content)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(typeof content === 'string' ? new Blob([content], { type: 'text/plain' }) : content)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
