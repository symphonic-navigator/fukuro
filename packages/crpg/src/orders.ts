// Scripts that have a say in what an enemy does. They look, and say what they want. Whether it is possible, the rules decide.
import type { Orders } from '@fukuro/mind'
import type { World } from '@fukuro/rules'
import { withDefaults, type Params, type ParamValue } from './params.ts'

/** What a script can see. All of it is a copy: nothing it does to it changes the fight. */
export interface FightView {
  w: World
  /** Whose turn it is. */
  me: string
  round: number
  /** From key to creature, and back. Null: not in this fight. */
  creature(key: string): string | null
  keyOf(id: string): string | null
  /** The squares of a place of the scene, as "x,y" or "x,y,layer". */
  place(key: string): readonly string[]
  /** Whether an event, phase or goal of the fight has happened. */
  happened(key: string): boolean
  with: Readonly<Record<string, ParamValue>>
}
export interface FightScript {
  name: string
  doc: string
  params: Params
  /** Null: nothing to say this time. It is asked before every deed, and the same fight always has to give the same answer. */
  orders(view: FightView): Orders | null
}

export const defineFightScript = (script: FightScript): FightScript => script

/** These are always there. */
export const FIGHT_SCRIPTS: readonly FightScript[] = [
  {
    name: 'use', doc: 'Uses an ability as soon as it can, from a round on, and only so many times.',
    params: { action: { kind: 'text', doc: 'The ability, such as action.battle-cry.' }, from: { kind: 'number', doc: 'The first round.', from: 1, step: 1, default: 1 }, until: { kind: 'number', doc: 'The last round.', from: 1, step: 1, default: 99 }, on: { kind: 'who', doc: 'The target. Without one it is for itself or for an area around it.', default: '' } },
    orders({ w, me, round, creature, with: p }) {
      const [action, target] = [String(p['action']), creature(String(p['on']))]
      const { encounter } = w.state
      if (round < Number(p['from']) || round > Number(p['until']) || encounter?.casting[me] || encounter?.finished.some((f) => f.who === me && f.what === action)) return null
      return { command: { type: 'use', actor: me, action, ...(target === null ? {} : { targets: [target] }) } }
    },
  },
  {
    name: 'prefer', doc: 'Likes something better or less than it would by itself. It still thinks.',
    params: { what: { kind: 'text', doc: 'A kind of deed ("cast"), the id of a spell or action, the key of a creature, an object or a place.' }, points: { kind: 'number', doc: '1 is as much as a good round. Below 0 it avoids it.', from: -10, to: 10, step: 0.5, default: 1 } },
    orders({ creature, with: p }) {
      const what = String(p['what'])
      return { points: { [creature(what) ?? what]: Number(p['points']) } }
    },
  },
]
export const findOrders = (name: string, scripts: readonly FightScript[] = []): FightScript | undefined => [...scripts, ...FIGHT_SCRIPTS].find((s) => s.name === name)
/** Asks one script. If it breaks, it has said nothing, and somebody hears of it. */
export function askScript(script: FightScript, view: Omit<FightView, 'with'>, given: Readonly<Record<string, ParamValue>>, problem: (text: string) => void): Orders | null {
  try {
    const said = script.orders({ ...view, with: withDefaults(script.params, given) })
    if (said === null || said === undefined) return null
    const points = Object.fromEntries(Object.entries(said.points ?? {}).filter(([, n]) => Number.isFinite(n)).map(([key, n]) => [key, Math.max(-10, Math.min(10, n))]))
    return { ...(said.command ? { command: structuredClone(said.command) } : {}), points }
  } catch (error) {
    problem(`The script "${script.name}" failed: ${(error as Error).message}`)
    return null
  }
}
