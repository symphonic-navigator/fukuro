/** @jsxImportSource @fukuro/game */
// The small map in the corner: the land around the party, a compass around it, and on its edge a float that shows the way to the quest.
import { definePart, type MapMark } from '@fukuro/game'
import { useEffect, useRef } from '@fukuro/game/react'
import { Float, Glyph, LandAround, type GlyphName } from '@fukuro/game/ui'

const WINDS = ['N', 'E', 'S', 'W'] as const
/** Furniture and doors would only be noise here. */
const sign = (it: MapMark) => (it.kind === 'object' || it.kind === 'place' ? null : it.kind === 'goal' ? <Float on={it.quest?.followed ?? false} /> : it.glyph ? <Glyph name={it.glyph as GlyphName} size="100%" /> : <i />)
/** A step of the way from one angle to another, on the shorter side. */
const toward = (old: number, now: number, share: number) => old + Math.atan2(Math.sin(now - old), Math.cos(now - old)) * share

export default definePart({
  id: 'minimap',
  doc: 'The land around the party, with a compass that shows the way to the quest.',
  show({ data: { name, turns }, orders, every }) {
    const ring = useRef<HTMLDivElement>(null)
    const bearings = useRef(orders.bearings)
    bearings.current = orders.bearings
    // All of it changes with every step, so it is written straight onto the screen.
    useEffect(() => {
      let old: { facing: number; way: number } | null = null
      const written: Record<string, string> = {}
      return every((dt) => {
        const it = ring.current
        if (!it) return
        const { turn, facing, way } = bearings.current()
        const share = old === null ? 1 : 1 - Math.exp(-dt * 9)
        // Measured from north, so that a turn of the camera is no turn of theirs.
        old = { facing: toward(old?.facing ?? 0, facing - turn, share), way: way === null ? old?.way ?? 0 : toward(old?.way ?? 0, way - turn, share) }
        const put = (key: string, value: string) => { if (written[key] !== value) it.style.setProperty(key, written[key] = value) }
        put('--turn', `${turn.toFixed(3)}rad`)
        put('--facing', `${(old.facing + turn).toFixed(3)}rad`)
        put('--way', `${(old.way + turn).toFixed(3)}rad`)
        const knows = String(way !== null)
        if (it.dataset['way'] !== knows) it.dataset['way'] = knows
      })
    }, [every])
    return (
      <div ref={ring} className="g-minimap" data-ui-skip>
        <button type="button" className="g-minimap-map" tabIndex={-1} title={`${name}: open the map`} onClick={() => orders.open()}>
          <LandAround sign={sign} />
          <svg className="rose" viewBox="-50 -50 100 100" aria-hidden="true"><circle r="46" /><path d={Array.from({ length: 32 }, (_, i) => { const [a, from] = [(i / 32) * Math.PI * 2, i % 8 === 0 ? 0 : i % 4 === 0 ? 43 : 44.5]; return from === 0 ? '' : `M${(Math.sin(a) * from).toFixed(2)} ${(-Math.cos(a) * from).toFixed(2)}L${(Math.sin(a) * 47.5).toFixed(2)} ${(-Math.cos(a) * 47.5).toFixed(2)}` }).join('')} /></svg>
          {WINDS.map((it, i) => <b key={it} data-wind={it} style={{ '--at': `${i * 90}deg` } as object}>{it}</b>)}
          <svg className="me" viewBox="-12 -12 24 24" aria-hidden="true"><path d="M0-10 7.500 8 0 4-7.500 8Z" /></svg>
          <span className="way" aria-hidden="true"><svg viewBox="-10 -6 20 12"><path d="M0-5 7 4H-7Z" /></svg><Float /></span>
        </button>
        <button type="button" className="turn" tabIndex={-1} aria-pressed={turns} title={turns ? 'Turns with the view. Press for north up' : 'North is up. Press to turn it with the view'} aria-label="The small map turns with the view" onClick={() => orders.turn()}>{turns ? <Glyph name="camera" size="72%" /> : 'N'}</button>
      </div>
    )
  },
})
