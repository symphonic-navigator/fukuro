// What somebody does who is not their own master. Whoever serves thinks as always, only for the other side.
import { space, type AnyCommand, type ControlKind, type Options, type Point } from '@fukuro/rules'
import type { Dials } from './dials.ts'
import type { Judge } from './judge.ts'
import type { Intention } from './state.ts'

/** What has taken hold of somebody, and who is behind it. */
export interface Grip { kind: ControlKind; by: string }

/** What is left of somebody's own character. Nobody in the grip of something begs or runs by their own choice, and a rage knows no plans. */
export const ofOwnWill = (dials: Dials, kind: ControlKind): Dials => ({
  ...dials, flees: false, begs: false,
  ...(kind === 'berserk' ? { hunts: 'nearest', cruelty: 0, caution: 0, distance: 0, talks: false, pack: false, teamwork: 0, tactics: Math.min(dials.tactics, 0.1), cast: 0, heal: 0, boost: 0, hinder: 0 } : {}),
})

const PLANS: Partial<Record<ControlKind, [key: string, label: string, why: string]>> = {
  flees: ['flee', 'Runs away', 'afraid'], comes: ['come', 'Comes closer', 'called'], befriended: ['stand-aside', 'Stands aside', 'charmed'],
}
/** What can be read from it before its turn. Null: it depends on whom it finds. */
export function intentOf(j: Judge, { kind, by }: Grip): Intention | null {
  const plan = PLANS[kind]
  if (!plan) return null
  const [key, label, why] = plan
  return { what: { kind: 'go', key, label }, from: { ...j.w.state.encounter!.positions[j.me]! }, points: 0, because: [{ why, points: 1, ...(by === j.me ? {} : { about: by }) }], since: j.round }
}

/** The next command of whoever has no say in it. Null: it may think for itself. */
export function compelled(j: Judge, o: Options, grip: Grip): AnyCommand | null {
  const { w, me, foes, mind } = j
  const { kind, by } = grip
  if (kind === 'serves' || kind === 'berserk') return null
  mind.intention = intentOf(j, grip)
  const done: AnyCommand = { type: 'end-turn', actor: me }
  if (kind === 'befriended') return done
  if (o.standUp === null) return { type: 'stand-up', actor: me }

  const m = space.map(w)
  const side = space.sideOf(w, me)
  const start = w.state.encounter!.positions[me]!
  const to = (at: Point, id: string) => space.distanceOf(m, space.squaresAt(m, at, side), space.squaresOf(w, id))
  const source = by !== me && w.state.encounter!.positions[by] ? by : null
  if (kind === 'comes') {
    if (source === null || to(start, source) <= 5) return done
    const best = o.moves.map((move) => ({ move, left: to(move.at, source) })).sort((a, b) => a.left - b.left || a.move.cost - b.move.cost)[0]
    return best && best.left < to(start, source) ? { type: 'move', actor: me, path: best.move.path } : done
  }
  // Away from what it is afraid of, and from everybody else who means harm. It never leaves the place: its people want it back.
  const from = [...new Set([...foes, ...(source === null ? [] : [source])])]
  if (from.length === 0) return done
  const far = (at: Point) => Math.min(...from.map((id) => to(at, id)))
  const here = far(start)
  const best = o.moves.map((move) => ({ move, far: far(move.at) })).sort((a, b) => b.far - a.far || Number(a.move.provokes) - Number(b.move.provokes) || a.move.cost - b.move.cost)[0]
  if (best && best.far >= here + 5) {
    const whole = o.turn.standard >= 1 && o.turn.move >= 1 && !o.turn.moved && !o.turn.stepped && best.move.provokes
    return { type: whole ? 'withdraw' : 'move', actor: me, path: best.move.path }
  }
  if (o.turn.moved || o.turn.stepped || o.turn.standard < 1) return done
  // No way out. Whoever still can fights; whoever cannot covers their head.
  return w.rule(me, 'can-attack') ? null : { type: 'total-defense', actor: me }
}
