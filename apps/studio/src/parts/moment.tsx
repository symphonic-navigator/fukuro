/** @jsxImportSource @fukuro/game */
// What happens at this moment: letters without a panel, where the player looks. A find is large and shines, a plain word stands small above the action bar.
import { definePart, type MomentNow } from '@fukuro/game'
import { Glyph } from '@fukuro/game/ui'

const isFind = ({ kind }: MomentNow) => kind === 'found' || kind === 'danger'

export default definePart({
  id: 'moment',
  doc: 'What happens at this moment: a find, a danger, words that are called out, and why something does not work.',
  show({ data: { moments }, orders }) {
    const away = (id: number) => ({ type: 'button' as const, tabIndex: -1, 'data-ui-skip': true, onPointerEnter: () => orders.hold(true), onPointerLeave: () => orders.hold(false), onClick: () => { orders.hold(false); orders.dismiss(id) } })
    return (
      <>
        <div className="g-finds" role="status">
          {moments.filter(isFind).map(({ id, kind, title, text, sub, going }) => (
            <button key={id} {...away(id)} data-kind={kind} data-going={going || undefined}>
              <i aria-hidden />
              <span className="who"><Glyph name="eye" size="1.5em" /> {title}</span>
              <b>{text}</b>
              {sub && <span>{sub}</span>}
            </button>
          ))}
        </div>
        <div className="g-calls" role="status">
          {moments.filter((it) => !isFind(it)).map(({ id, kind, title, text, going }) => <button key={id} {...away(id)} data-kind={kind} data-going={going || undefined}>{title && <span>{title}</span>}<b>{text}</b></button>)}
        </div>
      </>
    )
  },
})
