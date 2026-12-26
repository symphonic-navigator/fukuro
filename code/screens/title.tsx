/** @jsxImportSource @fukuro/game */
// The first thing a player sees: a hall with burning bowls, the camera walks around it, and a menu.
import { defineScreen } from '@fukuro/game'

export const TITLE = defineScreen({
  name: 'title',
  doc: 'The hall with its fires, and the menu.',
  scene: 'burning-hall',
  shot: { rotation: 30, tilt: 22, zoom: 18 },
  shows: [{ show: 'fire-show', with: { quiet: true } }, { show: 'slow-turn', with: { zoom: 18 } }],
  show: ({ screen }) => (
    <div className="title-screen">
      <h1>Fukuro</h1>
      <nav>
        {screen.can('continue') && <button onClick={() => screen.do('continue')}>Continue</button>}
        {screen.can('new-game') && <button onClick={() => screen.do('new-game')}>New game</button>}
        {screen.can('load') && <button onClick={() => screen.do('load')}>Load</button>}
        {screen.can('settings') && <button onClick={() => screen.do('settings')}>Settings</button>}
        <button onClick={() => screen.go('credits')}>Credits</button>
        {screen.can('quit') && <button onClick={() => screen.do('quit')}>Quit</button>}
      </nav>
    </div>
  ),
})
export const STYLE = `
.title-screen { position: absolute; inset: 0; display: grid; align-content: center; justify-items: start; gap: 28px; padding: 8vmin; background: linear-gradient(90deg, #0b0605e0, #0b060500 60%); color: var(--ui-ink); }
.title-screen h1 { margin: 0; font: 700 clamp(64px, 14vmin, 150px)/.9 var(--ui-title); color: #ffe6b0; text-shadow: 0 0 .08em #ff8c1a, 0 -.04em .3em #e02a04, 0 0 .9em #e02a0488; }
.title-screen nav { display: grid; gap: 4px; justify-items: start; }
.title-screen button { border: 0; background: none; color: inherit; padding: 4px 0; font: 700 clamp(24px, 4vmin, 34px)/1.2 var(--ui-title); text-shadow: 0 1px 6px #000; }
.title-screen button:hover, .title-screen button:focus-visible { color: #ffb040; }
`
