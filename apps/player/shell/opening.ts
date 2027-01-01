// What is on the screen until the game has drawn itself: a picture of the title, or the name, and a sign that something goes on.
// Building the first scene keeps the whole page busy, so the sign must move without scripts: only `transform` and `opacity`, by CSS.

/** Reads a text and tells how many bytes have come with each piece. */
export async function readText(response: Response, heard: (more: number) => void): Promise<string> {
  const reader = response.body?.getReader()
  if (!reader) return ''
  const decoder = new TextDecoder()
  let text = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return text + decoder.decode()
    heard(value.byteLength)
    text += decoder.decode(value, { stream: true })
  }
}

/** The same for a file that is no text. `heard` gets what has come of it so far. */
export async function readBytes(response: Response, heard: (come: number) => void): Promise<ArrayBuffer> {
  const reader = response.body?.getReader()
  if (!reader) return new ArrayBuffer(0)
  const parts: Uint8Array[] = []
  let come = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    heard(come += value.byteLength)
  }
  const all = new Uint8Array(come)
  let at = 0
  for (const part of parts) { all.set(part, at); at += part.byteLength }
  return all.buffer
}
/** Tries again when the line has only stumbled. `lasting` says which errors will be the same next time. */
export async function patiently<T>(work: () => Promise<T>, lasting: (error: unknown) => boolean, wait: (seconds: number) => Promise<void>, tries = 3): Promise<T> {
  for (let turn = 1; ; turn++) {
    try {
      return await work()
    } catch (error) {
      if (turn >= tries || lasting(error)) throw error
      await wait(turn)
    }
  }
}

export class Opening {
  #element = document.getElementById('opening')
  #bar = document.getElementById('progress')
  #size: number
  #come = 0
  /** `size` is how many bytes have to come. */
  constructor(size: number) { this.#size = size }
  get showing(): boolean { return this.#element !== null }
  readonly heard = (more: number): void => {
    this.#come += more
    const share = Math.min(1, this.#come / Math.max(1, this.#size))
    this.#bar?.style.setProperty('--share', share.toFixed(3))
    this.#bar?.setAttribute('aria-valuenow', String(Math.round(share * 100)))
  }
  /** The game itself is here and fetches its figures. Null: everything is here. */
  readonly figures = (share: number | null): void => {
    this.#element?.classList.toggle('building', share === null)
    this.#bar?.style.setProperty('--share', (share ?? 1).toFixed(3))
    if (share === null) this.#bar?.removeAttribute('aria-valuenow')
    else this.#bar?.setAttribute('aria-valuenow', String(Math.round(share * 100)))
    this.#say(share === null ? 'Preparing the first scene' : 'Fetching the figures')
  }
  /** Everything is here. How long the rest takes nobody can say. Done when that is on the screen, because afterwards the page is busy. */
  build(): Promise<void> {
    this.#bar?.style.setProperty('--share', '1')
    this.#bar?.removeAttribute('aria-valuenow')
    this.#element?.classList.add('building')
    this.#say('Preparing the first scene')
    // A page in the background gets no pictures.
    return new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(() => resolve())); setTimeout(resolve, 150) })
  }
  /** The game is on the screen. */
  end(): void {
    const element = this.#element
    if (!element) return
    this.#element = null
    element.classList.add('over')
    setTimeout(() => element.remove(), 900)
  }
  /** Nothing goes on, so nothing moves. */
  still(on: boolean): void { this.#element?.classList.toggle('still', on) }
  #say(text: string): void {
    const step = document.getElementById('step')
    if (step) step.textContent = text
  }
}
