// Work that would make the picture wait, done by a worker. Threads share no memory: a question goes over as plain data,
// and the answer comes back. Whatever happens to the worker, the answer is the same, because the same code runs here too.

/** One end of the line between two threads: a Worker, a MessagePort, or the inside of a worker. */
export interface Line {
  postMessage(message: unknown): void
  onmessage: ((event: any) => void) | null
  onerror?: ((event: any) => void) | null
  onmessageerror?: ((event: any) => void) | null
  terminate?(): void
}
interface Asked { ask: number; task: string; data: unknown }
interface Answered { ask: number; answer?: unknown; problem?: string }

/** The far end: what it can do, by name. One question after the other, in the order they come. */
export function serve(line: Line, tasks: Record<string, (data: any) => unknown>): void {
  line.onmessage = ({ data: { ask, task, data } }: { data: Asked }) => {
    try {
      line.postMessage({ ask, answer: tasks[task]!(data) } satisfies Answered)
    } catch (error) {
      line.postMessage({ ask, problem: String(error) } satisfies Answered)
    }
  }
}
export interface Helper {
  /** "starting" and "gone": everything is done here. */
  readonly state: 'starting' | 'there' | 'gone'
  /** `here` does the same on this thread. `limit`: another patience than usual, for work that may take long on a slow machine. */
  ask<T>(task: string, data: unknown, here: () => T, limit?: number): Promise<T>
  close(): void
}
/**
 * The near end. `call` opens the line, and `open` goes over it to begin with. If the other end doesn't open, breaks, or
 * says nothing for `patience` milliseconds, everything is done here from then on. So a slow clock changes where
 * something is thought, never what.
 */
export function helper(call: () => Line, open: unknown, { patience = 4000, gone = () => {} }: { patience?: number; gone?: (why: string) => void } = {}): Helper {
  let state: Helper['state'] = 'starting'
  let line: Line | null = null
  let count = 0
  const waiting = new Map<number, { answer(it: any): void; here(): void; clock: ReturnType<typeof setTimeout> | null }>()
  const hangUp = (why: string) => {
    if (state === 'gone') return
    state = 'gone'
    line?.terminate?.()
    const left = [...waiting.values()]
    waiting.clear()
    gone(why)
    for (const { here, clock } of left) { if (clock) clearTimeout(clock); here() }
  }
  const send = (task: string, data: unknown, wait: { answer(it: any): void; here(): void }, limit: number | null) => {
    const ask = ++count
    waiting.set(ask, { ...wait, clock: limit === null ? null : setTimeout(() => hangUp(`no answer for ${limit} ms`), limit) })
    try {
      line!.postMessage({ ask, task, data } satisfies Asked)
    } catch (error) {
      hangUp(String(error))
    }
  }
  try {
    line = call()
    line.onmessage = ({ data }: { data: Answered }) => {
      const asked = waiting.get(data.ask)
      if (!asked) return
      if (data.problem !== undefined) return hangUp(data.problem)
      if (asked.clock) clearTimeout(asked.clock)
      waiting.delete(data.ask)
      asked.answer(data.answer)
    }
    line.onerror = (event) => hangUp(String(event?.message ?? 'broken'))
    line.onmessageerror = () => hangUp('unreadable')
    // Nobody waits for the beginning, so it may take as long as it likes.
    send('open', open, { answer: () => { state = 'there' }, here: () => {} }, null)
  } catch (error) {
    hangUp(String(error))
  }
  return {
    get state() { return state },
    ask(task, data, here, limit = patience) {
      if (state !== 'there') return new Promise((done) => done(here()))
      return new Promise((done, fail) => send(task, data, { answer: done, here: () => { try { done(here()) } catch (error) { fail(error) } } }, limit))
    },
    close: () => hangUp('closed'),
  }
}
