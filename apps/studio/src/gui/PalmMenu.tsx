// A phone held sideways has no line of words at the bottom. Instead: round buttons in the corners, and a menu with everything else.
import { Frame, Glyph, type GlyphName } from '@fukuro/ui'
import { useState } from 'react'
import { goTo } from '../game/book.ts'
import type { FootKey } from '../game/key-table.ts'
import { openLevel, whoRises } from '../game/rises.ts'
import type { Studio } from '../studio.ts'
import { menuInPalm } from './palm.ts'

/** What is needed all the time on the road, by its key in the table, and the corner it stands in. */
const ROUND: readonly { key: string; glyph: GlyphName; at: string }[] = [{ key: 'M', glyph: 'map', at: 'map' }, { key: 'I', glyph: 'bag', at: 'bag' }, { key: 'O', glyph: 'flag', at: 'orders' }]

export function PalmMenu({ studio, keys, road }: { studio: Studio; keys: readonly FootKey[]; road: boolean }) {
  const [open, setOpen] = useState(false)
  const there = keys.filter((it) => it.when?.(studio) ?? true)
  const rising = road && studio.tale !== null && studio.tale.rises.waiting.length === 0 ? whoRises(studio) : []
  const urgent = rising.length > 0 || there.some((it) => it.urgent?.(studio))
  const row = (words: string, run: () => void, shines = false, note?: string) => <button key={words} type="button" data-urgent={shines || undefined} onClick={() => { setOpen(false); run() }}>{words}{note && <small>{note}</small>}</button>
  return (
    <div className="g-palm" data-ui-skip>
      {road && ROUND.map(({ key, glyph, at }) => {
        const it = there.find((line) => line.key === key)
        return it && <button key={key} type="button" tabIndex={-1} className="g-round" data-at={at} aria-label={it.words} title={it.words} onClick={() => it.does(studio)}><Glyph name={glyph} size="1.7em" /></button>
      })}
      <button type="button" tabIndex={-1} className="g-round" data-at="menu" data-urgent={urgent || undefined} aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}><Glyph name="menu" size="1.7em" /></button>
      {open && (
        <div className="g-palm-veil" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false) }}>
          <Frame kind="small" role="group" aria-label="Menu" className="g-palm-sheet">
            {rising.length > 0 && row('New level', () => void openLevel(studio), true, rising.map((id) => studio.tale!.nameOf(id)).join(', '))}
            {menuInPalm(there).filter((it) => !road || !ROUND.some(({ key }) => key === it.key)).map((it) => row(it.words, () => it.does(studio), it.urgent?.(studio)))}
            {row('Skills', () => void goTo(studio, 'skills'))}
            {studio.menu && row('Pause', () => studio.menu!.toggle())}
          </Frame>
        </div>
      )}
    </div>
  )
}
