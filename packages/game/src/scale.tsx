// A number of somebody on a line, with a knot at every step.
import type { CSSProperties } from 'react'
import type { Good, Regard } from './pages.ts'

export const toneOf = (good: Good): 'good' | 'bad' | undefined => (good === null ? undefined : good ? 'good' : 'bad')
/** Where somebody stands between the lowest and the highest, with the steps on the way. `was`: where it was before, so that one sees it move. Nothing, if the game shows no number. */
export function Scale({ of: { name, value, min, max, steps }, was = null, good = null, big = false }: { of: Regard; was?: number | null; /** Whether the way it has come is a good one. */ good?: Good; big?: boolean }) {
  if (value === null) return null
  const at = (n: number) => `${((Math.min(max, Math.max(min, n)) - min) / (max - min || 1)) * 100}%`
  const from = was ?? value
  return (
    <span className="g-scale" data-big={big || undefined} role="meter" aria-label={name} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}>
      {min < 0 && max > 0 && <i className="middle" style={{ left: at(0) }} />}
      {steps.map((s) => <i key={s.name} className="tie" title={`${s.name}: ${s.at}`} data-tone={toneOf(s.good)} data-on={s.on || undefined} style={{ left: at(s.at) }} />)}
      {from !== value && <i className="moved" data-tone={toneOf(good)} style={{ left: at(Math.min(from, value)), width: `${(Math.abs(value - from) / (max - min)) * 100}%` }} />}
      <i className="float" key={from} style={{ left: at(value), '--was': at(from) } as CSSProperties} />
    </span>
  )
}
