/** @jsxImportSource @fukuro/game */
// The credits roll while the fire show plays its song.
import { defineScreen } from '@fukuro/game'
import { useEffect, useRef } from '@fukuro/game/react'

const LINES: [string, string[]][] = [
  ['Fukuro', ['An engine for role-playing games']],
  ['Fire, figures and too many tests', ['Everybody who builds it']],
  ['Rules', ['Open Game Content under the OGL']],
  ['No goblins were harmed', ['The troll is still a little warm']],
  ['Thank you for playing', []],
]
/** Heights of the window in one second. */
const PACE = 0.075
export const CREDITS = defineScreen({
  name: 'credits',
  doc: 'Names that roll over the fire show.',
  scene: 'burning-hall',
  shot: { rotation: 45, tilt: 28, zoom: 24 },
  shows: [{ show: 'fire-show', with: { camera: false } }, { show: 'slow-turn', with: { zoom: 24, tilt: 28, seconds: 70 } }],
  show({ screen }) {
    const roll = useRef<HTMLDivElement>(null)
    useEffect(() => {
      let gone = 0
      // The clock of the engine: it stands still when the game does.
      return screen.every((dt) => {
        const it = roll.current
        if (!it) return
        gone += dt * PACE * innerHeight
        it.style.transform = `translateY(${innerHeight - gone}px)`
        if (gone > innerHeight + it.offsetHeight) screen.done()
      })
    }, [screen])
    return (
      <div className="credits" onClick={() => screen.done()}>
        <div ref={roll} style={{ transform: 'translateY(100vh)' }}>{LINES.map(([title, names]) => <section key={title}><h2>{title}</h2>{names.map((name) => <p key={name}>{name}</p>)}</section>)}</div>
      </div>
    )
  },
})
export const STYLE = `
.credits { position: absolute; inset: 0; overflow: hidden; text-align: center; color: var(--ui-ink); text-shadow: 0 1px 8px #000, 0 0 2px #000; }
.credits section { margin-bottom: 18vh; }
.credits h2 { margin: 0 0 .2em; font: 700 clamp(34px, 7vmin, 64px)/1 var(--ui-title); color: #ffd9a0; }
.credits p { margin: 0; font: 500 clamp(18px, 3vmin, 26px)/1.4 var(--ui-text); }
`
