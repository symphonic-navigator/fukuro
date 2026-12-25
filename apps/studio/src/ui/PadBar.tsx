// What the buttons of the controller do right now.
import type { Button } from '../pad/read.ts'
import type { PadView, Studio } from '../studio.ts'

type Name = Button | 'left-stick' | 'right-stick' | 'dpad'
const NAMES: Record<PadView['type'], Partial<Record<Name, string>>> = {
  xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', back: 'View', start: 'Menu', ls: 'L stick press', 'left-stick': 'L', 'right-stick': 'R', dpad: '✚' },
  ps: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', back: 'Create', start: 'Options', ls: 'L3', 'left-stick': 'L', 'right-stick': 'R', dpad: '✚' },
}
const COLORS: Record<PadView['type'], Partial<Record<Name, string>>> = {
  xbox: { a: '#7bd66f', b: '#ff8a75', x: '#7fb6ff', y: '#ffd35c' }, ps: { a: '#8fb4ff', b: '#ff8f8f', x: '#f0a0d8', y: '#74dcc0' },
}
export function Glyph({ name, type }: { name: Name; type: PadView['type'] }) {
  return <kbd className="inline-grid h-6 min-w-6 place-items-center rounded-full border border-line bg-ground px-1.5 font-sans text-sm font-extrabold" style={{ color: COLORS[type][name] }}>{NAMES[type][name]}</kbd>
}
export const PAD_HELP: [Name[], string][] = [
  [['left-stick'], 'Point: at a place, a creature, a button'], [['right-stick'], 'Turn the camera; forward and back for closer and farther'], [['a'], 'Walk there, strike them, press the button'], [['b'], 'Take back, put away, close'],
  [['x', 'dpad'], 'Into the actions, and X out again'], [['lb', 'rb'], 'Previous and next target; while editing, turn a thing'], [['lt'], 'Hold: 5-foot step'], [['rt'], 'Numbers of the creature'], [['y'], 'Hold: end the turn, or begin the fight. Short: send off a spell with fewer targets, skip what is playing'],
  [['ls'], 'Back to the one whose turn it is'], [['start'], 'To the buttons at the top'], [['back'], 'This help'],
]
export function PadBar({ studio }: { studio: Studio }) {
  const { pad, commander } = studio
  if (!pad.active) return null
  const hold = <span className={`rounded px-1 ${pad.holding ? 'pad-hold' : ''}`}>{commander ? 'Hold: end turn' : 'Hold: fight'}</span>
  const rows: [Name[], React.ReactNode][] = pad.hud
    ? [[['dpad'], 'Choose'], [['a'], 'Press'], [['b'], 'Back']]
    : commander
      ? commander.actor
        ? [[['a'], commander.armed ? 'Aim there' : 'Go or strike'], ...(commander.armed ? [[['b'], 'Take back'] as [Name[], string]] : []), [['x'], 'Actions'], [['lb', 'rb'], 'Next target'], [['lt'], '5-foot step'], [['rt'], 'Details'], [['y'], commander.chosen.length > 0 ? 'Do it' : hold]]
        : [[['y'], 'Skip'], [['x'], 'Buttons']]
      : [[['a'], 'Pick or place'], [['b'], 'Put away'], [['x'], 'Panels'], [['lb', 'rb'], 'Turn'], [['y'], hold]]
  return (
    <div className="panel flex max-w-full flex-wrap items-center justify-center gap-x-4 gap-y-1 px-3 py-1.5 text-[15px]" aria-label="Controller">
      {pad.hud && pad.words?.text && <span className={`max-w-[60vw] truncate ${pad.words.bad ? 'text-blood' : 'text-dim'}`}>{pad.words.text}</span>}
      {rows.map(([names, words]) => <span key={names.join()} className="flex items-center gap-1.5 whitespace-nowrap">{names.map((n) => <Glyph key={n} name={n} type={pad.type} />)}{words}</span>)}
    </div>
  )
}
