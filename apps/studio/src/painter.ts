// What the Studio asks of the painter's desk (../painter-desk.ts). Without a program behind the page there is no desk.
import type { Order } from '@fukuro/portraits'
import { FOLDER, HEADERS } from './storage.ts'

export interface Connection { connected: 'environment' | 'kept' | null; waiting: boolean; problem: string | null }
/** False on a page that somebody has only put online. */
export const canPaint = FOLDER

async function ask<T>(method: string, painter: string, what = '', body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/__painter/${painter}/${what}`, { method, headers: HEADERS, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  } catch {
    throw new Error('The Studio does not answer. Is it still running?')
  }
  const reply = (await response.json().catch(() => null)) as (T & { problem?: string }) | null
  if (!response.ok || reply === null) throw new Error(reply?.problem ?? 'The painter did not answer.')
  return reply
}
export const connection = (painter: string) => ask<Connection>('GET', painter)
export const credit = (painter: string) => ask<{ credit: number | null }>('POST', painter, 'check').then((r) => r.credit)
export const signIn = (painter: string) => ask<{ address: string }>('POST', painter, 'sign-in').then((r) => r.address)
export const giveKey = (painter: string, key: string) => ask<Connection>('PUT', painter, 'key', { key })
export const disconnect = (painter: string) => ask<Connection>('DELETE', painter, 'key')
export const paint = (painter: string, order: Order) => ask<{ picture: string; cost: number | null }>('POST', painter, 'paint', order)
