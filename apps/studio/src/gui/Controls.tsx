// What every button of a controller does, and every key. The table the buttons really follow is in pad/pilot.ts: whoever changes one changes the other. The keys: game/key-table.ts.
import { Cap, catchKey, canMove, Key, keysIn, keyWords, moveKey, Row, useKeySwaps, type Control } from '@fukuro/ui'
import { useEffect, useState } from 'react'
import { keyLines, movable, PLACES_OF_KEYS, type KeyPlace } from '../game/key-table.ts'
import type { Studio } from '../studio.ts'

export const BUTTONS: { on: Control[]; what: string }[] = [
  { on: ['a'], what: 'Do it: talk, open, walk there, strike, press. Hold it on several things: how many' },
  { on: ['b'], what: 'Never mind, back, close. In the book one step back on the way you came' },
  { on: ['b'], what: 'Hold it: the wheel of weapon sets, in the skills too. Let go to take one. The sets also stand to the right of the skills: walk there and press A' },
  { on: ['b'], what: 'While a hint is there: got it. Hold the left stick down for no more hints' },
  { on: ['x'], what: 'Into the skills. Hold it: the last skill again. In the bag, a chest, a shop or the book of skills: mark it. Hold it and move: mark a row' },
  { on: ['y'], what: 'Skip what is playing. Hold it on the road: get the party ready, if the game has that. In the skills: change the bar. Before a chest: take all. In a window: all that is marked, or shake on the deal. In a fight: look closely at an enemy. Hold it there: end the turn' },
  { on: ['lb', 'rb'], what: 'The next one to talk to or to use. In a fight the next target from left to right, in the skills four places on, in the book another page of the same screen' },
  { on: ['lt', 'rt'], what: 'Another hero' },
  { on: ['lt'], what: 'Hold it: the wheel of the menu. It leads straight to a page, also from another page' },
  { on: ['rt'], what: 'Hold it: the wheel of orders for the whole party, with the shape they walk in, and the potions. In a fight, the wheel of heroes, and the potions in the same place' },
  { on: ['back'], what: 'The map. In a fight, what happened so far' },
  { on: ['x'], what: 'On the map: a waypoint of your own, or take it away. LT and RT go from place to place' },
  { on: ['start'], what: 'Pause' },
  { on: ['left-stick'], what: 'Walk, point at anybody, move the light, choose from a wheel. Looking closely at an enemy: read, as the cross does' },
  { on: ['right-stick'], what: 'Turn the camera, come closer. In a window: scroll, and another kind of things' },
  { on: ['down'], what: 'Sneak, or walk upright again' },
  { on: ['ls'], what: 'Point instead of walking, and walk again. B walks again, too' },
  { on: ['left'], what: 'On the road: the next weapon set that has something in it' },
  { on: ['left'], what: 'Hold it on the road: the selected hero goes alone, or back to the others. The whole party splits up on the wheel of orders' },
  { on: ['right'], what: 'On the road: the gear' },
  { on: ['up'], what: 'On the road: the party, how it walks and who comes along' },
  { on: ['up'], what: 'Hold it on the road: take a new level, if somebody has one' },
  { on: ['dpad'], what: 'In a fight: the target in that direction. In the skills: up opens a group. In the bestiary: left and right for what is shown, up and down for the version' },
  { on: ['ls'], what: 'In a fight: back to whoever acts' },
  { on: ['ls'], what: 'On the page of gear: the next weapon set' },
  { on: ['rs'], what: 'Hold it on the road: show everything that can be used, or no longer' },
  { on: ['rs'], what: 'Hold it in a window: explain the colored words. Then go from one to the next, and A leads into the card' },
  { on: ['rs'], what: 'In a fight: gather. Whoever comes first waits for the last of you, and you act together from then on' },
  { on: ['rs'], what: 'Back to the party. In the bag: for sale' },
]
const SPOTS = Object.keys(PLACES_OF_KEYS) as KeyPlace[]
/** Every letter that does something, and another place for it. Two letters change places, so nothing can get lost. */
export function MoveKeys({ studio }: { studio: Studio }) {
  const swaps = useKeySwaps()
  const [moving, setMoving] = useState<string | null>(null)
  const [refused, setRefused] = useState(false)
  useEffect(() => {
    if (moving === null) return
    return catchKey((key) => {
      if (key !== 'Escape' && !canMove(key)) return setRefused(true)
      if (key !== 'Escape') studio.set({ keys: moveKey(swaps, moving, key) })
      setMoving(null)
    })
  }, [moving, swaps, studio])
  const ask = (letter: string) => { setRefused(false); setMoving(moving === letter ? null : letter) }
  const moved = Object.keys(swaps).length > 0
  return (
    <details className="g-moving"><summary className="ui-row"><span className="words"><b>Move a key</b><small>Any letter can lie where your hand wants it</small></span></summary>
      <p className="g-soft">Pick one and press the letter it shall have. The two change places, everywhere in the game. Numbers, Space, Enter, Esc and the arrows stay.</p>
      <div className="g-move-keys">
        {movable().map(({ letter, what }) => (
          <Row key={letter} on={moving === letter} data-moved={keyWords(letter.toUpperCase(), swaps) !== letter.toUpperCase() || undefined} onClick={() => ask(letter)}>
            <Key>{letter.toUpperCase()}</Key><span className="words" role={moving === letter ? 'status' : undefined}>{moving === letter ? (refused ? 'Only a letter. Esc: leave it as it is' : 'Press a letter. Esc: leave it as it is') : what}</span>
          </Row>
        ))}
        {moved && <Row onClick={() => studio.set({ keys: {} })}><span className="words"><b>All keys as they were</b></span></Row>}
      </div>
    </details>
  )
}
export function Controls({ studio }: { studio: Studio }) {
  const lines = keyLines(true)
  const keyboard = (
    <section key="keys">
      <h3>Keyboard and mouse</h3>
      {SPOTS.map((place) => (
        <div key={place} className="g-keys">
          <h4>{PLACES_OF_KEYS[place]}</h4>
          <dl>{lines.filter((it) => it.place === place).map(({ key, what, held }) => <div key={key + what}><dt>{held && <i>Hold </i>}<Key>{key}</Key></dt><dd>{keysIn(what)}</dd></div>)}</dl>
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
      <MoveKeys studio={studio} />
      {studio.pad.active ? [pad, keyboard] : [keyboard, pad]}
      <h3>On a touch screen</h3>
      <p className="g-soft">Tap to see what would happen, tap again to do it. Hold to look closely at somebody, or to read what a button is for. Drag to move the camera, two fingers to turn it and to come closer.</p>
    </>
  )
}
