// The places skills lie in: the belt in a fight and the second row in the book. And what hangs on the mouse on its way there.
import { keyOf, type Ability } from '@fukuro/crpg'
import { Frame, Ghost, Glyph } from '@fukuro/ui'
import { carrierOf, landOn } from '../game/carry.ts'
import { WHEEL_SIZE } from '../game/desk.ts'
import { symbolOf } from '../game/symbols.ts'
import { content, type Studio } from '../studio.ts'

const KEYS = '1234567890'
export function BarSlot({ studio, index, ability, mine, onPress, onLook }: { studio: Studio; index: number; ability: Ability | null; mine: boolean; onPress: () => void; onLook?: (place: DOMRect | null) => void }) {
  const desk = studio.desk!
  const symbol = ability && symbolOf(ability, studio.session!.snapshot.state, content)
  const on = ability !== null && mine && (studio.commander!.isArmed(ability) || desk.ready === index)
  return (
    <button
      type="button" className="g-slot" data-slot={index} data-deed={studio.desk!.page === 'skills' ? (desk.carried ? 'Put here' : ability ? 'Take' : '') : undefined} data-ability={ability?.key} data-on={on || undefined} data-off={ability?.problem ? '' : undefined} data-active={ability?.on === true || undefined} data-wanting={desk.carried !== null || undefined}
      aria-label={ability ? `${ability.name}${ability.problem ? `, ${ability.problem}` : ''}` : `Empty place ${index + 1}`} aria-pressed={on} onClick={onPress} onContextMenu={(e) => { e.preventDefault(); if (ability) desk.openAt(ability) }}
      onPointerDown={(e) => { if (ability && !desk.carried) carrierOf(desk).press(e, ability.shortcut, index, landOn(desk)) }} onPointerEnter={(e) => { if (e.pointerType !== 'touch') onLook?.(e.currentTarget.getBoundingClientRect()) }} onPointerLeave={() => onLook?.(null)} onDragStart={(e) => e.preventDefault()}
    >
      <Frame kind="slot" as="span">{symbol && <Glyph name={symbol.glyph} color={symbol.color} size={index < WHEEL_SIZE ? 38 : 25} />}</Frame>
      {index < KEYS.length && (!studio.pad.active || studio.pad.keys) && <small>{KEYS[index]}</small>}
      {ability !== null && ability.left !== null && <em>{ability.left}</em>}
    </button>
  )
}
/** The skill that follows the mouse. */
export function Carried({ studio }: { studio: Studio }) {
  const desk = studio.desk!
  const { carried } = desk
  if (!carried || studio.pad.active) return null
  const known = studio.commander!.kitOf(desk.selected!).find((a) => a.key === keyOf(carried.shortcut))
  return <Ghost {...symbolOf(known ?? ({ shortcut: carried.shortcut, weapon: null, on: null } as Ability), studio.session!.snapshot.state, content)} />
}
