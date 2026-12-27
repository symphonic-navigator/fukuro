// Where the files of the game come from: the folder, or the built page, where one can only read.
import { checkFile, type OpenGame } from './file-check.ts'
import type { Changed, FileWays, KeptFiles, Refused, Written } from './open-files.ts'
import { hitsIn, MOST, type GameFile, type Hit } from './project.ts'
import { FOLDER, HEADERS, keep } from './storage.ts'

const at = (path: string) => `/__files/${path.split('/').map(encodeURIComponent).join('/')}`
async function ask<T>(url: string, body?: string): Promise<{ status: number; body: T }> {
  const response = await fetch(url, { headers: HEADERS, ...(body === undefined ? {} : { method: 'PUT', body }) })
  const answer = (await response.json()) as T
  if (![200, 404, 409, 422].includes(response.status)) throw new Error((answer as { problem?: string }).problem ?? `The Studio answers ${response.status}.`)
  return { status: response.status, body: answer }
}

export function fileWays(open: OpenGame, changed: () => void): FileWays {
  const shared = { check: (path: string, text: string) => checkFile(path, text, open), keep: (state: KeptFiles) => { keep('files', state) }, changed }
  if (FOLDER) return {
    ...shared, canWrite: true,
    list: async () => (await ask<GameFile[]>('/__files/')).body,
    read: async (path) => { const { status, body } = await ask<{ text: string; version: string }>(at(path)); return status === 200 ? body : null },
    write: async (path, text, was) => {
      const { status, body } = await ask<{ version: string } | Omit<Refused, 'status'> | Omit<Changed, 'status'>>(at(path), JSON.stringify({ text, was }))
      return { status: status === 200 ? 'saved' : status === 409 ? 'changed' : 'refused', ...body } as Written | Refused | Changed
    },
    search: async (words) => (await ask<Hit[]>(`/__files/?${encodeURIComponent(words)}`)).body,
  }
  const built = async () => (await import('virtual:files')).default
  return {
    ...shared, canWrite: false,
    list: async () => (await built()).map(({ path }) => ({ path, fixed: true as const })),
    read: async (path) => { const file = (await built()).find((it) => it.path === path); return file ? { text: file.text, version: '' } : null },
    write: () => Promise.reject(new Error('Here one can only read.')),
    search: async (words) => (await built()).flatMap(({ path, text }) => (text.length > 1_000_000 ? [] : hitsIn(path, text, words))).slice(0, MOST),
  }
}
