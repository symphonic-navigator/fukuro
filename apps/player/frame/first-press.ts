// Browsers play no sound on a page before the first click or key. Then the title waits for one, so that its music is not missing.

export class FirstPress {
  /** The title waits for somebody to press something. */
  waits = false
  #wake: () => Promise<boolean>
  #changed: () => void
  #say: (text: string) => void
  /** `wake` asks the browser for sound and tells whether it plays. */
  constructor(wake: () => Promise<boolean>, changed: () => void, say: (text: string) => void) {
    this.#wake = wake
    this.#changed = changed
    this.#say = say
  }
  /** Where sound is allowed, or nobody wants any, nothing waits. */
  async begin(wanted: boolean): Promise<void> {
    if (wanted) this.waits = !(await this.#wake())
  }
  /** Any press leads on, also one that the browser does not count, such as on some controllers. */
  async press(): Promise<void> {
    if (!this.waits) return
    this.waits = false
    this.#changed()
    if (await this.#wake()) return
    this.#say('Your browser wants a click or a key before it plays any sound.')
  }
}
