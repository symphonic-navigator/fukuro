/** @jsxImportSource @fukuro/game */
// How the others follow whoever goes first, and who stands where. A press on somebody opens their page. X takes them in the hand, or the mouse drags them:
// they go elsewhere, and the shape becomes one of the player's own.
import { definePart, type Pages } from '@fukuro/game'
import { useRef, useState, type CSSProperties } from '@fukuro/game/react'
import { Face, Glyph, Heading, hears, Page, Plank, Row } from '@fukuro/game/ui'

type Data = Pages['formation']['data']
type Person = Data['people'][number]
interface Place { back: number; side: number }
/** The field is drawn a little wider than they really walk, so that no name lies on a face. */
const APART = 1.45
/** Room for a face and a name around whoever stands farthest out. */
const EDGE = 1.4
/** So many pixels the mouse has to go before a press becomes a pull. */
const PULL = 8
const STEPS = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] } as const

export default definePart({
  id: 'formation',
  doc: 'How the party walks: the shape, and who stands where. The player can make shapes of their own.',
  show({ data: { shapes, people, reach, room }, orders }) {
    /** Somebody in the hand, and where they would stand. Nothing has changed until they are put down. */
    const [hand, setHand] = useState<({ who: string } & Place) | null>(null)
    /** What the light is on. */
    const [lit, setLit] = useState<{ who?: string; shape?: string }>({})
    const field = useRef<HTMLDivElement>(null)
    const pull = useRef<{ who: string; x: number; y: number; far: boolean; frame: { rows: number; half: number } } | null>(null)
    const on = shapes.find((it) => it.on)
    /** Why nobody can be moved: a copy of the shape would be one too many. */
    const full = !on?.own && room <= 0
    const movable = (it: Person | undefined) => it !== undefined && !it.leads && !full
    // Whoever stands where somebody is held over makes way for them.
    const held = hand && people.find((it) => it.id === hand.who)
    const at = (it: Person): Place => (it.id === hand?.who ? hand : hand && held && Math.round(it.back) === hand.back && Math.round(it.side) === hand.side ? held : it)
    const frame = pull.current?.far ? pull.current.frame : {
      rows: Math.max(3, ...people.map((it) => at(it).back + (hand ? 1 : 0))), half: Math.max(1.6, ...people.map((it) => Math.abs(at(it).side) + (hand ? 0.6 : 0))),
    }
    const size = Math.max(frame.rows, frame.half * 2) * APART + 2 * EDGE
    const spot = ({ back, side }: Place) => ({ '--x': 0.5 + (side * APART) / size, '--y': 0.5 + ((back - frame.rows / 2) * APART) / size }) as CSSProperties
    const free = (to: Place): boolean => to.back >= 0 && to.back <= reach.back && Math.abs(to.side) <= reach.side && !(to.back === 0 && to.side === 0)
    const take = (it: Person | undefined) => { if (it && movable(it)) { const to = { back: Math.max(0, Math.round(it.back)), side: Math.round(it.side) }; setHand({ who: it.id, ...(free(to) ? to : { back: 1, side: 0 }) }) } }
    const put = () => { if (hand) { setHand(null); orders.put(hand.who, hand.back, hand.side) } }
    const step = (way: keyof typeof STEPS) => {
      if (!hand) return
      const [back, side] = STEPS[way]
      const next = { back: hand.back + back, side: hand.side + side }
      // Across the place of whoever goes first, not onto it.
      const to = next.back === 0 && next.side === 0 ? { back: next.back + back, side: next.side + side } : next
      if (free(to)) setHand({ who: hand.who, ...to })
    }
    /** The place under the mouse. */
    const under = (x: number, y: number): Place => {
      const box = field.current!.getBoundingClientRect()
      const bound = (n: number, least: number, most: number) => Math.min(most, Math.max(least, Math.round(n))) + 0
      return { back: bound((((y - box.top) / box.height - 0.5) * size) / APART + frame.rows / 2, 0, reach.back), side: bound((((x - box.left) / box.width - 0.5) * size) / APART, -reach.side, reach.side) }
    }
    const lifted = people.find((it) => it.id === lit.who)
    const own = shapes.find((it) => it.id === lit.shape && it.own)
    return (
      <Page name="formation">
        <section className="g-shapes" aria-label="Shapes" {...(hand ? { 'data-ui-skip': '' } : {})}>
          <Heading>Walk as</Heading>
          {shapes.map((it) => (
            <div key={it.id} className="g-shape-line">
              <Row on={it.on} aria-pressed={it.on} data-shape={it.id} data-deed={it.on ? '' : 'Walk like this'} ref={hears({ 'ui-light': () => setLit({ shape: it.id }) })} onClick={() => orders.walkAs(it.id)}><span>{it.name}</span>{it.on && <Glyph name="done" size={20} />}</Row>
              {it.own && <button type="button" data-ui-skip className="btn" aria-label={`Delete ${it.name}`} title="Delete" onClick={() => orders.drop(it.id)}>×</button>}
            </div>
          ))}
          <div className="to"><Plank data-ui-key="y" data-ui-words="New shape" disabled={room <= 0 || hand !== null} title={room > 0 ? 'A copy of the one that is on, for you to change' : 'The wheel has no room for more. Delete one first'} onClick={() => orders.copy()}>New shape</Plank></div>
          <p className="g-soft">{people.length < 2 ? 'Nobody else is here. The shape waits until somebody comes along.' : full ? 'You have as many shapes as the wheel has room for. Choose one of yours to change it, or delete one.' : on?.own ? 'This one is yours. Drag the others where you want them.' : 'Whoever you walk with goes first. Drag somebody elsewhere, and a copy of this shape becomes your own.'}</p>
        </section>
        <section className="g-field-around" aria-label="Who stands where">
          <div className="g-field" ref={field} data-ui-group="field" data-hand={hand ? '' : undefined} style={{ '--squares': size } as CSSProperties}>
            <span className="ahead">Ahead</span>
            {people.map((it) => {
              const mine = hand?.who === it.id
              return (
                <button type="button" key={it.id} className="g-stands" data-who={it.id} data-leads={it.leads || undefined} data-alone={it.alone || undefined} data-hand={mine || undefined} data-ui-start={it.leads ? '' : undefined} {...(hand && !mine ? { 'data-ui-skip': '' } : {})}
                  data-deed={mine ? 'Leave them here' : 'To this hero'} {...(mine ? { 'data-ui-move': '', 'data-ui-back': 'Back where they were' } : {})} style={spot(at(it))} title={movable(it) ? `${it.name}: everything about them. Drag them elsewhere` : `${it.name}: everything about them`}
                  ref={hears({ 'ui-light': () => setLit({ who: it.id }), ...(mine ? { 'ui-move': step, 'ui-back': () => setHand(null) } : {}) })}
                  onPointerDown={(e) => { if (e.button === 0 && !hand && movable(it)) { pull.current = { who: it.id, x: e.clientX, y: e.clientY, far: false, frame: { rows: Math.min(reach.back, Math.max(3, frame.rows + 1)), half: Math.min(reach.side, Math.max(2, frame.half + 0.6)) } }; e.currentTarget.setPointerCapture(e.pointerId) } }}
                  onPointerMove={(e) => {
                    const now = pull.current
                    if (!now || (!now.far && Math.hypot(e.clientX - now.x, e.clientY - now.y) < PULL)) return
                    if (!now.far) { now.far = true; return take(it) }
                    const to = under(e.clientX, e.clientY)
                    if (free(to) && (to.back !== hand?.back || to.side !== hand.side)) setHand({ who: now.who, ...to })
                  }}
                  onPointerUp={() => { if (pull.current?.far) put(); else pull.current = null }}
                  onPointerCancel={() => { pull.current = null; setHand(null) }}
                  onClick={() => { const pulled = pull.current?.far; pull.current = null; if (pulled) return; if (hand) put(); else orders.show(it.id) }}>
                  <span className="face"><Face id={it.id} /></span><b>{it.name}</b>{it.alone && <small><Glyph name="pin" size="1.1em" />Alone</small>}
                </button>
              )
            })}
          </div>
        </section>
        {hand ? <button type="button" hidden data-ui-key="x" data-ui-words="Leave them here" onClick={put} />
          : own ? <button type="button" hidden data-ui-key="x" data-ui-words="Delete" onClick={() => orders.drop(own.id)} />
          : movable(lifted) && <button type="button" hidden data-ui-key="x" data-ui-words="Move" onClick={() => take(lifted)} />}
      </Page>
    )
  },
})
