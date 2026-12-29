// What every button does, in one table for the controller and the keyboard. The table the buttons really follow is in pad/pilot.ts: whoever changes one changes the other.
import { Cap, type Control } from '@fukuro/ui'
import type { Studio } from '../studio.ts'

export const BUTTONS: { on: Control[]; what: string; keys: string }[] = [
  { on: ['a'], what: 'Do it: talk, open, walk there, strike, press. Hold it on several things: how many', keys: 'Click, Enter' },
  { on: ['b'], what: 'Never mind, back, close', keys: 'Esc' },
  { on: ['b'], what: 'Hold it: the wheel of weapon sets', keys: 'Hold Z' },
  { on: ['x'], what: 'Into the skills. Hold it: the last skill again. In the bag, a chest, a shop or the book of skills: mark it. Hold it and move: mark a row', keys: 'X, C' },
  { on: ['y'], what: 'Skip what is playing. Hold it on the road: get the party ready, if the game has that. In the skills: change the bar. Before a chest: take all. In a window: all that is marked, or shake on the deal. In a fight: look closely at an enemy. Hold it there: end the turn', keys: 'Y, Space' },
  { on: ['lb', 'rb'], what: 'The next one to talk to or to use. In a fight the next target from left to right, in the skills four places on, in the book another page', keys: 'Q, E' },
  { on: ['lt', 'rt'], what: 'Another hero', keys: 'Tab' },
  { on: ['lt'], what: 'Hold it: the wheel of orders for the whole party. In a fight, the wheel of heroes', keys: 'Hold O' },
  { on: ['rt'], what: 'Hold it: the wheel of the menu, with the pages of the book', keys: 'Hold R' },
  { on: ['back'], what: 'The map. In a fight, what happened so far', keys: 'M, L' },
  { on: ['start'], what: 'Pause', keys: 'Esc' },
  { on: ['left-stick'], what: 'Walk, point at anybody, move the light, choose from a wheel', keys: 'Arrows' },
  { on: ['right-stick'], what: 'Turn the camera, come closer. In a window: scroll, and another kind of things', keys: 'Ctrl + drag, wheel' },
  { on: ['down'], what: 'Sneak, or walk upright again', keys: 'V' },
  { on: ['left', 'ls'], what: 'Point instead of walking, and walk again', keys: 'Mouse' },
  { on: ['up', 'right'], what: 'Into the skills', keys: '1 to 0, - and =' },
  { on: ['dpad'], what: 'In a fight: the target in that direction. In the skills: up opens a group. In the bestiary: left and right for what is shown, up and down for the version', keys: 'Arrows' },
  { on: ['ls'], what: 'In a fight: back to whoever acts', keys: 'F' },
  { on: ['ls'], what: 'On the page of gear: the next weapon set', keys: '1 to 8' },
  { on: ['rs'], what: 'Hold it on the road: show everything that can be used, or no longer', keys: 'Hold Alt' },
  { on: ['rs'], what: 'Back to the party. In the bag: for sale', keys: '' },
]
export function Controls({ studio }: { studio: Studio }) {
  return (
    <>
      <div className="g-controls">{BUTTONS.map(({ on, what, keys }) => <div key={what}><span className="caps">{on.map((c) => <Cap key={c} name={c} type={studio.pad.type} always />)}</span><b>{what}</b><span className="g-soft">{keys}</span></div>)}</div>
      <p className="g-soft">Straight to a page with the keyboard: M map, J journal, H hero, I gear, K skills, N camp.</p>
      <p className="g-soft">On a touch screen: tap to see what would happen, tap again to do it. Hold to look closely at somebody. Drag to move the camera, two fingers to turn it and to come closer.</p>
    </>
  )
}
