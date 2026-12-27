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
