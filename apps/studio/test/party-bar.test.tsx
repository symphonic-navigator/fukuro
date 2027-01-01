/** @jsxImportSource @fukuro/game */
// The faces at the bottom of the screen say who is selected. An animal never goes first, so "goes first" alone does not tell.
import type { PartyFace } from '@fukuro/game'
import { PageHosts, type PageHost } from '@fukuro/game/ui'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import party from '../src/parts/party.tsx'

const host = { face: () => null } as unknown as PageHost
const face = (id: string, more: Partial<PartyFace> = {}): PartyFace => ({ id, name: id, hp: 5, maxHp: 5, health: 1, effects: [], dead: false, goesWith: null, selected: false, leads: false, left: null, plight: null, growth: null, note: null, ...more }) as PartyFace
function buttons(...people: PartyFace[]): Record<string, string> {
  const html = renderToStaticMarkup(<PageHosts value={host}>{createElement(party.show, { data: { people, fight: false }, orders: {} } as never)}</PageHosts>)
  return Object.fromEntries([...html.matchAll(/<button[^>]*data-person="([^"]+)"[^>]*>/g)].map((it) => [it[1]!, it[0]]))
}

test('a selected animal is marked, and not the one who goes first', () => {
  const { brana, daisy } = buttons(face('brana', { leads: true }), face('daisy', { selected: true, goesWith: { id: 'brana', name: 'Brana' } }))
  expect(daisy).toMatch(/data-selected="true".*aria-pressed="true"/)
  expect(brana).toMatch(/data-on="true".*aria-pressed="false"/)
  expect(brana).not.toContain('data-selected')
  expect(brana).toMatch(/aria-label="[^"]*goes first/)
})
