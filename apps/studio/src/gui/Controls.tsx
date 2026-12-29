// What every button of a controller does, and every key. The table the buttons really follow is in pad/pilot.ts: whoever changes one changes the other. The keys: game/key-table.ts.
import { Cap, type Control } from '@fukuro/ui'
import { keyLines, PLACES_OF_KEYS, type KeyPlace } from '../game/key-table.ts'
import type { Studio } from '../studio.ts'

export const BUTTONS: { on: Control[]; what: string }[] = [
  { on: ['a'], what: 'Do it: talk, open, walk there, strike, press. Hold it on several things: how many' },
  { on: ['b'], what: 'Never mind, back, close' },
  { on: ['b'], what: 'Hold it: the wheel of weapon sets' },
  { on: ['x'], what: 'Into the skills. Hold it: the last skill again. In the bag, a chest, a shop or the book of skills: mark it. Hold it and move: mark a row' },
  { on: ['y'], what: 'Skip what is playing. Hold it on the road: get the party ready, if the game has that. In the skills: change the bar. Before a chest: take all. In a window: all that is marked, or shake on the deal. In a fight: look closely at an enemy. Hold it there: end the turn' },
  { on: ['lb', 'rb'], what: 'The next one to talk to or to use. In a fight the next target from left to right, in the skills four places on, in the book another page' },
  { on: ['lt', 'rt'], what: 'Another hero' },
  { on: ['lt'], what: 'Hold it: the wheel of orders for the whole party. In a fight, the wheel of heroes' },
  { on: ['rt'], what: 'Hold it: the wheel of the menu, with the pages of the book' },
  { on: ['back'], what: 'The map. In a fight, what happened so far' },
  { on: ['start'], what: 'Pause' },
  { on: ['left-stick'], what: 'Walk, point at anybody, move the light, choose from a wheel. Looking closely at an enemy: read, as the cross does' },
  { on: ['right-stick'], what: 'Turn the camera, come closer. In a window: scroll, and another kind of things' },
  { on: ['down'], what: 'Sneak, or walk upright again' },
  { on: ['left', 'ls'], what: 'Point instead of walking, and walk again' },
  { on: ['up', 'right'], what: 'Into the skills' },
  { on: ['dpad'], what: 'In a fight: the target in that direction. In the skills: up opens a group. In the bestiary: left and right for what is shown, up and down for the version' },
  { on: ['ls'], what: 'In a fight: back to whoever acts' },
  { on: ['ls'], what: 'On the page of gear: the next weapon set' },
  { on: ['rs'], what: 'Hold it on the road: show everything that can be used, or no longer' },
  { on: ['rs'], what: 'Back to the party. In the bag: for sale' },
]
const SPOTS = Object.keys(PLACES_OF_KEYS) as KeyPlace[]
export function Controls({ studio }: { studio: Studio }) {
  const lines = keyLines(true)
  const keyboard = (
    <section key="keys">
      <h3>Keyboard and mouse</h3>
      {SPOTS.map((place) => (
        <div key={place} className="g-keys">
          <h4>{PLACES_OF_KEYS[place]}</h4>
          <dl>{lines.filter((it) => it.place === place).map(({ key, what, held }) => <div key={key + what}><dt>{held && <i>Hold </i>}<kbd className="ui-key">{key}</kbd></dt><dd>{what}</dd></div>)}</dl>
        </div>
      ))}
    </section>
  )
  const pad = (
    <section key="pad">
      <h3>Controller</h3>
      <div className="g-controls">{BUTTONS.map(({ on, what }) => <div key={what}><span className="caps">{on.map((c) => <Cap key={c} name={c} type={studio.pad.type} always />)}</span><b>{what}</b></div>)}</div>
    </section>
  )
  return (
    <>
      {studio.pad.active ? [pad, keyboard] : [keyboard, pad]}
      <h3>On a touch screen</h3>
      <p className="g-soft">Tap to see what would happen, tap again to do it. Hold to look closely at somebody. Drag to move the camera, two fingers to turn it and to come closer.</p>
    </>
  )
}
