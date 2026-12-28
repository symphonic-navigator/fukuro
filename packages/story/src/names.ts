// Names and permanent IDs. "say-hello~k7f2qd": the part after ~ is the identity, the name before it is for people.

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json }

export const KINDS = ['state', 'character', 'group', 'item', 'place', 'dialogue', 'quest', 'reaction', 'bark', 'contribution', 'merchant', 'playthrough'] as const
export type Kind = (typeof KINDS)[number]
export const kindOf = (id: string): Kind | undefined => KINDS.find((kind) => id.startsWith(`${kind}.`))

export const PERMANENT = /^[a-z0-9][a-z0-9-]*~[a-z0-9]{6}$/
/** What a permanent ID is compared by. An ID without a stamp is its own key. */
export const keyOf = (id: string): string => id.slice(id.indexOf('~') + 1)
/** The part for people. */
export const nameOf = (id: string): string => (id.includes('~') ? id.slice(0, id.indexOf('~')) : id)
export const sameId = (a: string, b: string): boolean => keyOf(a) === keyOf(b)

const LETTERS = 'abcdefghijklmnopqrstuvwxyz0123456789'
/** A new permanent ID for something with this name. `random`: a whole number below its argument. For tools; a game never makes any. */
export const stamped = (name: string, random: (below: number) => number): string => `${name}~${Array.from({ length: 6 }, () => LETTERS[random(LETTERS.length)]).join('')}`

/** The candidate that looks most like a misspelled name. */
export function closest(name: string, candidates: Iterable<string>): string | undefined {
  let best: string | undefined
  let bestDistance = Math.max(2, Math.floor(name.length / 3)) + 1
  for (const candidate of candidates) {
    const distance = editDistance(name, candidate)
    if (distance < bestDistance) [best, bestDistance] = [candidate, distance]
  }
  return best
}
function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]!
}

/** A small, stable hash (cyrb53, public domain), for fingerprints and for dice that depend on what is rolled. */
export function hash(text: string, seed = 0): number {
  let [h1, h2] = [0xdeadbeef ^ seed, 0x41c6ce57 ^ seed]
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return 4294967296 * (2097151 & h2) + (h1 >>> 0)
}
/** A copy of plain JSON. Much faster than structuredClone, which matters when a search takes a hundred thousand steps. */
export function copyOf<T>(value: T): T {
  if (Array.isArray(value)) return value.map(copyOf) as T
  if (value === null || typeof value !== 'object') return value
  const out: Record<string, unknown> = {}
  for (const key in value) out[key] = copyOf(value[key])
  return out as T
}
/** JSON with sorted keys, so that equal things are written equally. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value !== null && typeof value === 'object') {
    return `{${Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}
