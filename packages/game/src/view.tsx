// Panels and screens of a game on the page. A mistake in one of them costs only that one.
import { Component, useMemo, type ReactNode } from 'react'
import type { Calls } from './calls.ts'
import type { Clock, Effect, GameView, Panel, PanelPlace } from './contract.ts'
import type { Screens } from './screens.ts'

/** `instead`: what shows once it has broken off. */
export class Safe extends Component<{ name: string; calls: Calls; instead?: ReactNode; children: ReactNode }, { broken: boolean }> {
  override state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  override componentDidCatch(error: Error) { this.props.calls.failed(this.props.name, error) }
  override render() { return this.state.broken ? this.props.instead ?? null : this.props.children }
}
/** Panels lie over the picture and let clicks through beside them. */
const PLACES: Record<PanelPlace, React.CSSProperties> = {
  top: { insetInline: 0, top: 'var(--game-top, 8px)', justifyContent: 'center', alignItems: 'start' },
  bottom: { insetInline: 0, bottom: 'var(--game-bottom, 8px)', justifyContent: 'center', alignItems: 'end' },
  left: { insetBlock: 0, left: 8, flexDirection: 'column', justifyContent: 'center', alignItems: 'start' },
  right: { insetBlock: 0, right: 8, flexDirection: 'column', justifyContent: 'center', alignItems: 'end' },
  middle: { inset: 0, justifyContent: 'center', alignItems: 'center' },
  full: { inset: 0 },
}
export function GamePanels({ panels, game, change, every, calls }: { panels: readonly Panel[]; game: GameView; change: (effects: Effect[]) => string | null; every: Clock; calls: Calls }) {
  const wanted = panels.filter((panel) => panel.during === undefined || panel.during === game.mode)
  return (Object.keys(PLACES) as PanelPlace[]).map((place) => {
    const here = wanted.filter((panel) => panel.place === place)
    return here.length > 0 && (
      <div key={place} data-game-panels={place} style={{ position: 'absolute', display: place === 'full' ? 'block' : 'flex', gap: 8, pointerEvents: 'none', ...PLACES[place] }}>
        {here.map(({ name, show: Show }) => (
          <Safe key={name} name={`the panel "${name}"`} calls={calls}>
            <div data-game-panel={name} style={place === 'full' ? { position: 'absolute', inset: 0 } : { pointerEvents: 'auto' }}><Show game={game} change={change} every={every} /></div>
          </Safe>
        ))}
      </div>
    )
  })
}
export function ScreenView({ screens, calls }: { screens: Screens; calls: Calls }) {
  const { now } = screens
  const powers = useMemo(() => now && screens.powers(now), [screens, now])
  if (!now?.show || !powers) return null
  const Show = now.show
  return <div data-game-screen={now.name} style={{ position: 'absolute', inset: 0 }}><Safe key={now.name} name={`the screen "${now.name}"`} calls={calls}><Show screen={powers} /></Safe></div>
}
/** The styles of a game, once on the page. */
export const GameStyles = ({ css }: { css: string }) => (css === '' ? null : <style>{css}</style>)
