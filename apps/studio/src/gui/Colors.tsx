// A row of colors to choose from.
import { Choice } from '@fukuro/ui'
import { after } from './after.ts'

/** Swatches, and one more for a color of one's own. A press on the row changes nothing: with a controller one walks through the colors with the cross. */
export function Colors({ name, colors, value, near = 'face', turn = (_near, change) => change, nothing = 'The same', onPick }: { name: string; colors: readonly string[]; value: string; near?: 'body' | 'face'; /** What else happens when somebody chooses. */ turn?: (near: 'body' | 'face', change: (by: 1 | -1) => void) => (by: 1 | -1) => void; /** What an empty color stands for. */ nothing?: string; onPick: (color: string) => void }) {
  const own = !colors.includes(value)
  return (
    <Choice still name={name} aria-valuetext={own ? 'A color of your own' : value === '' ? nothing : `${colors.indexOf(value) + 1} of ${colors.length}`} turn={turn(near, (by) => onPick(own ? colors.at(by < 0 ? -1 : 0)! : after(colors, value, by)))}>
      <span className="g-swatches" onClick={(event) => event.stopPropagation()}>
        {colors.map((color) => <i key={color} {...(color ? { style: { background: color } } : { 'data-same': '', title: nothing })} data-on={value === color || undefined} onClick={() => turn(near, () => onPick(color))(1)} />)}
        <label data-on={own || undefined} title="A color of your own" style={own ? { background: value } : undefined}><input type="color" tabIndex={-1} data-ui-skip value={value || '#888888'} aria-label={`${name}: a color of your own`} onChange={(event) => onPick(event.target.value)} />{!own && '+'}</label>
      </span>
    </Choice>
  )
}
