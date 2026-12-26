// Keys in a file of the player, outside of the repository. Only the player may read it.
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { Keys } from './painter-desk.ts'

export const KEY_FILE = join(process.env['XDG_CONFIG_HOME'] || join(homedir(), '.config'), 'fukuro', 'painters.json')
/** `lock` and `unlock` encrypt the text, where the system can do that. */
export function keysIn(file: string, { lock = (text: string) => text, unlock = (text: string) => text } = {}): Keys {
  const all = (): Record<string, string> => {
    try {
      return JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>
    } catch {
      return {}
    }
  }
  return {
    read(painter) {
      const text = all()[painter]
      try {
        return text ? unlock(text) : null
      } catch {
        return null
      }
    },
    write(painter, key) {
      const { [painter]: _old, ...rest } = all()
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
      writeFileSync(file, JSON.stringify(key === null ? rest : { ...rest, [painter]: lock(key) }), { mode: 0o600 })
      chmodSync(file, 0o600)
    },
  }
}
