// Thinking somewhere else: in a worker, so that the picture on the screen never waits for a clever enemy.
// Over goes a glance, back comes what was made of it. Nobody shares any memory.
import type { Content } from '@fukuro/rules'
import { muse, type Glance, type Musing, type Thinking } from './think.ts'

/** Something that thinks about a glance. It answers alike wherever it does it. */
export interface Brain { muse(seen: Glance): Promise<Musing> }
/** On the same thread as whoever asks. */
export const brainHere = (content: Content): Brain => ({ muse: async (seen) => muse(seen, content) })
/** Runs a train of thought with a brain. */
export async function ponder<T>(thinking: Thinking<T>, brain: Brain): Promise<T> {
  let step = thinking.next()
  while (!step.done) step = thinking.next(await brain.muse(step.value))
  return step.value
}

/** One end of the line between two threads: a Worker, a MessagePort, or the inside of a worker. */
export interface Line {
  postMessage(message: unknown): void
  onmessage: ((event: any) => void) | null
  onerror?: ((event: any) => void) | null
  onmessageerror?: ((event: any) => void) | null
  terminate?(): void
}
type Asked = { ask: number; seen: Glance }
type Answered = { ask: number; musing?: Musing; problem?: string } | { ready: true }

/** The far end. The first message is whatever `open` makes the content of the game from. */
export function serve<T>(line: Line, open: (first: T) => Content): void {
  let content: Content | null = null
  line.onmessage = ({ data }: { data: { open: T } | Asked }) => {
    if ('open' in data) {
      content = open(data.open)
      return line.postMessage({ ready: true } satisfies Answered)
    }
    try {
      line.postMessage({ ask: data.ask, musing: muse(data.seen, content!) } satisfies Answered)
    } catch (error) {
      line.postMessage({ ask: data.ask, problem: String(error) } satisfies Answered)
    }
  }
}
export interface BrainApart extends Brain {
  /** Where it thinks now: "starting" and "gone" mean here. */
  readonly state: 'starting' | 'apart' | 'gone'
  close(): void
}
/**
 * The near end. `call` opens the line, `first` goes over it to begin with. If the other end doesn't open, breaks, or
 * says nothing for `patience` milliseconds, the thinking is done `here`, with the same result. Only the place depends on the clock.
 */
export function brainApart(call: () => Line, first: unknown, here: Brain, { patience = 4000, gone = () => {} }: { patience?: number; gone?: (why: string) => void } = {}): BrainApart {
  let state: BrainApart['state'] = 'starting'
  let line: Line | null = null
  let count = 0
  const open = new Map<number, { seen: Glance; done: (musing: Musing) => void; fail: (error: unknown) => void; clock: ReturnType<typeof setTimeout> }>()
  const hangUp = (why: string) => {
    if (state === 'gone') return
    state = 'gone'
    line?.terminate?.()
    line = null
    for (const [ask, { seen, done, fail, clock }] of open) {
      clearTimeout(clock)
      open.delete(ask)
      here.muse(seen).then(done, fail)
    }
    gone(why)
  }
  try {
    line = call()
    line.onmessage = ({ data }: { data: Answered }) => {
      if ('ready' in data) { if (state === 'starting') state = 'apart'; return }
      const asked = open.get(data.ask)
      if (!asked) return
      if (!data.musing) return hangUp(data.problem ?? 'no answer')
      clearTimeout(asked.clock)
      open.delete(data.ask)
      asked.done(data.musing)
    }
    line.onerror = (event) => hangUp(String(event?.message ?? 'broken'))
    line.onmessageerror = () => hangUp('unreadable')
    line.postMessage({ open: first })
  } catch (error) {
    hangUp(String(error))
  }
  return {
    get state() { return state },
    muse(seen) {
      // Until it is ready, nobody waits for it.
      if (state !== 'apart') return here.muse(seen)
      return new Promise((done, fail) => {
        const ask = ++count
        open.set(ask, { seen, done, fail, clock: setTimeout(() => hangUp(`no answer for ${patience} ms`), patience) })
        try {
          line!.postMessage({ ask, seen } satisfies Asked)
        } catch (error) {
          hangUp(String(error))
        }
      })
    },
    close: () => hangUp('closed'),
  }
}
