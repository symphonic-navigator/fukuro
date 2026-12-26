// Every call into the code of a game goes through here. A mistake is noted and the picture goes on, and the time is counted by name.
export interface CallNote { /** Milliseconds of the program so far. */ ms: number; calls: number; /** The last mistake. */ failed: string | null }
export class Calls {
  readonly notes = new Map<string, CallNote>()
  #problem: (text: string, name: string, error: unknown) => void
  /** `problem`: what to say, and for a report the part and the mistake itself. */
  constructor(problem: (text: string, name: string, error: unknown) => void) { this.#problem = problem }
  #note(name: string): CallNote {
    let note = this.notes.get(name)
    if (!note) this.notes.set(name, note = { ms: 0, calls: 0, failed: null })
    return note
  }
  /** False: it went wrong. `name` is a part of a sentence, such as: the show "fire". */
  run(name: string, what: () => void): boolean {
    const note = this.#note(name)
    const start = performance.now()
    try {
      what()
      return true
    } catch (error) {
      this.failed(name, error)
      return false
    } finally {
      note.ms += performance.now() - start
      note.calls++
    }
  }
  failed(name: string, error: unknown): void {
    const text = (error as Error)?.message ?? String(error)
    this.#note(name).failed = text
    console.error(error)
    this.#problem(`${name[0]!.toUpperCase()}${name.slice(1)} broke off: ${text}`, name, error)
  }
}
